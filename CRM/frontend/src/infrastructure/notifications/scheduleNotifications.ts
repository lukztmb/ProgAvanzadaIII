import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  AGENDA_ID_OFFSET,
  buildContent,
  planNotifications,
  todayDDMMYYYY,
  type AgendaLike
} from './agendaPlanner';

export const AGENDA_CHANNEL_ID = 'agendas';
const PREF_ENABLED_KEY = 'crm_agenda_notifications_enabled';
const PROMPT_DISMISSED_KEY = 'crm_agenda_notifications_prompt_dismissed';
const NOTIFIED_PREFIX = 'crm_agenda_notified:';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export function isNotificationsSupported(): boolean {
  return Capacitor.isNativePlatform();
}

export function getNotificationsEnabledPref(): boolean {
  const raw = localStorage.getItem(PREF_ENABLED_KEY);
  return raw === null ? true : raw === 'true';
}

export function setNotificationsEnabledPref(enabled: boolean): void {
  localStorage.setItem(PREF_ENABLED_KEY, enabled ? 'true' : 'false');
}

export function wasPermissionPromptDismissed(): boolean {
  return localStorage.getItem(PROMPT_DISMISSED_KEY) === 'true';
}

export function setPermissionPromptDismissed(dismissed: boolean): void {
  if (dismissed) {
    localStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
  } else {
    localStorage.removeItem(PROMPT_DISMISSED_KEY);
  }
}

export async function getPermissionState(): Promise<NotificationPermissionState> {
  if (!isNotificationsSupported()) return 'unsupported';
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return 'granted';
    if (status.display === 'denied') return 'denied';
    return 'prompt';
  } catch (err) {
    console.warn('[scheduleNotifications] Error checking permissions:', err);
    return 'unsupported';
  }
}

export async function requestPermission(): Promise<boolean> {
  if (!isNotificationsSupported()) return false;
  try {
    const status = await LocalNotifications.requestPermissions();
    const granted = status.display === 'granted';
    if (granted) {
      await ensureChannel();
    }
    return granted;
  } catch (err) {
    console.error('[scheduleNotifications] Error requesting permission:', err);
    return false;
  }
}

let channelCreated = false;
export async function ensureChannel(): Promise<void> {
  if (!isNotificationsSupported() || channelCreated) return;
  try {
    await LocalNotifications.createChannel({
      id: AGENDA_CHANNEL_ID,
      name: 'Agendas de envío',
      description: 'Avisos cuando la fecha actual coincide con una agenda de envío programada',
      importance: 4, // High importance on Android
      visibility: 1,
      vibration: true
    });
    channelCreated = true;
  } catch (err) {
    console.warn('[scheduleNotifications] Could not create notification channel:', err);
  }
}

