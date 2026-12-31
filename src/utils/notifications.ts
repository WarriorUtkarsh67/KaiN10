import { AppNotification } from '../types';
import { sound } from './sound';

const MAX_STORED_NOTIFICATIONS = 60;
const CHIME_COOLDOWN_MS = 450;

let lastChimeAt = 0;

function getStorageKey(userId: string): string {
  return `kai_notifs_${userId.trim().toLowerCase()}`;
}

export function loadNotifications(userId: string): AppNotification[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (n): n is AppNotification =>
          Boolean(n) &&
          typeof n.id === 'string' &&
          typeof n.title === 'string' &&
          typeof n.body === 'string' &&
          typeof n.createdAt === 'string'
      )
      .slice(0, MAX_STORED_NOTIFICATIONS);
  } catch {
    return [];
  }
}

export function saveNotifications(userId: string, list: AppNotification[]): void {
  if (!userId) return;
  try {
    localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify(list.slice(0, MAX_STORED_NOTIFICATIONS))
    );
  } catch {
    // Ignore restricted storage / quota errors
  }
}

export function clearStoredNotifications(userId: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(getStorageKey(userId));
  } catch {
    // Ignore restricted storage errors
  }
}

export function isChatMuted(chatId: string): boolean {
  try {
    return localStorage.getItem(`kai_mute_${chatId}`) === '1';
  } catch {
    return false;
  }
}

export function playNotificationChime(): void {
  const now = Date.now();
  if (now - lastChimeAt < CHIME_COOLDOWN_MS) return;
  lastChimeAt = now;
  sound.playReceive();
}

export type BrowserPermissionState = NotificationPermission | 'unsupported';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): BrowserPermissionState {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'denied';
  }
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export function updateAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Badge API unsupported or restricted
  }
}

interface BrowserNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  data?: Record<string, unknown>;
  onClick?: () => void;
}

export async function showBrowserNotification({
  title,
  body,
  tag,
  data,
  onClick,
}: BrowserNotificationOptions): Promise<boolean> {
  if (getBrowserNotificationPermission() !== 'granted') return false;

  // Prefer ServiceWorkerRegistration.showNotification (required on Android Chrome & PWAs)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await registerNotificationServiceWorker();
      if (reg && typeof reg.showNotification === 'function') {
        const isMsg = data?.kind === 'message';
        const baseOpts: NotificationOptions = {
          body,
          tag,
          icon: '/icon-192.png',
          badge: '/favicon-32x32.png',
          data: data || null,
        };
        try {
          await reg.showNotification(title, {
            ...baseOpts,
            vibrate: [180, 70, 180],
            renotify: true,
            actions: isMsg
              ? [
                  { action: 'open', title: 'Reply' },
                  { action: 'mark_read', title: 'Mark read' },
                ]
              : [{ action: 'open', title: 'Open' }],
          } as NotificationOptions);
          return true;
        } catch {
          // Retry without actions/vibrate if browser restricts them
          await reg.showNotification(title, baseOpts);
          return true;
        }
      }
    } catch {
      // Fall through to window Notification constructor
    }
  }

  try {
    const notif = new Notification(title, {
      body,
      tag,
      icon: '/icon-192.png',
      badge: '/favicon-32x32.png',
      silent: false,
    });

    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors in restricted frames
      }
      notif.close();
      onClick?.();
    };

    window.setTimeout(() => {
      try {
        notif.close();
      } catch {
        // Ignore
      }
    }, 5500);

    return true;
  } catch {
    return false;
  }
}
