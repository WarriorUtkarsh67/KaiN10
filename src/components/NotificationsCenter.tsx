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
  Send,
  Reply,
  Check,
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

// -------------------- FULL-WIDTH HEADS-UP BANNER (WHATSAPP / iOS STYLE) --------------------
interface NotificationToastProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onOpen: (notification: AppNotification) => void;
  onQuickReply?: (chatId: string, text: string, notificationId: string) => Promise<void> | void;
  onMarkRead?: (notificationId: string) => void;
  onAcceptRequest?: (requestId: string, notificationId: string) => Promise<void> | void;
  onDeclineRequest?: (requestId: string, notificationId: string) => Promise<void> | void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  notification,
  onDismiss,
  onOpen,
  onQuickReply,
  onMarkRead,
  onAcceptRequest,
  onDeclineRequest,
}) => {
  const [hovered, setHovered] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setReplyOpen(false);
    setReplyText('');
    setBusy(false);
  }, [notification?.id]);

  useEffect(() => {
    if (!notification || hovered || replyOpen || busy) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [notification?.id, hovered, replyOpen, busy, onDismiss]);

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!notification?.chatId || !replyText.trim() || !onQuickReply || busy) return;
    setBusy(true);
    try {
      await onQuickReply(notification.chatId, replyText.trim(), notification.id);
      setReplyText('');
      setReplyOpen(false);
      onDismiss();
    } finally {
      setBusy(false);
    }
  };

  const canQuickReply = Boolean(
    notification?.kind === 'message' && notification.chatId && onQuickReply
  );
  const canHandleRequest = Boolean(
    notification?.kind === 'friend_request' && notification.requestId && (onAcceptRequest || onDeclineRequest)
  );
  const canMarkRead = Boolean(notification && onMarkRead && !notification.read);
  const isMoment =
    notification?.kind === 'moment_like' ||
    notification?.kind === 'moment_reaction' ||
    notification?.kind === 'moment_new';

  const content = (
    <div className="fixed top-0 inset-x-0 z-[9998] px-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 sm:pt-3 flex justify-center pointer-events-none">
      <AnimatePresence mode="wait">
        {notification && (
          <motion.div
            key={notification.id}
            role="status"
            aria-live="polite"
            drag="y"
            dragConstraints={{ top: -140, bottom: 0 }}
            dragElastic={0.18}
            onDragEnd={(_e, info) => {
              if (info.offset.y < -42 || info.velocity.y < -320) {
                onDismiss();
              }
            }}
            initial={{ opacity: 0, y: -110, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -100, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32, mass: 0.82 }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => {
              if (!replyOpen) onOpen(notification);
            }}
            className="pointer-events-auto w-full max-w-[460px] rounded-[22px] bg-[#141722]/94 backdrop-blur-2xl border border-white/22 shadow-[0_18px_52px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.24)] overflow-hidden cursor-pointer touch-pan-x"
          >
            {/* App header row (like WhatsApp / Android / iOS top heads-up banner) */}
            <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-4.5 h-4.5 rounded-[6px] bg-black border border-white/15 flex items-center justify-center shrink-0 overflow-hidden shadow-[0_1px_6px_rgba(10,100,255,0.4)]">
                  <img
                    src="/assets/aistudio/file_0000000013989211b3d7b9ad635e8963_7cb795ee.png"
                    alt="Kai Chat"
                    className="w-full h-full object-contain scale-[1.45]"
                  />
                </span>
                <span className="text-[11px] font-semibold text-white/80 tracking-tight">
                  Kai Chat
                </span>
                <span className="text-[10px] text-white/40">•</span>
                <span className="text-[10.5px] text-white/50">now</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss();
                }}
                aria-label="Dismiss notification"
                className="w-6 h-6 rounded-full hover:bg-white/12 text-white/55 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Avatar + Sender + Message Body */}
            <div className="px-3.5 pb-2.5 flex items-start gap-3">
              <div className="relative shrink-0 mt-0.5">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-white overflow-hidden glass-avatar-ring"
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
                  className={`absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full flex items-center justify-center border-[1.5px] border-[#141722] ${
                    getKindMeta(notification.kind, notification.metaEmoji).bg
                  }`}
                >
                  {getKindMeta(notification.kind, notification.metaEmoji).icon}
                </span>
              </div>

              <div className="min-w-0 flex-1 text-left">
                <p className="text-[14px] font-semibold text-white leading-snug truncate">
                  {notification.title}
                </p>
                <p className="text-[12.5px] text-white/80 leading-snug line-clamp-2 mt-0.5">
                  {notification.body}
                </p>
              </div>
            </div>

            {/* Inline Reply Box (WhatsApp quick reply right inside top banner) */}
            <AnimatePresence>
              {replyOpen && canQuickReply && (
                <motion.form
                  onSubmit={handleReplySubmit}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="px-3.5 pb-2.5 overflow-hidden"
                >
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      autoFocus
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`Reply to ${notification.title}...`}
                      className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-white/10 border border-white/18 text-xs text-white placeholder:text-white/45 focus:outline-hidden focus:border-[#64D2FF]/60"
                    />
                    <button
                      type="submit"
                      disabled={!replyText.trim() || busy}
                      aria-label="Send reply"
                      className="w-8 h-8 rounded-full glass-btn-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Quick Action Bar */}
            {(canQuickReply || canHandleRequest || canMarkRead || isMoment) && !replyOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="px-3.5 py-2 border-t border-white/10 bg-white/[0.03] flex items-center gap-2 flex-wrap"
              >
                {canQuickReply && (
                  <button
                    type="button"
                    onClick={() => setReplyOpen(true)}
                    className="px-3 py-1 rounded-full bg-[#0A84FF]/22 hover:bg-[#0A84FF]/34 border border-[#64D2FF]/35 text-[11.5px] font-semibold text-[#7AD6FF] flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Reply className="w-3 h-3" />
                    <span>Reply</span>
                  </button>
                )}

                {canHandleRequest && notification.requestId && (
                  <>
                    {onAcceptRequest && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await onAcceptRequest(notification.requestId!, notification.id);
                          } finally {
                            setBusy(false);
                            onDismiss();
                          }
                        }}
                        className="px-3 py-1 rounded-full bg-[#30D158]/22 hover:bg-[#30D158]/34 border border-[#30D158]/40 text-[11.5px] font-semibold text-[#64E886] flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40"
                      >
                        <Check className="w-3 h-3" />
                        <span>Accept</span>
                      </button>
                    )}
                    {onDeclineRequest && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await onDeclineRequest(notification.requestId!, notification.id);
                          } finally {
                            setBusy(false);
                            onDismiss();
                          }
                        }}
                        className="px-3 py-1 rounded-full bg-white/10 hover:bg-[#FF453A]/25 border border-white/14 text-[11.5px] font-medium text-white/80 hover:text-[#FF8A80] cursor-pointer transition-colors disabled:opacity-40"
                      >
                        Decline
                      </button>
                    )}
                  </>
                )}

                {isMoment && (
                  <button
                    type="button"
                    onClick={() => onOpen(notification)}
                    className="px-3 py-1 rounded-full bg-[#BF5AF2]/22 hover:bg-[#BF5AF2]/32 border border-[#BF5AF2]/35 text-[11.5px] font-semibold text-[#E0A8FF] cursor-pointer transition-colors"
                  >
                    View Moment
                  </button>
                )}

                {canMarkRead && (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead?.(notification.id);
                      onDismiss();
                    }}
                    className="ml-auto px-2.5 py-1 rounded-full hover:bg-white/10 text-[11.5px] font-medium text-white/65 hover:text-white cursor-pointer transition-colors"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            )}

            {/* Native-style swipe-up grab handle */}
            <div className="py-1 flex justify-center pointer-events-none">
              <span className="w-9 h-[3px] rounded-full bg-white/22" />
            </div>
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
