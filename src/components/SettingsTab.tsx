import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Settings,
  Volume2,
  VolumeX,
  CheckCheck,
  MessageSquareMore,
  Radio,
  Palette,
  RotateCcw,
  User,
  Check,
  X,
  LogOut,
  Bell,
  BellRing,
  MessageSquare,
  UserPlus,
  Sparkles,
} from 'lucide-react';
import { CHAT_WALLPAPERS, UserProfile } from '../types';
import { sound } from '../utils/sound';
import {
  AppPreferences,
  loadAppPreferences,
  saveAppPreferences,
  resetLocalChatCaches,
} from '../utils/preferences';
import {
  BrowserPermissionState,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../utils/notifications';
import { CreatorBadge } from './CreatorBadge';
import { PWAInstallButton, APKDownloadButton } from './PWAInstallButton';

interface SettingsTabProps {
  currentUser: UserProfile;
  onOpenProfile: () => void;
  onLogout: () => void;
  onPreferencesChange?: (prefs: AppPreferences) => void;
  onSendTestNotification?: () => void;
  onBrowserPermissionChange?: (perm: BrowserPermissionState) => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  currentUser,
  onOpenProfile,
  onLogout,
  onPreferencesChange,
  onSendTestNotification,
  onBrowserPermissionChange,
  unreadNotificationsCount = 0,
  onOpenNotifications,
}) => {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(sound.isEnabled());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadAppPreferences());
  const [browserPerm, setBrowserPerm] = useState<BrowserPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const updatePref = (partial: Partial<AppPreferences>, toastMsg: string) => {
    const next = saveAppPreferences(partial);
    setPrefs(next);
    onPreferencesChange?.(next);
    if (soundEnabled) sound.playSend();
    showNotice(toastMsg);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    sound.setEnabled(next);
    if (next) sound.playSend();
    showNotice(next ? 'Sound effects turned on.' : 'Sound effects muted.');
  };

  const handleToggleBrowserAlerts = async () => {
    if (prefs.browserNotifications) {
      updatePref({ browserNotifications: false }, 'Browser alerts turned off.');
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    onBrowserPermissionChange?.(perm);
    if (perm === 'granted') {
      updatePref({ browserNotifications: true }, 'Browser alerts enabled.');
    } else if (perm === 'denied') {
      showNotice('Notifications are blocked in your browser settings.');
    } else {
      showNotice('Browser notifications are not supported here.');
    }
  };

  const handleResetCache = () => {
    resetLocalChatCaches();
    const defaults = loadAppPreferences();
    setPrefs(defaults);
    setSoundEnabled(true);
    sound.setEnabled(true);
    setConfirmReset(false);
    onPreferencesChange?.(defaults);
    showNotice('Local chat preferences & wallpaper cache reset.');
  };

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F5F5F7] overflow-y-auto relative">
      {/* Glass Header */}
      <header className="h-14 sm:h-16 px-4 sm:px-6 shrink-0 glass-header flex items-center justify-between gap-2 z-10 select-none">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#0A84FF]/20 border border-[#64D2FF]/35 flex items-center justify-center shrink-0">
            <Settings className="w-4 h-4 text-[#64D2FF]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate">
              Settings
            </h2>
            <p className="text-[11px] text-[#F5F5F7]/65 truncate">
              Notifications, Privacy &amp; Appearance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenNotifications && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={onOpenNotifications}
              aria-label="Open notifications"
              className="lg:hidden relative w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/14 text-[#F5F5F7]/85 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF453A] text-white text-[9.5px] font-bold flex items-center justify-center shadow-[0_2px_8px_rgba(255,69,58,0.65)] tabular-nums">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </motion.button>
          )}
          <button
            type="button"
            onClick={onOpenProfile}
            className="px-3 py-1.5 text-xs font-medium glass-btn-secondary flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <User className="w-3.5 h-3.5 text-[#64D2FF]" />
            <span className="hidden sm:inline">{currentUser.username}</span>
            <span className="sm:hidden">Profile</span>
          </button>
        </div>
      </header>

      {/* Toast Feedback */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.94, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, scale: 0.95, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="mx-4 sm:mx-6 mt-4 px-4 py-2.5 rounded-[16px] bg-[#0A84FF]/20 backdrop-blur-md border border-[#0A84FF]/35 text-[#F5F5F7] text-xs flex items-center justify-between shadow-lg z-20"
          >
            <span className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-[#30D158] shrink-0" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[#F5F5F7]/70 hover:text-white cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Cards */}
      <div className="flex-1 max-w-xl mx-auto w-full p-4 sm:p-6 space-y-5">
        {/* Section 1: Audio & Notifications */}
        <motion.section
          initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.03 }}
          className="glass-panel divide-y divide-white/10 overflow-hidden"
        >
          <div className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/55">
            Preferences &amp; Privacy
          </div>

          {/* 1. Sound Effects */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#0A84FF]/18 border border-[#64D2FF]/25 flex items-center justify-center shrink-0">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#64D2FF]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#F5F5F7]/55" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Sound Effects</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Play subtle audio chimes when sending or acting on messages
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              aria-label="Toggle sound effects"
              data-checked={soundEnabled ? 'true' : 'false'}
              onClick={handleToggleSound}
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* 2. Read Receipts */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#30D158]/16 border border-[#30D158]/25 flex items-center justify-center shrink-0">
                <CheckCheck className="w-4 h-4 text-[#30D158]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Read Receipts</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Let others see when you have read their messages
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.readReceipts}
              aria-label="Toggle read receipts"
              data-checked={prefs.readReceipts ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { readReceipts: !prefs.readReceipts },
                  !prefs.readReceipts ? 'Read receipts enabled.' : 'Read receipts turned off.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* 3. Typing Indicators */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#BF5AF2]/18 border border-[#BF5AF2]/25 flex items-center justify-center shrink-0">
                <MessageSquareMore className="w-4 h-4 text-[#D896FF]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Typing Indicators</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Show &ldquo;typing...&rdquo; while you compose a reply
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.typingIndicators}
              aria-label="Toggle typing indicators"
              data-checked={prefs.typingIndicators ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { typingIndicators: !prefs.typingIndicators },
                  !prefs.typingIndicators
                    ? 'Typing indicators enabled.'
                    : 'Typing indicators hidden.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* 4. Show Online Status */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#64D2FF]/16 border border-[#64D2FF]/25 flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4 text-[#64D2FF]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Show Online Status</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Broadcast your active status dot to friends
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.showOnlineStatus}
              aria-label="Toggle online status visibility"
              data-checked={prefs.showOnlineStatus ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { showOnlineStatus: !prefs.showOnlineStatus },
                  !prefs.showOnlineStatus
                    ? 'Online status is now visible.'
                    : 'Online status is now hidden.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>
        </motion.section>

        {/* Section 2: Notifications */}
        <motion.section
          initial={{ opacity: 0, y: 15, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.055 }}
          className="glass-panel divide-y divide-white/10 overflow-hidden"
        >
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/55">
              Notifications
            </span>
            {onSendTestNotification && (
              <button
                type="button"
                onClick={onSendTestNotification}
                className="px-2.5 py-1 rounded-full bg-[#0A84FF]/18 hover:bg-[#0A84FF]/28 border border-[#64D2FF]/30 text-[11px] font-semibold text-[#64D2FF] cursor-pointer transition-colors"
              >
                Send test alert
              </button>
            )}
          </div>

          {/* Master In-App Alerts */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#0A84FF]/18 border border-[#64D2FF]/25 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-[#64D2FF]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">In-App Alerts</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Show live glass banners and chime when activity arrives
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.notificationsEnabled}
              aria-label="Toggle in-app alerts"
              data-checked={prefs.notificationsEnabled ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { notificationsEnabled: !prefs.notificationsEnabled },
                  !prefs.notificationsEnabled ? 'In-app alerts turned on.' : 'In-app alerts paused.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* Browser / OS Push Alerts */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#30D158]/16 border border-[#30D158]/25 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 text-[#30D158]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Browser Notifications</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  {browserPerm === 'unsupported'
                    ? 'Not available in this browser'
                    : browserPerm === 'denied'
                    ? 'Blocked in browser site settings'
                    : prefs.browserNotifications && browserPerm === 'granted'
                    ? 'Alerts shown even when tab is in background'
                    : 'Allow alerts when Kai Chat is in another tab'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              disabled={browserPerm === 'unsupported'}
              aria-checked={prefs.browserNotifications && browserPerm === 'granted'}
              aria-label="Toggle browser notifications"
              data-checked={prefs.browserNotifications && browserPerm === 'granted' ? 'true' : 'false'}
              onClick={handleToggleBrowserAlerts}
              className="ios-toggle shrink-0 disabled:opacity-40"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* Message Alerts */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#0A84FF]/14 border border-[#0A84FF]/25 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4 text-[#64D2FF]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Messages</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Direct chats and group messages (respects muted chats)
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.notifyMessages}
              aria-label="Toggle message notifications"
              data-checked={prefs.notifyMessages ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { notifyMessages: !prefs.notifyMessages },
                  !prefs.notifyMessages ? 'Message alerts on.' : 'Message alerts off.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* Friend Request Alerts */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#30D158]/14 border border-[#30D158]/25 flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4 text-[#30D158]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Friend Requests</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Notify when someone sends you a request
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.notifyFriendRequests}
              aria-label="Toggle friend request notifications"
              data-checked={prefs.notifyFriendRequests ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { notifyFriendRequests: !prefs.notifyFriendRequests },
                  !prefs.notifyFriendRequests ? 'Friend request alerts on.' : 'Friend request alerts off.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>

          {/* Moments Activity Alerts */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#FF375F]/16 border border-[#FF375F]/25 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#FF6B8A]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Moments Activity</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Likes, reactions, and new Moments from friends
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.notifyMoments}
              aria-label="Toggle Moments notifications"
              data-checked={prefs.notifyMoments ? 'true' : 'false'}
              onClick={() =>
                updatePref(
                  { notifyMoments: !prefs.notifyMoments },
                  !prefs.notifyMoments ? 'Moments alerts on.' : 'Moments alerts off.'
                )
              }
              className="ios-toggle shrink-0"
            >
              <span className="ios-toggle-thumb" />
            </button>
          </div>
        </motion.section>

        {/* Section 3: Default Chat Wallpaper (Option 5) */}
        <motion.section
          initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.08 }}
          className="glass-panel p-4 space-y-3"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[12px] bg-[#FF9F0A]/18 border border-[#FFD60A]/25 flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4 text-[#FFD60A]" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#F5F5F7]">Default Chat Wallpaper</p>
              <p className="text-[11px] text-[#F5F5F7]/60">
                Applied to chats without a custom wallpaper
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            {CHAT_WALLPAPERS.map((w) => {
              const active = prefs.defaultWallpaperId === w.id;
              return (
                <motion.button
                  key={w.id}
                  type="button"
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                  onClick={() =>
                    updatePref({ defaultWallpaperId: w.id }, `Default wallpaper set to ${w.label}.`)
                  }
                  className={`relative h-12 rounded-[14px] px-3 flex items-center justify-between text-xs font-semibold border transition-colors cursor-pointer overflow-hidden ${
                    active
                      ? 'border-[#64D2FF] text-white shadow-[0_0_0_1px_rgba(100,210,255,0.4)]'
                      : 'border-white/14 text-[#F5F5F7]/80 hover:border-white/30'
                  }`}
                  style={{
                    background: w.style || 'rgba(255,255,255,0.06)',
                  }}
                >
                  <span className="relative z-10 truncate drop-shadow">{w.label}</span>
                  {active && <Check className="relative z-10 w-3.5 h-3.5 text-[#64D2FF] shrink-0" />}
                </motion.button>
              );
            })}
          </div>
        </motion.section>

        {/* Section 3b: App Install */}
        <motion.section
          initial={{ opacity: 0, y: 17, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.1 }}
          className="glass-panel divide-y divide-white/10 overflow-hidden"
        >
          <div className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/55">
            App
          </div>
          <PWAInstallButton variant="settings-row" onStatusChange={showNotice} />
          <APKDownloadButton variant="settings-row" />
        </motion.section>

        {/* Section 4: Local Storage & Reset (Option 6) */}
        <motion.section
          initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.13 }}
          className="glass-panel p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#FF453A]/16 border border-[#FF453A]/25 flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4 text-[#FF6961]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Reset Local Preferences</p>
                <p className="text-[11px] text-[#F5F5F7]/60">
                  Restore default settings, wallpapers, and mute flags on this device
                </p>
              </div>
            </div>

            {!confirmReset && (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3.5 py-1.5 text-xs font-semibold glass-btn-secondary cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>

          <AnimatePresence>
            {confirmReset && (
              <motion.div
                initial={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-between gap-2 pt-2 border-t border-white/10"
              >
                <span className="text-xs text-[#F5F5F7]/75">
                  Reset local preferences? You will stay signed in.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 text-xs font-medium glass-btn-ghost cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCache}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#FF453A] hover:bg-[#FF5B52] text-white cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* Credits + Quick Log Out */}
        <motion.div
          initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, delay: 0.17 }}
          className="p-4 glass-panel flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/55">
              Credits
            </p>
            <p className="text-[13px] font-semibold text-[#F5F5F7] mt-0.5 truncate">
              Utkarsh Singh (warrior)
            </p>
            <p className="text-[11px] text-[#F5F5F7]/60">Creator of Kai Chat</p>
          </div>
          <CreatorBadge size="sm" />
        </motion.div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full py-3.5 px-6 font-semibold text-sm glass-btn-secondary cursor-pointer flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4 text-[#64D2FF]" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );
};