function pruneOldNotifiedKeys(todayStr: string): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(NOTIFIED_PREFIX) && !key.endsWith(`:${todayStr}`)) {
        keysToRemove.push(key);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

function wasAlreadyNotifiedToday(scheduleId: number, todayStr: string): boolean {
  return localStorage.getItem(`${NOTIFIED_PREFIX}${scheduleId}:${todayStr}`) === '1';
}

function markNotifiedToday(scheduleId: number, todayStr: string): void {
  try {
    localStorage.setItem(`${NOTIFIED_PREFIX}${scheduleId}:${todayStr}`, '1');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Cancels all pending agenda notifications (`id >= AGENDA_ID_OFFSET`).
 */
export async function cancelAgendaNotifications(): Promise<void> {
  if (!isNotificationsSupported()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const agendaNotifications = (pending.notifications || []).filter(
      (n) => n.id >= AGENDA_ID_OFFSET && n.id < AGENDA_ID_OFFSET + 100000
    );
    if (agendaNotifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: agendaNotifications.map((n) => ({ id: n.id }))
      });
    }
  } catch (err) {
    console.warn('[scheduleNotifications] Error cancelling agenda notifications:', err);
  }
}

/**
 * Synchronizes local notifications for all agendas:
 * 1. Cancels existing pending agenda notifications
 * 2. Schedules future notifications at 08:00 on each active agenda's `nextSendDate`
 * 3. Fires an immediate notification (once per day per agenda) if an active agenda matches today and it's >= 08:00
 */
export async function syncAgendaNotifications(
  agendas: AgendaLike[],
  now: Date = new Date()
): Promise<void> {
  if (!isNotificationsSupported()) return;
  if (!getNotificationsEnabledPref()) {
    await cancelAgendaNotifications();
    return;
  }

  const perm = await getPermissionState();
  if (perm !== 'granted') return;

  await ensureChannel();
  await cancelAgendaNotifications();

  const todayStr = todayDDMMYYYY(now);
  pruneOldNotifiedKeys(todayStr);

  const { scheduled, immediate } = planNotifications(agendas, now);
  const notificationsToSchedule: any[] = [];

  // Layer 1: Future scheduled notifications at 08:00
  for (const item of scheduled) {
    const { title, body } = buildContent(item.agenda);
    notificationsToSchedule.push({
      id: item.notificationId,
      title,
      body,
      channelId: AGENDA_CHANNEL_ID,
      smallIcon: 'ic_stat_agenda',
      iconColor: '#25D366',
      group: 'crm-agendas',
      schedule: {
        at: item.at,
        allowWhileIdle: true
      },
      extra: {
        kind: 'agenda',
        scheduleId: item.agenda.id,
        date: item.dateStr
      }
    });
  }

  // Layer 2: Immediate notification for agendas due today (>= 08:00) not yet notified today
  for (const agenda of immediate) {
    if (wasAlreadyNotifiedToday(agenda.id, todayStr)) continue;
    const { title, body } = buildContent(agenda);
    notificationsToSchedule.push({
      id: AGENDA_ID_OFFSET + 50000 + agenda.id,
      title,
      body,
      channelId: AGENDA_CHANNEL_ID,
      smallIcon: 'ic_stat_agenda',
      iconColor: '#25D366',
      group: 'crm-agendas',
      schedule: {
        at: new Date(Date.now() + 1200),
        allowWhileIdle: true
      },
      extra: {
        kind: 'agenda',
        scheduleId: agenda.id,
        date: todayStr
      }
    });
    markNotifiedToday(agenda.id, todayStr);
  }

  if (notificationsToSchedule.length > 0) {
    try {
      await LocalNotifications.schedule({ notifications: notificationsToSchedule });
    } catch (err) {
      console.error('[scheduleNotifications] Error scheduling notifications:', err);
    }
  }
}

/**
 * Registers a listener for when the user taps an agenda notification.
 * Also marks received notifications as notified for today so Layer 2 does not duplicate them.
 */
export function onAgendaNotificationTap(
  onNavigateToAgendas: (scheduleId?: number) => void
): () => void {
  if (!isNotificationsSupported()) return () => {};

  const receivedPromise = LocalNotifications.addListener(
    'localNotificationReceived',
    (notification) => {
      const extra = notification.extra;
      if (extra?.kind === 'agenda' && extra?.scheduleId && extra?.date) {
        markNotifiedToday(Number(extra.scheduleId), String(extra.date));
      }
    }
  );

  const actionPromise = LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (action) => {
      const extra = action.notification?.extra;
      if (extra?.kind === 'agenda') {
        if (extra?.scheduleId && extra?.date) {
          markNotifiedToday(Number(extra.scheduleId), String(extra.date));
        }
        onNavigateToAgendas(extra?.scheduleId ? Number(extra.scheduleId) : undefined);
      }
    }
  );

  return () => {
    receivedPromise.then((h) => h.remove()).catch(() => {});
    actionPromise.then((h) => h.remove()).catch(() => {});
  };
}
