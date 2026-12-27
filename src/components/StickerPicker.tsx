import React from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';

interface StickerPickerProps {
  onSelectSticker: (sticker: string) => void;
  onClose: () => void;
}

const STICKERS: string[] = [
  '🔥', '😂', '😭', '💀', '🤯', '😍',
  '🫡', '👏', '🤝', '💯', '😎', '🥳',
  '🤩', '😱', '🤔', '🙄', '😤', '🫶',
  '❤️', '💙', '⚡', '✨', '👑', '🚀',
  '📚', '📝', '🧠', '🎯', '🏆', '☕',
  '🎮', '🎧', '⚽', '🍕', '🌙', '🎉',
];

const SAYING_STICKERS: string[] = [
  'GG', 'BRB', 'OMW', 'LOL',
  'OMG', 'FR', 'NO CAP', 'BET',
  'W', 'L', 'GOAT', 'SLAY',
];

export const StickerPicker: React.FC<StickerPickerProps> = ({
  onSelectSticker,
  onClose,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 6 }}
      transition={{ duration: 0.24, ease: [0.34, 1.56, 0.64, 1] }}
      className="absolute bottom-full left-0 mb-3 w-[min(19.5rem,calc(100vw-2rem))] sm:w-80 glass-modal overflow-hidden z-40 origin-bottom-left"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/12 bg-white/5">
        <span className="text-xs font-semibold text-[#F5F5F7] tracking-wide">Stickers</span>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
          aria-label="Close stickers"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Single clean sticker grid */}
      <div className="p-3 max-h-60 overflow-y-auto space-y-2.5">
        <div className="grid grid-cols-6 gap-1.5">
          {STICKERS.map((emoji) => (
            <motion.button
              key={emoji}
              type="button"
              whileHover={{ scale: 1.18 }}
              whileTap={{ scale: 0.88 }}
              onClick={() => {
                onSelectSticker(emoji);
                onClose();
              }}
              className="h-10 rounded-xl flex items-center justify-center text-2xl hover:bg-white/12 transition-colors cursor-pointer"
            >
              {emoji}
            </motion.button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5 pt-2.5 border-t border-white/12">
          {SAYING_STICKERS.map((label) => (
            <motion.button
              key={label}
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                onSelectSticker(`[${label}]`);
                onClose();
              }}
              className="py-2 px-1 rounded-full bg-gradient-to-br from-[#0A84FF]/30 to-[#5E5CE6]/30 hover:from-[#0A84FF] hover:to-[#5E5CE6] border border-white/20 text-[11px] font-bold tracking-wide text-[#F5F5F7] transition-all cursor-pointer shadow-sm"
            >
              {label}
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
};
