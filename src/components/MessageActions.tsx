import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Copy,
  Check,
  Trash2,
  Eye,
  X,
  CheckCheck,
  Reply,
  Pencil,
  Forward,
  Star,
  Pin,
} from 'lucide-react';
import { ChatMessage, UserProfile, isCreator } from '../types';
import { CreatorBadge } from './CreatorBadge';

export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'] as const;

interface MessageActionBarProps {
  message: ChatMessage;
  currentUsername: string;
  isMine: boolean;
  canDelete: boolean;
  isCopied: boolean;
  isStarred?: boolean;
  isPinned?: boolean;
  visible: boolean;
  onReact: (emoji: string) => void;
  onCopy: () => void;
  onDelete: () => void;
  onReply?: () => void;
  onEdit?: () => void;
  onForward?: () => void;
  onToggleStar?: () => void;
  onTogglePin?: () => void;
  onShowInfo?: () => void;
  onClose?: () => void;
}

export const MessageActionBar: React.FC<MessageActionBarProps> = ({
  message,
  currentUsername,
  isMine,
  canDelete,
  isCopied,
  isStarred = false,
  isPinned = false,
  visible,
  onReact,
  onCopy,
  onDelete,
  onReply,
  onEdit,
  onForward,
  onToggleStar,
  onTogglePin,
  onShowInfo,
  onClose,
}) => {
  const userKey = currentUsername.trim().toLowerCase();
  const reactions = message.reactions || {};

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.72, y: 12, filter: 'blur(10px)' }}
          animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: 0.78, y: 8, filter: 'blur(8px)' }}
          transition={{ type: 'spring', stiffness: 430, damping: 26, mass: 0.78 }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={`flex flex-wrap sm:flex-nowrap items-center gap-0.5 px-1.5 py-1 rounded-[20px] sm:rounded-full bg-[#161622]/92 backdrop-blur-2xl border border-white/24 shadow-[0_16px_42px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.38)] z-30 max-w-[calc(100vw-2rem)] ${
            isMine ? 'self-end' : 'self-start'
          }`}
          role="toolbar"
          aria-label="Message actions"
        >
          {QUICK_REACTIONS.map((emoji, idx) => {
            const list = Array.isArray(reactions[emoji]) ? reactions[emoji] : [];
            const active = list.map((u) => u.toLowerCase()).includes(userKey);
            return (
              <motion.button
                key={emoji}
                type="button"
                initial={{ opacity: 0, scale: 0.4, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{
                  type: 'spring',
                  stiffness: 520,
                  damping: 22,
                  delay: idx * 0.02,
                }}
                whileHover={{ scale: 1.28, y: -3 }}
                whileTap={{ scale: 0.86 }}
                onClick={() => {
                  onReact(emoji);
                  onClose?.();
                }}
                aria-label={`React with ${emoji}`}
                title={`React with ${emoji}`}
                className={`w-7 h-7 rounded-full flex items-center justify-center text-[15px] leading-none cursor-pointer shrink-0 transition-colors ${
                  active
                    ? 'bg-[#0A84FF]/32 ring-1 ring-[#64D2FF]/65'
                    : 'hover:bg-white/14'
                }`}
              >
                {emoji}
              </motion.button>
            );
          })}

          <div className="w-px h-4 bg-white/18 mx-0.5 shrink-0 hidden sm:block" />

          {onReply && (
            <button
              type="button"
              onClick={() => {
                onReply();
                onClose?.();
              }}
              aria-label="Reply"
              title="Reply"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#F5F5F7]/80 hover:text-[#64D2FF] hover:bg-white/12 transition-colors cursor-pointer shrink-0"
            >
              <Reply className="w-3.5 h-3.5" />
            </button>
          )}

          {onEdit && isMine && message.text && (
            <button
              type="button"
              onClick={() => {
                onEdit();
                onClose?.();
              }}
              aria-label="Edit message"
              title="Edit message"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#F5F5F7]/80 hover:text-[#FFD60A] hover:bg-white/12 transition-colors cursor-pointer shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}

          {onForward && (
            <button
              type="button"
              onClick={() => {
                onForward();
                onClose?.();
              }}
              aria-label="Forward message"
              title="Forward"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#F5F5F7]/80 hover:text-white hover:bg-white/12 transition-colors cursor-pointer shrink-0"
            >
              <Forward className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleStar && (
            <button
              type="button"
              onClick={() => {
                onToggleStar();
                onClose?.();
              }}
              aria-label={isStarred ? 'Unstar message' : 'Star message'}
              title={isStarred ? 'Unstar' : 'Star'}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isStarred
                  ? 'text-[#FFD60A] bg-[#FFD60A]/15'
                  : 'text-[#F5F5F7]/80 hover:text-[#FFD60A] hover:bg-white/12'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
            </button>
          )}

          {onTogglePin && (
            <button
              type="button"
              onClick={() => {
                onTogglePin();
                onClose?.();
              }}
              aria-label={isPinned ? 'Unpin message' : 'Pin message'}
              title={isPinned ? 'Unpin' : 'Pin'}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isPinned
                  ? 'text-[#64D2FF] bg-[#64D2FF]/15'
                  : 'text-[#F5F5F7]/80 hover:text-[#64D2FF] hover:bg-white/12'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}

          {onShowInfo && (
            <button
              type="button"
              onClick={() => {
                onShowInfo();
                onClose?.();
              }}
              aria-label="Seen by info"
              title="Seen by info"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#F5F5F7]/80 hover:text-[#64D2FF] hover:bg-white/12 transition-colors cursor-pointer shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onCopy();
              onClose?.();
            }}
            aria-label={isCopied ? 'Copied' : 'Copy message'}
            title={isCopied ? 'Copied!' : 'Copy message'}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isCopied
                ? 'text-[#30D158] bg-[#30D158]/15'
                : 'text-[#F5F5F7]/80 hover:text-white hover:bg-white/12'
            }`}
          >
            {isCopied ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete();
                onClose?.();
              }}
              aria-label="Delete message"
              title="Delete message"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#FF6961]/85 hover:text-[#FF6961] hover:bg-[#FF453A]/18 transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface ReactionPillsProps {
  reactions?: Record<string, string[]>;
  currentUsername: string;
  isMine: boolean;
  onToggleReaction: (emoji: string) => void;
}

export const ReactionPills: React.FC<ReactionPillsProps> = ({
  reactions,
  currentUsername,
  isMine,
  onToggleReaction,
}) => {
  if (!reactions) return null;

  const entries = Object.entries(reactions).filter(
    ([, users]) => Array.isArray(users) && users.length > 0
  );
  if (entries.length === 0) return null;

  const userKey = currentUsername.trim().toLowerCase();

  return (
    <div
      className={`flex flex-wrap items-center gap-1 -mt-1.5 relative z-10 px-1 ${
        isMine ? 'justify-end' : 'justify-start'
      }`}
    >
      <AnimatePresence initial={false}>
        {entries.map(([emoji, users]) => {
          const reacted = users.some((u) => String(u).toLowerCase() === userKey);
          const count = users.length;
          return (
            <motion.button
              key={emoji}
              type="button"
              layout
              initial={{ opacity: 0, scale: 0.35, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.35, y: 4 }}
              whileHover={{ scale: 1.12, y: -1 }}
              whileTap={{ scale: 0.86 }}
              transition={{ type: 'spring', stiffness: 480, damping: 22, mass: 0.7 }}
              onClick={(e) => {
                e.stopPropagation();
                onToggleReaction(emoji);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              title={users.join(', ')}
              aria-label={`${emoji} reaction (${count})`}
              className={`h-6 px-2 rounded-full flex items-center gap-1 text-[12px] leading-none backdrop-blur-xl border shadow-[0_6px_16px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.28)] cursor-pointer transition-colors ${
                reacted
                  ? 'bg-[#0A84FF]/32 border-[#64D2FF]/60 text-white'
                  : 'bg-[#1A1A28]/85 border-white/20 text-[#F5F5F7]/90 hover:bg-white/16'
              }`}
            >
              <span className="text-[13px] leading-none">{emoji}</span>
              {count > 1 && (
                <span className="text-[11px] font-semibold tabular-nums">
                  {count}
                </span>
              )}
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

export interface ReaderEntry {
  usernameLower: string;
  displayName: string;
  avatarColor: string;
  avatarUrl?: string;
  readAt: string;
}

/**
 * Returns sorted list of users (excluding the message sender) who have read a message
 */
export function getMessageReaders(
  message: ChatMessage,
  registeredUsers: UserProfile[] = []
): ReaderEntry[] {
  const readBy = message.readBy;
  if (!readBy || typeof readBy !== 'object') return [];
  const senderLower = (message.senderName || '').trim().toLowerCase();

  return Object.entries(readBy)
    .filter(([key, ts]) => key.toLowerCase() !== senderLower && Boolean(ts))
    .map(([key, ts]) => {
      const keyLower = key.toLowerCase();
      const matched = registeredUsers.find(
        (u) => u.username.toLowerCase() === keyLower || u.id.toLowerCase() === keyLower
      );
      return {
        usernameLower: keyLower,
        displayName: matched?.username || key,
        avatarColor: matched?.avatarColor || '#0A84FF',
        avatarUrl: matched?.avatarUrl,
        readAt: String(ts),
      };
    })
    .sort((a, b) => new Date(b.readAt).getTime() - new Date(a.readAt).getTime());
}

function formatReadTimestamp(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return 'Just now';
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) return timeStr;
  const dayStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${dayStr} · ${timeStr}`;
}

interface MessageReadInfoModalProps {
  message: ChatMessage | null;
  registeredUsers: UserProfile[];
  isDirectChat?: boolean;
  directRecipientName?: string;
  onClose: () => void;
}

export const MessageReadInfoModal: React.FC<MessageReadInfoModalProps> = ({
  message,
  registeredUsers,
  isDirectChat = false,
  directRecipientName,
  onClose,
}) => {
  const readers = message ? getMessageReaders(message, registeredUsers) : [];
  const preview = message
    ? message.text
      ? message.text
      : message.sticker
      ? `${message.sticker} Sticker`
      : message.type === 'video' || message.attachmentType === 'video'
      ? 'Video attachment'
      : message.type === 'file' || message.attachmentType === 'file'
      ? message.fileName
        ? `File: ${message.fileName}`
        : 'File attachment'
      : message.type === 'image' ||
        message.attachmentType === 'image' ||
        message.imageUrl ||
        message.attachmentUrl ||
        message.fileId
      ? 'Image attachment'
      : 'Message'
    : '';

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key="read-info-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            key="read-info-card"
            initial={{ opacity: 0, scale: 0.88, y: 18, filter: 'blur(12px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.92, y: 10, filter: 'blur(10px)' }}
            transition={{ type: 'spring', stiffness: 400, damping: 30, mass: 0.85 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[85dvh] glass-modal flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-white/12 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <CheckCheck className="w-4 h-4 text-[#64D2FF]" />
                <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#F5F5F7]">
                  Message Info
                </h3>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                onClick={onClose}
                aria-label="Close message info"
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>

            {/* Message Preview */}
            <div className="px-4 pt-3.5 pb-3 border-b border-white/10 shrink-0">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#F5F5F7]/50 mb-1.5">
                {message.senderName} · {formatReadTimestamp(message.createdAt)}
              </p>
              <div className="px-3 py-2 rounded-[14px] bg-white/8 border border-white/12 text-[13px] text-[#F5F5F7]/90 line-clamp-3 break-words">
                {preview}
              </div>
            </div>

            {/* Readers List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[#64D2FF]">
                  Read by
                </span>
                <span className="text-[11px] font-semibold text-[#F5F5F7]/65 tabular-nums">
                  {readers.length}
                </span>
              </div>

              {readers.length === 0 ? (
                <div className="py-6 text-center space-y-1">
                  <Eye className="w-6 h-6 text-[#F5F5F7]/30 mx-auto" />
                  <p className="text-[13px] text-[#F5F5F7]/65">
                    {isDirectChat && directRecipientName
                      ? `Not read by ${directRecipientName} yet.`
                      : 'No one else has read this message yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {readers.map((reader, idx) => (
                    <motion.div
                      key={reader.usernameLower}
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 28,
                        delay: Math.min(idx * 0.04, 0.24),
                      }}
                      className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-[14px] bg-white/6 border border-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0 glass-avatar-ring"
                          style={{ backgroundColor: reader.avatarColor }}
                        >
                          {reader.avatarUrl ? (
                            <img
                              src={reader.avatarUrl}
                              alt={reader.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            reader.displayName.slice(0, 1).toUpperCase()
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[14px] font-medium text-[#F5F5F7] truncate">
                            {reader.displayName}
                          </span>
                          {isCreator(reader.displayName) && <CreatorBadge size="sm" />}
                        </div>
                      </div>
                      <span className="text-[11px] text-[#F5F5F7]/60 shrink-0 tabular-nums">
                        {formatReadTimestamp(reader.readAt)}
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
