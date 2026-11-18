export interface AgendaLike {
  id: number;
  status: string;
  nextSendDate: string;
  lastSentAt?: string | null;
  contactName?: string;
  templateName?: string;
  instanceKey: string;
}

export const NOTIFY_HOUR = 8;
export const AGENDA_ID_OFFSET = 100000;

/**
 * Formats a Date object as "DD/MM/YYYY" using local device calendar fields.
 */
export function todayDDMMYYYY(now: Date = new Date()): string {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Parses a "DD/MM/YYYY" string into a local Date at the specified hour/minute.
 * Returns null if the format is invalid.
 */
export function parseAgendaDateAtHour(dateStr: string, hour: number = NOTIFY_HOUR): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.trim().split('/');
  if (parts.length !== 3) return null;
  const [day, month, year] = parts.map(Number);
  if (!day || !month || !year || isNaN(day) || isNaN(month) || isNaN(year)) {
    return null;
  }
  const date = new Date(year, month - 1, day, hour, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Determines whether an agenda matches the current system date (`now`).
 * An active agenda matches today (`DD/MM/YYYY`) when:
 * - `nextSendDate === today` (scheduled for today), OR
 * - `lastSentAt` starts with `today` (already processed at 06:00 today, so `nextSendDate` advanced).
 */
export function isDueToday(agenda: AgendaLike, now: Date = new Date()): boolean {
  if (!agenda || agenda.status !== 'active') return false;
  const todayStr = todayDDMMYYYY(now);
  if (agenda.nextSendDate === todayStr) return true;
  if (agenda.lastSentAt && agenda.lastSentAt.startsWith(todayStr)) return true;
  return false;
}

/**
 * Builds the simple notification title and body for an agenda.
 */
export function buildContent(agenda: AgendaLike): { title: string; body: string } {
  const contactLabel = agenda.contactName || `Agenda #${agenda.id}`;
  const templateLabel = agenda.templateName || 'Plantilla asignada';
  const instanceLabel = agenda.instanceKey || 'Principal';

  return {
    title: '📅 Envío programado para hoy',
    body: `${contactLabel} · Plantilla «${templateLabel}» · Instancia ${instanceLabel}`
  };
}

export interface PlannedNotification {
  notificationId: number;
  at: Date;
  dateStr: string;
  agenda: AgendaLike;
}

/**
 * Computes the two-layer notification plan for all agendas relative to `now`:
 * - `scheduled`: future notifications at 08:00 local time on each active agenda's `nextSendDate` (if `at > now`)
 * - `immediate`: active agendas matching today (`isDueToday`) when `now` is already at or past 08:00
 */
export function planNotifications(
  agendas: AgendaLike[],
  now: Date = new Date()
): {
  scheduled: PlannedNotification[];
  immediate: AgendaLike[];
} {
  const scheduled: PlannedNotification[] = [];
  const immediate: AgendaLike[] = [];

  if (!Array.isArray(agendas)) {
    return { scheduled, immediate };
  }

  const todayAtNotifyHour = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    NOTIFY_HOUR,
    0,
    0,
    0
  );
  const isAtOrPastNotifyHour = now.getTime() >= todayAtNotifyHour.getTime();

  for (const agenda of agendas) {
    if (!agenda || agenda.status !== 'active') continue;

    const targetAt = parseAgendaDateAtHour(agenda.nextSendDate, NOTIFY_HOUR);
    if (targetAt && targetAt.getTime() > now.getTime()) {
      scheduled.push({
        notificationId: AGENDA_ID_OFFSET + agenda.id,
        at: targetAt,
        dateStr: agenda.nextSendDate,
        agenda
      });
    }

    if (isAtOrPastNotifyHour && isDueToday(agenda, now)) {
      immediate.push(agenda);
    }
  }

  return { scheduled, immediate };
}
