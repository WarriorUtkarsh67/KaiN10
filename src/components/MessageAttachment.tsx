import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, FileText, X } from 'lucide-react';
import { ChatMessage } from '../types';
import { getChatMediaUrl, formatFileSize } from '../lib/appwrite';

interface MessageAttachmentProps {
  message: ChatMessage;
  isMine: boolean;
}

export const isBadgeSticker = (sticker?: string): boolean =>
  Boolean(sticker && sticker.startsWith('[') && sticker.endsWith(']'));

export const MessageAttachment: React.FC<MessageAttachmentProps> = ({ message }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Sticker rendering (unchanged)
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

  // Resolve URL via Appwrite storage.getFileView('chat-media', fileId) for new media,
  // or fall back to legacy imageUrl / attachmentUrl for older messages.
  const mediaUrl = message.fileId
    ? getChatMediaUrl(message.fileId)
    : message.imageUrl || message.attachmentUrl || '';

  if (!mediaUrl) return null;

  const resolvedType =
    message.type ||
    (message.attachmentType && message.attachmentType !== 'sticker'
      ? message.attachmentType
      : 'image');

  const displayName = message.fileName || message.attachmentName || 'Attachment';

  // Video rendering
  if (resolvedType === 'video') {
    return (
      <div
        className="mb-2 rounded-[16px] overflow-hidden border border-white/20 bg-black/45 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <video
          controls
          preload="metadata"
          src={mediaUrl}
          className="w-full max-h-72 rounded-[16px] bg-black object-contain"
        />
      </div>
    );
  }

  // File card rendering (Apple Liquid Glass style)
  if (resolvedType === 'file') {
    const sizeLabel =
      typeof message.fileSize === 'number' && message.fileSize >= 0
        ? formatFileSize(message.fileSize)
        : 'File';

    return (
      <div
        className="mb-2 px-3 py-2.5 rounded-[16px] bg-white/10 backdrop-blur-xl border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_20px_rgba(0,0,0,0.22)] flex items-center gap-3 min-w-[210px] max-w-full"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-10 rounded-[12px] bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5 text-[#64D2FF]" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-white truncate" title={displayName}>
            {displayName}
          </p>
          <p className="text-[11px] text-white/65 tabular-nums">{sizeLabel}</p>
        </div>
        <a
          href={mediaUrl}
          download={displayName}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Download ${displayName}`}
          title={`Download ${displayName}`}
          className="w-8 h-8 rounded-full bg-white/14 hover:bg-white/24 border border-white/20 flex items-center justify-center text-white transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  // Image rendering with glass border, rounded corners, and fullscreen lightbox
  return (
    <>
      <div className="mb-2 rounded-[16px] overflow-hidden border border-white/20 bg-black/30 relative group shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <img
          src={mediaUrl}
          alt={displayName}
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          className="w-full h-auto max-h-72 object-cover rounded-[16px] cursor-pointer hover:opacity-95 transition-opacity"
          loading="lazy"
        />
        <a
          href={mediaUrl}
          download={displayName}
          target="_blank"
          rel="noopener noreferrer"
          title="Download image"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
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
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[12px] flex items-center justify-center p-4"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setLightboxOpen(false)}
              className="absolute top-5 right-5 w-10 h-10 rounded-full glass-pill flex items-center justify-center text-[#F5F5F7] hover:bg-white/15 transition-colors cursor-pointer"
              aria-label="Close image preview"
            >
              <X className="w-5 h-5" />
            </motion.button>
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 12, filter: 'blur(10px)' }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.94, y: 6, filter: 'blur(8px)' }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className="p-2 glass-modal max-w-full max-h-[88vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={mediaUrl}
                alt={displayName}
                className="max-w-full max-h-[82vh] rounded-[18px] object-contain"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
