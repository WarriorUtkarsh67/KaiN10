import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  BellOff,
  X,
  CheckCheck,
  Trash2,
  MessageSquare,
  UserPlus,
  Heart,
  Sparkles,
} from 'lucide-react';
import { AppNotification, NotificationKind, formatRelativeTime } from '../types';
import { useBackHandler } from '../utils/backHistory';
import {
  BrowserPermissionState,
  isBrowserNotificationSupported,
} from '../utils/notifications';

type NotifFilter = 'all' | 'unread' | 'messages' | 'requests' | 'moments';

function getKindMeta(kind: NotificationKind, metaEmoji?: string) {
  switch (kind) {
    case 'message':
      return {
        bg: 'bg-[#0A84FF]',
        icon: <MessageSquare className="w-2.5 h-2.5 text-white" />,
      };
    case 'friend_request':
      return {
        bg: 'bg-[#30D158]',
        icon: <UserPlus className="w-2.5 h-2.5 text-white" />,
      };
    case 'moment_like':
      return {
        bg: 'bg-[#FF375F]',
        icon: <Heart className="w-2.5 h-2.5 text-white fill-white" />,
      };
    case 'moment_reaction':
      return {
        bg: 'bg-[#BF5AF2]',
        icon: metaEmoji ? (
          <span className="text-[9px] leading-none">{metaEmoji}</span>
        ) : (
          <Sparkles className="w-2.5 h-2.5 text-white" />
        ),
      };
    case 'moment_new':
    default:
      return {
        bg: 'bg-gradient-to-tr from-[#FF375F] to-[#BF5AF2]',
        icon: <Sparkles className="w-2.5 h-2.5 text-white" />,
      };
  }
}

