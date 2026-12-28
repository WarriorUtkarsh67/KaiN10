import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Copy, Check, Trash2 } from 'lucide-react';
import { ChatMessage } from '../types';

export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'] as const;

interface MessageActionBarProps {
  message: ChatMessage;
  currentUsername: string;
  isMine: boolean;
  canDelete: boolean;
  isCopied: boolean;
  visible: boolean;
  onReact: (emoji: string) => void;
  onCopy: () => void;
  onDelete: () => void;
  onClose?: () => void;
}

export const MessageActionBar: React.FC<MessageActionBarProps> = ({
  message,
  currentUsername,
  isMine,
  canDelete,
  isCopied,
  visible,
  onReact,
  onCopy,
  onDelete,
  onClose,
}) => {
  const userKey = currentUsername.trim().toLowerCase();
  const reactions = message.reactions || {};

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.88, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.88, y: 4 }}
          transition={{ type: 'spring', stiffness: 460, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className={`flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[#161622]/90 backdrop-blur-2xl border border-white/20 shadow-[0_12px_32px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.28)] z-30 max-w-[calc(100vw-2.5rem)] overflow-x-auto no-scrollbar ${
            isMine ? 'self-end' : 'self-start'
          }`}
          role="toolbar"
          aria-label="Message actions"
        >
          {QUICK_REACTIONS.map((emoji) => {
            const list = Array.isArray(reactions[emoji]) ? reactions[emoji] : [];
            const active = list.map((u) => u.toLowerCase()).includes(userKey);
            return (
              <motion.button
                key={emoji}
                type="button"
                whileHover={{ scale: 1.25, y: -2 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                onClick={() => {
                  onReact(emoji);
                  onClose?.();
                }}
                aria-label={`React with ${emoji}`}
                title={`React with ${emoji}`}
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[15px] sm:text-[17px] leading-none cursor-pointer shrink-0 transition-colors ${
                  active
                    ? 'bg-[#0A84FF]/30 ring-1 ring-[#64D2FF]/60'
                    : 'hover:bg-white/12'
                }`}
              >
                {emoji}
              </motion.button>
            );
          })}

          <div className="w-px h-4 bg-white/18 mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={() => {
              onCopy();
              onClose?.();
            }}
            aria-label={isCopied ? 'Copied' : 'Copy message'}
            title={isCopied ? 'Copied!' : 'Copy message'}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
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
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[#FF6961]/85 hover:text-[#FF6961] hover:bg-[#FF453A]/18 transition-colors cursor-pointer shrink-0"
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
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              whileTap={{ scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 520, damping: 28 }}
              onClick={(e) => {
                e.stopPropagation();
                onToggleReaction(emoji);
              }}
              title={users.join(', ')}
              aria-label={`${emoji} reaction (${count})`}
              className={`h-6 px-2 rounded-full flex items-center gap-1 text-[12px] leading-none backdrop-blur-xl border shadow-[0_4px_12px_rgba(0,0,0,0.35)] cursor-pointer transition-colors ${
                reacted
                  ? 'bg-[#0A84FF]/30 border-[#64D2FF]/55 text-white'
                  : 'bg-[#1A1A28]/85 border-white/18 text-[#F5F5F7]/90 hover:bg-white/15'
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
