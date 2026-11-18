import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { popTopDialogHandler } from './useResponsiveDialog';

const ROOT_PATHS = new Set(['/inicio/instancias', '/login', '/']);

/**
 * Handles the Android hardware Back button in Capacitor WebView:
 * 1. Closes the top-most open modal/dialog if any
 * 2. Closes the Ionic side menu (`ion-menu`) if open
 * 3. Navigates back in history if not on a root route
 * 4. Exits the application when on the root screen
 */
export function useAndroidBackButton() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = CapApp.addListener('backButton', async ({ canGoBack }) => {
      // 1. Close active dialog/modal if open
      if (popTopDialogHandler()) {
        return;
      }

      // 2. Close IonMenu if open
      const menu = document.querySelector('ion-menu') as any;
      if (menu && typeof menu.isOpen === 'function') {
        const isOpen = await menu.isOpen();
        if (isOpen && typeof menu.close === 'function') {
          await menu.close();
          return;
        }
      }

      // 3. Navigate back if not at root
      if (!ROOT_PATHS.has(location.pathname) && canGoBack) {
        navigate(-1);
        return;
      }

      if (!ROOT_PATHS.has(location.pathname)) {
        navigate('/inicio/instancias', { replace: true });
        return;
      }

      // 4. Exit app at root
      CapApp.exitApp();
    });

    return () => {
      listenerPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [location.pathname, navigate]);
}
