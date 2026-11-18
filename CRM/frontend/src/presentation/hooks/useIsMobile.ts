import { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';

const MOBILE_BREAKPOINT = 768;

/**
 * Hook to detect if the current environment is mobile (< 768px) or running inside a native Capacitor WebView.
 * Uses window.matchMedia for reactive updates when resizing or rotating devices.
 */
export const useIsMobile = (): boolean => {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (Capacitor.isNativePlatform()) return true;
    if (typeof window === 'undefined') return false;
    return window.innerWidth < MOBILE_BREAKPOINT;
  });

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      setIsMobile(true);
      return;
    }
    if (typeof window === 'undefined') return;

    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const handler = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
    };

    setIsMobile(mql.matches);

    mql.addEventListener('change', handler);
    return () => {
      mql.removeEventListener('change', handler);
    };
  }, []);

  return isMobile;
};
