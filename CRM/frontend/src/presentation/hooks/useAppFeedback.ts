import { useCallback } from 'react';
import { useIonAlert, useIonToast } from '@ionic/react';

export type ToastSeverity = 'success' | 'error' | 'info' | 'warning';

export interface ConfirmOptions {
  header?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

export interface AlertOptions {
  header?: string;
  message: string;
  buttonText?: string;
}

const colorMap: Record<ToastSeverity, string> = {
  success: 'success',
  error: 'danger',
  info: 'primary',
  warning: 'warning'
};

/**
 * Unified Ionic reactive feedback hook for alerts, confirmations, and toast notifications.
 * Replaces native browser `window.alert()`, `window.confirm()`, and ad-hoc Snackbars
 * so all dialogs and toasts behave natively inside the Android WebView.
 */
export function useAppFeedback() {
  const [presentAlert] = useIonAlert();
  const [presentToast] = useIonToast();

  const toast = useCallback(
    (message: string, severity: ToastSeverity = 'success', duration = 3200) => {
      presentToast({
        message,
        duration,
        position: 'bottom',
        color: colorMap[severity] || 'primary',
        cssClass: 'crm-ion-toast'
      });
    },
    [presentToast]
  );

  const alert = useCallback(
    (options: string | AlertOptions): Promise<void> => {
      const normalized: AlertOptions =
        typeof options === 'string' ? { header: 'Aviso', message: options } : options;

      return new Promise((resolve) => {
        presentAlert({
          header: normalized.header || 'Aviso',
          message: normalized.message,
          buttons: [
            {
              text: normalized.buttonText || 'Aceptar',
              role: 'confirm',
              handler: () => resolve()
            }
          ],
          onDidDismiss: () => resolve()
        });
      });
    },
    [presentAlert]
  );

  const confirm = useCallback(
    (options: string | ConfirmOptions): Promise<boolean> => {
      const normalized: ConfirmOptions =
        typeof options === 'string'
          ? { header: 'Confirmar acción', message: options, destructive: true }
          : options;

      return new Promise((resolve) => {
        let settled = false;
        const finish = (val: boolean) => {
          if (!settled) {
            settled = true;
            resolve(val);
          }
        };

        presentAlert({
          header: normalized.header || 'Confirmar acción',
          message: normalized.message,
          buttons: [
            {
              text: normalized.cancelText || 'Cancelar',
              role: 'cancel',
              handler: () => finish(false)
            },
            {
              text: normalized.confirmText || 'Confirmar',
              role: normalized.destructive ? 'destructive' : 'confirm',
              handler: () => finish(true)
            }
          ],
          onDidDismiss: () => finish(false)
        });
      });
    },
    [presentAlert]
  );

  return { toast, alert, confirm };
}
