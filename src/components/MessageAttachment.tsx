import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, X } from 'lucide-react';
import { ChatMessage } from '../types';

interface MessageAttachmentProps {
  message: ChatMessage;
  isMine: boolean;
}

export const isBadgeSticker = (sticker?: string): boolean =>
  Boolean(sticker && sticker.startsWith('[') && sticker.endsWith(']'));

export const MessageAttachment: React.FC<MessageAttachmentProps> = ({ message }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const imageUrl = message.imageUrl || (message.attachmentType === 'image' ? message.attachmentUrl : undefined);

  if (!imageUrl && !message.sticker) return null;

  // Sticker rendering (large & crisp)
  if (message.sticker) {
    if (isBadgeSticker(message.sticker)) {
      const label = message.sticker.slice(1, -1);
      return (
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }}
          className="px-5 py-3 rounded-[20px] bg-gradient-to-br from-[#0A84FF] via-[#5E5CE6] to-[#BF5AF2] border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_12px_32px_rgba(94,92,230,0.35)] select-none"
        >
          <span className="text-2xl sm:text-3xl font-black tracking-wider text-white drop-shadow">
            {label}
          </span>
        </motion.div>
      );
    }
    return (
      <motion.div
        initial={{ scale: 0.82, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.26, ease: [0.34, 1.56, 0.64, 1] }}
        className="text-6xl sm:text-7xl leading-none select-none drop-shadow-lg py-1"
      >
        {message.sticker}
      </motion.div>
    );
  }

  // Image rendering with glass border, 16px radius, and glass lightbox preview
  if (imageUrl) {
    return (
      <>
        <div className="mb-2 rounded-[16px] overflow-hidden border border-white/20 bg-black/30 relative group shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
          <img
            src={imageUrl}
            alt={message.attachmentName || 'Shared image'}
            onClick={() => setLightboxOpen(true)}
            className="w-full h-auto max-h-72 object-cover rounded-[16px] cursor-pointer hover:opacity-95 transition-opacity"
            loading="lazy"
          />
          <a
            href={imageUrl}
            download={message.attachmentName || 'image'}
            target="_blank"
            rel="noopener noreferrer"
            title="Download image"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2 right-2 p-2 rounded-full bg-black/55 backdrop-blur-md border border-white/20 hover:bg-black/75 text-white opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
        </div>

        <AnimatePresence>
          {lightboxOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[10px] flex items-center justify-center p-4"
              onClick={() => setLightboxOpen(false)}
            >
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="absolute top-5 right-5 w-10 h-10 rounded-full glass-pill flex items-center justify-center text-[#F5F5F7] hover:bg-white/15 transition-colors cursor-pointer"
                aria-label="Close image preview"
              >
                <X className="w-5 h-5" />
              </button>
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ duration: 0.26, ease: [0.34, 1.56, 0.64, 1] }}
                className="p-2 glass-modal max-w-full max-h-[88vh]"
                onClick={(e) => e.stopPropagation()}
              >
                <img
                  src={imageUrl}
                  alt={message.attachmentName || 'Preview'}
                  className="max-w-full max-h-[82vh] rounded-[18px] object-contain"
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return null;
};
