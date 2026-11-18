import { useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { api } from '../../infrastructure/api';
import {
  isNotificationsSupported,
  onAgendaNotificationTap,
  syncAgendaNotifications
} from '../../infrastructure/notifications/scheduleNotifications';
import { useAuth } from '../context/AuthContext';

export const AGENDAS_CHANGED_EVENT = 'agendas:changed';

export function notifyAgendasChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AGENDAS_CHANGED_EVENT));
  }
}

/**
 * Synchronizes local notifications for Automatización › Agendas:
 * - On initial mount (when authenticated)
 * - When the app resumes from background (`appStateChange`)
 * - Whenever an agenda is created, edited, toggled, or deleted (`agendas:changed`)
 * - Navigates to `/automatizacion/agendas` when the user taps an agenda notification
 */
export function useScheduleNotifications() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const runSync = useCallback(async () => {
    if (!isAuthenticated || !isNotificationsSupported()) return;
    try {
      const res = await api.getSchedules();
      if (res?.success && Array.isArray(res.data)) {
        await syncAgendaNotifications(res.data, new Date());
      }
    } catch (err) {
      console.warn('[useScheduleNotifications] Could not sync schedules:', err);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !isNotificationsSupported()) return;

    runSync();

    const handleAgendasChanged = () => {
      runSync();
    };
    window.addEventListener(AGENDAS_CHANGED_EVENT, handleAgendasChanged);

    let resumeListener: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          runSync();
        }
      }).then((h) => {
        resumeListener = h;
      }).catch(() => {});
    }

    const cleanupTap = onAgendaNotificationTap(() => {
      navigate('/automatizacion/agendas');
    });

    return () => {
      window.removeEventListener(AGENDAS_CHANGED_EVENT, handleAgendasChanged);
      if (resumeListener) {
        resumeListener.remove().catch(() => {});
      }
      cleanupTap();
    };
  }, [isAuthenticated, navigate, runSync]);
}
