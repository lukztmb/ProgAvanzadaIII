import { useEffect } from 'react';
import { useIsMobile } from './useIsMobile';

type BackCloseHandler = () => void;

const activeDialogStack: BackCloseHandler[] = [];

export function popTopDialogHandler(): boolean {
  const top = activeDialogStack[activeDialogStack.length - 1];
  if (top) {
    top();
    return true;
  }
  return false;
}

/**
 * Registers an open dialog with the global Android hardware back-button stack
 * and returns responsive MUI `<Dialog>` props (`fullScreen` on mobile/WebView).
 */
export function useResponsiveDialog(open: boolean, onClose: () => void) {
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!open) return;
    const handler: BackCloseHandler = () => {
      onClose();
    };
    activeDialogStack.push(handler);
    return () => {
      const idx = activeDialogStack.lastIndexOf(handler);
      if (idx !== -1) {
        activeDialogStack.splice(idx, 1);
      }
    };
  }, [open, onClose]);

  return {
    fullScreen: isMobile
  };
}
