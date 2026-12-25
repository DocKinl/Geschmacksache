import { useEffect } from 'react';

/**
 * Keeps the device screen awake while the app is open and visible
 * using the standard Screen Wake Lock API.
 * Silently degrades on unsupported browsers, battery-saver mode, or restricted iframes.
 */
export function useWakeLock(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return;
    }

    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<WakeLockSentinel>;
      };
    };

    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinel | null = null;
    let requesting = false;

    const releaseWakeLock = async () => {
      const current = sentinel;
      sentinel = null;
      if (current && !current.released) {
        try {
          await current.release();
        } catch {
          // Ignore release errors
        }
      }
    };

    const requestWakeLock = async () => {
      if (cancelled || requesting || document.visibilityState !== 'visible') {
        return;
      }
      if (sentinel && !sentinel.released) {
        return;
      }
      requesting = true;
      try {
        const next = await nav.wakeLock!.request('screen');
        if (cancelled || document.visibilityState !== 'visible') {
          try {
            await next.release();
          } catch {
            // Ignore release errors
          }
          return;
        }
        sentinel = next;
        next.addEventListener('release', () => {
          if (sentinel === next) {
            sentinel = null;
          }
        });
      } catch {
        // Browser blocked wake lock (e.g. battery saver, iframe policy, or awaiting gesture)
      } finally {
        requesting = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      } else {
        void releaseWakeLock();
      }
    };

    const handleUserGesture = () => {
      if (!sentinel || sentinel.released) {
        void requestWakeLock();
      }
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleUserGesture, { passive: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true });

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
      void releaseWakeLock();
    };
  }, []);
}
