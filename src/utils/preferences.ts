export interface AppPreferences {
  readReceipts: boolean;
  typingIndicators: boolean;
  showOnlineStatus: boolean;
  defaultWallpaperId: string;
  notificationsEnabled: boolean;
  browserNotifications: boolean;
  notifyMessages: boolean;
  notifyFriendRequests: boolean;
  notifyMoments: boolean;
}

const PREFS_KEY = 'kai_chat_prefs';

const DEFAULT_PREFS: AppPreferences = {
  readReceipts: true,
  typingIndicators: true,
  showOnlineStatus: true,
  defaultWallpaperId: 'default',
  notificationsEnabled: true,
  browserNotifications: false,
  notifyMessages: true,
  notifyFriendRequests: true,
  notifyMoments: true,
};

export function loadAppPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      readReceipts: parsed?.readReceipts !== false,
      typingIndicators: parsed?.typingIndicators !== false,
      showOnlineStatus: parsed?.showOnlineStatus !== false,
      defaultWallpaperId:
        typeof parsed?.defaultWallpaperId === 'string' && parsed.defaultWallpaperId.trim()
          ? parsed.defaultWallpaperId
          : 'default',
      notificationsEnabled: parsed?.notificationsEnabled !== false,
      browserNotifications: parsed?.browserNotifications === true,
      notifyMessages: parsed?.notifyMessages !== false,
      notifyFriendRequests: parsed?.notifyFriendRequests !== false,
      notifyMoments: parsed?.notifyMoments !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveAppPreferences(partial: Partial<AppPreferences>): AppPreferences {
  const next: AppPreferences = {
    ...loadAppPreferences(),
    ...partial,
  };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore restricted storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kai-prefs-changed', { detail: next }));
  }
  return next;
}

/**
 * Clears local UI caches (per-chat wallpaper/mute overrides and saved UI prefs)
 * without logging the user out or deleting Firestore data.
 */
export function resetLocalChatCaches(): number {
  let cleared = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('kai_wall_') ||
        k.startsWith('kai_mute_') ||
        k === PREFS_KEY
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      localStorage.removeItem(k);
      cleared += 1;
    });
  } catch {
    // Ignore restricted storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kai-prefs-changed', { detail: { ...DEFAULT_PREFS } }));
  }
  return cleared;
}
