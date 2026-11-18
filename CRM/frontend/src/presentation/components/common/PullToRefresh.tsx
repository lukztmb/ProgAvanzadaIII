import React, { useEffect } from 'react';

type RefreshHandler = () => Promise<any> | void;

let currentRefreshHandler: RefreshHandler | null = null;
const listeners = new Set<(hasHandler: boolean) => void>();

export function getActiveRefreshHandler(): RefreshHandler | null {
  return currentRefreshHandler;
}

export function subscribeRefreshAvailability(cb: (hasHandler: boolean) => void): () => void {
  listeners.add(cb);
  cb(Boolean(currentRefreshHandler));
  return () => {
    listeners.delete(cb);
  };
}

function setActiveRefreshHandler(handler: RefreshHandler | null) {
  currentRefreshHandler = handler;
  const active = Boolean(handler);
  for (const listener of listeners) {
    listener(active);
  }
}

interface PullToRefreshProps {
  onRefresh: () => Promise<any> | void;
  children: React.ReactNode;
}

/**
 * Registers the current view's `onRefresh` handler with the native Ionic `<IonRefresher>`
 * hosted inside `MainLayout`'s `<IonContent>`.
 */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({ onRefresh, children }) => {
  useEffect(() => {
    setActiveRefreshHandler(onRefresh);
    return () => {
      if (currentRefreshHandler === onRefresh) {
        setActiveRefreshHandler(null);
      }
    };
  }, [onRefresh]);

  return <>{children}</>;
};
