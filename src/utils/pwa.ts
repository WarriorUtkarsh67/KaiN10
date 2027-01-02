import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface WindowWithInstallPrompt extends Window {
  __kaiDeferredPrompt?: BeforeInstallPromptEvent | null;
}

// Capture the event globally if it fires before components mount
let deferredInstallPromptGlobal: BeforeInstallPromptEvent | null =
  typeof window !== 'undefined'
    ? (window as WindowWithInstallPrompt).__kaiDeferredPrompt ?? null
    : null;
const promptListeners = new Set<(e: BeforeInstallPromptEvent | null) => void>();

function setGlobalPrompt(event: BeforeInstallPromptEvent | null) {
  deferredInstallPromptGlobal = event;
  if (typeof window !== 'undefined') {
    (window as WindowWithInstallPrompt).__kaiDeferredPrompt = event;
  }
  promptListeners.forEach((cb) => cb(event));
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    setGlobalPrompt(e as BeforeInstallPromptEvent);
  });

  window.addEventListener('appinstalled', () => {
    setGlobalPrompt(null);
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
}

function detectAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  return /Android/i.test(window.navigator.userAgent);
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => deferredInstallPromptGlobal
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [isAndroid] = useState<boolean>(() => detectAndroid());

  useEffect(() => {
    if (deferredInstallPromptGlobal && !deferredPrompt) {
      setDeferredPrompt(deferredInstallPromptGlobal);
    }

    const onPromptChange = (event: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(event);
    };
    promptListeners.add(onPromptChange);

    const onAppInstalled = () => {
      setIsInstalled(true);
      setGlobalPrompt(null);
    };
    window.addEventListener('appinstalled', onAppInstalled);

    const mq = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true);
    };
    mq.addEventListener('change', onDisplayChange);

    return () => {
      promptListeners.delete(onPromptChange);
      window.removeEventListener('appinstalled', onAppInstalled);
      mq.removeEventListener('change', onDisplayChange);
    };
  }, [deferredPrompt]);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const activeEvent = deferredInstallPromptGlobal || deferredPrompt;
    if (!activeEvent) return 'unavailable';
    try {
      await activeEvent.prompt();
      const { outcome } = await activeEvent.userChoice;
      setGlobalPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      return outcome;
    } catch {
      setGlobalPrompt(null);
      return 'unavailable';
    }
  }, [deferredPrompt]);

  return {
    canPrompt: Boolean(deferredPrompt || deferredInstallPromptGlobal),
    isInstalled,
    isIOS,
    isAndroid,
    promptInstall,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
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

