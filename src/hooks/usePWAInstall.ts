import {useCallback, useEffect, useState} from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>;
}

let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalInstalled =
  typeof window !== 'undefined' &&
  ((typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches) ||
    (window.navigator as Navigator & {standalone?: boolean}).standalone === true);

const pwaListeners = new Set<() => void>();

function notifyPwaListeners() {
  pwaListeners.forEach((cb) => cb());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPwaListeners();
  });

  window.addEventListener('appinstalled', () => {
    globalInstalled = true;
    globalDeferredPrompt = null;
    notifyPwaListeners();
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => globalDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState(() => globalInstalled);

  const [isIOS] = useState(() => {
    if (typeof window === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) && !('MSStream' in window);
  });

  const [inIframe] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncState = () => {
      setDeferredPrompt(globalDeferredPrompt);
      setIsInstalled(globalInstalled);
    };

    pwaListeners.add(syncState);
    syncState();

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        globalInstalled = true;
        globalDeferredPrompt = null;
        notifyPwaListeners();
      }
    };

    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleDisplayChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleDisplayChange);
      }
    }

    return () => {
      pwaListeners.delete(syncState);
      if (mediaQuery) {
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', handleDisplayChange);
        } else if (typeof mediaQuery.removeListener === 'function') {
          mediaQuery.removeListener(handleDisplayChange);
        }
      }
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    let targetPrompt = globalDeferredPrompt || deferredPrompt;
    if (!targetPrompt && typeof window !== 'undefined' && !inIframe) {
      // Wait briefly in case service worker / beforeinstallprompt is finishing initialization
      targetPrompt = await new Promise<BeforeInstallPromptEvent | null>((resolve) => {
        const timer = window.setTimeout(() => {
          pwaListeners.delete(onReady);
          resolve(globalDeferredPrompt);
        }, 800);
        const onReady = () => {
          if (globalDeferredPrompt) {
            window.clearTimeout(timer);
            pwaListeners.delete(onReady);
            resolve(globalDeferredPrompt);
          }
        };
        pwaListeners.add(onReady);
      });
    }
    if (!targetPrompt) return 'unavailable';
    try {
      await targetPrompt.prompt();
      const {outcome} = await targetPrompt.userChoice;
      globalDeferredPrompt = null;
      if (outcome === 'accepted') {
        globalInstalled = true;
      }
      notifyPwaListeners();
      return outcome;
    } catch {
      globalDeferredPrompt = null;
      notifyPwaListeners();
      return 'unavailable';
    }
  }, [deferredPrompt, inIframe]);

  return {
    canNativeInstall: !!(globalDeferredPrompt || deferredPrompt),
    isInstalled,
    isIOS,
    inIframe,
    promptInstall,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