// -------------------- FLOATING IN-APP TOAST BANNER --------------------
interface NotificationToastProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onOpen: (notification: AppNotification) => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  notification,
  onDismiss,
  onOpen,
}) => {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!notification || hovered) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [notification?.id, hovered, onDismiss]);

  const content = (
    <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] inset-x-0 z-[9998] flex justify-center px-3 pointer-events-none">
      <AnimatePresence mode="wait">
        {notification && (
          <motion.div
            key={notification.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -28, scale: 0.92, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -20, scale: 0.94, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.8 }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => onOpen(notification)}
            className="pointer-events-auto w-full max-w-[380px] pl-2.5 pr-2 py-2.5 rounded-[22px] bg-[#161622]/88 backdrop-blur-2xl border border-white/22 shadow-[0_18px_50px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] flex items-center gap-3 cursor-pointer"
          >
            {/* Avatar with kind badge */}
            <div className="relative shrink-0">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden glass-avatar-ring"
                style={{ backgroundColor: notification.avatarColor || '#0A84FF' }}
              >
                {notification.avatarUrl ? (
                  <img
                    src={notification.avatarUrl}
                    alt={notification.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (notification.title || 'K').slice(0, 1).toUpperCase()
                )}
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full flex items-center justify-center border-[1.5px] border-[#161622] ${
                  getKindMeta(notification.kind, notification.metaEmoji).bg
                }`}
              >
                {getKindMeta(notification.kind, notification.metaEmoji).icon}
              </span>
            </div>

            {/* Text */}
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-white truncate">
                  {notification.title}
                </p>
                <span className="text-[10px] text-white/50 shrink-0">Now</span>
              </div>
              <p className="text-[11.5px] text-white/75 truncate leading-snug">
                {notification.body}
              </p>
            </div>

            {/* Dismiss */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss();
              }}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-full hover:bg-white/12 text-white/55 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

// -------------------- NOTIFICATION CENTER SHEET --------------------
interface NotificationsSheetProps {
  open: boolean;
  notifications: AppNotification[];
  browserPermission: BrowserPermissionState;
  browserAlertsEnabled: boolean;
  onClose: () => void;
  onOpenNotification: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onRemoveOne: (id: string) => void;
  onEnableBrowserAlerts: () => void;
}

const FILTER_TABS: { id: NotifFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'messages', label: 'Chats' },
  { id: 'requests', label: 'Requests' },
  { id: 'moments', label: 'Moments' },
];

export const NotificationsSheet: React.FC<NotificationsSheetProps> = ({
  open,
  notifications,
  browserPermission,
  browserAlertsEnabled,
  onClose,
  onOpenNotification,
  onMarkAllRead,
  onClearAll,
  onRemoveOne,
  onEnableBrowserAlerts,
}) => {
  const [filter, setFilter] = useState<NotifFilter>('all');

  useBackHandler(open, onClose, 'notifications');

  useEffect(() => {
    if (!open) setFilter('all');
  }, [open]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const visibleItems = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread') return !n.read;
      if (filter === 'messages') return n.kind === 'message';
      if (filter === 'requests') return n.kind === 'friend_request';
      if (filter === 'moments') {
        return (
          n.kind === 'moment_like' ||
          n.kind === 'moment_reaction' ||
          n.kind === 'moment_new'
        );
      }
      return true;
    });
  }, [notifications, filter]);

  const showBrowserPrompt =
    isBrowserNotificationSupported() &&
    browserPermission !== 'denied' &&
    !(browserPermission === 'granted' && browserAlertsEnabled);

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="notif-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[9985] bg-black/62 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4 overflow-hidden"
        >
          <motion.div
            key="notif-sheet-card"
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: 42, scale: 0.96, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 34, scale: 0.97, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.88 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[84dvh] sm:h-[640px] max-h-full rounded-t-[28px] sm:rounded-[28px] bg-[#12121C]/94 backdrop-blur-2xl border border-white/18 shadow-[0_24px_80px_rgba(0,0,0,0.82)] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            {/* Drag handle on mobile */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-9 h-1 rounded-full bg-white/25" />
            </div>

            {/* Header */}
            <div className="px-4 pt-3 pb-3 border-b border-white/10 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#0A84FF]/20 border border-[#64D2FF]/30 flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4 text-[#64D2FF]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-white">Notifications</h3>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#0A84FF] text-[10px] font-semibold text-white tabular-nums">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-white/55">
                      Messages, requests &amp; Moments activity
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      title="Mark all as read"
                      aria-label="Mark all notifications as read"
                      className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/16 text-[#64D2FF] flex items-center justify-center cursor-pointer"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearAll}
                      title="Clear all"
                      aria-label="Clear all notifications"
                      className="w-8 h-8 rounded-full bg-white/8 hover:bg-[#FF453A]/25 text-white/70 hover:text-[#FF6961] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close notifications"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {FILTER_TABS.map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`relative px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active ? 'text-white' : 'text-white/55 hover:text-white/85'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="notifFilterActivePill"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-white/16 border border-white/15"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Browser Alerts Prompt */}
            {showBrowserPrompt && (
              <div className="mx-3.5 mt-3 p-3 rounded-[16px] bg-[#0A84FF]/14 border border-[#64D2FF]/25 flex items-center justify-between gap-2.5 shrink-0">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Enable browser alerts</p>
                  <p className="text-[11px] text-white/65 leading-snug">
                    Get notified even when Kai Chat is in another tab.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onEnableBrowserAlerts}
                  className="px-3 py-1.5 rounded-full glass-btn-primary text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Enable
                </button>
              </div>
            )}

            {/* List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5">
              {visibleItems.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-8 gap-2.5">
                  <div className="w-12 h-12 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/40">
                    <BellOff className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-white/85">
                    {filter === 'unread' ? 'All caught up' : 'No notifications yet'}
                  </p>
                  <p className="text-xs text-white/50 max-w-[230px] leading-relaxed">
                    {filter === 'unread'
                      ? 'You have read all your recent alerts.'
                      : 'New messages, friend requests, and Moments activity will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <AnimatePresence initial={false}>
                    {visibleItems.map((item) => {
                      const meta = getKindMeta(item.kind, item.metaEmoji);
                      return (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 24, scale: 0.96 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          onClick={() => onOpenNotification(item)}
                          className={`group flex items-center gap-3 px-3 py-2.5 rounded-[16px] cursor-pointer transition-colors ${
                            item.read
                              ? 'hover:bg-white/[0.06]'
                              : 'bg-[#0A84FF]/[0.11] hover:bg-[#0A84FF]/[0.17]'
                          }`}
                        >
                          {/* Avatar + badge */}
                          <div className="relative shrink-0">
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden glass-avatar-ring"
                              style={{ backgroundColor: item.avatarColor || '#0A84FF' }}
                            >
                              {item.avatarUrl ? (
                                <img
                                  src={item.avatarUrl}
                                  alt={item.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                (item.title || 'K').slice(0, 1).toUpperCase()
                              )}
                            </div>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full flex items-center justify-center border-[1.5px] border-[#12121C] ${meta.bg}`}
                            >
                              {meta.icon}
                            </span>
                          </div>

                          {/* Body */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-[13px] truncate ${
                                  item.read ? 'font-medium text-white/85' : 'font-semibold text-white'
                                }`}
                              >
                                {item.title}
                              </p>
                              <span className="text-[10.5px] text-white/45 shrink-0 tabular-nums">
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>
                            <p className="text-[11.5px] text-white/60 truncate mt-0.5">
                              {item.body}
                            </p>
                          </div>

                          {/* Unread dot & delete */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!item.read && (
                              <span className="w-2 h-2 rounded-full bg-[#0A84FF] shadow-[0_0_8px_rgba(10,132,255,0.8)]" />
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveOne(item.id);
                              }}
                              aria-label="Remove notification"
                              className="w-6 h-6 rounded-full opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white/14 text-white/50 hover:text-white flex items-center justify-center cursor-pointer transition-opacity"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
