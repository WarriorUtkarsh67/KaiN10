import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Download,
  FileText,
  X,
  Play,
  Pause,
  Phone,
  Video,
  Mic,
  Image as ImageIcon,
  Film,
} from 'lucide-react';
import { ChatMessage, formatAudioDuration } from '../types';
import { getChatMediaUrl, formatFileSize } from '../lib/appwrite';

interface MessageAttachmentProps {
  message: ChatMessage;
  isMine: boolean;
  onJumpToPost?: (postId: string) => void;
}

export const isBadgeSticker = (sticker?: string): boolean =>
  Boolean(sticker && sticker.startsWith('[') && sticker.endsWith(']'));

const VoiceNotePlayer: React.FC<{ url: string; durationHint?: number; isMine: boolean }> = ({
  url,
  durationHint,
  isMine,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHint || 0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
  }, [speed]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    const next = Number(e.target.value);
    if (audio && Number.isFinite(next)) {
      audio.currentTime = next;
      setCurrentTime(next);
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const total = duration > 0 ? duration : durationHint || 0;
  const pct = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0;

  return (
    <div
      className="mb-1 flex items-center gap-2.5 min-w-[215px] max-w-full py-1"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-90 ${
          isMine
            ? 'bg-white/25 hover:bg-white/35 text-white'
            : 'bg-[#0A84FF]/80 hover:bg-[#0A84FF] text-white'
        }`}
      >
        {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="relative h-5 flex items-center">
          <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-100 ${
                isMine ? 'bg-white' : 'bg-[#64D2FF]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={total || 1}
            step={0.1}
            value={Math.min(currentTime, total || 1)}
            onChange={handleSeek}
            aria-label="Seek voice note"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-white/75 tabular-nums">
          <span className="flex items-center gap-1">
            <Mic className="w-3 h-3 opacity-80" />
            {playing || currentTime > 0
              ? formatAudioDuration(currentTime)
              : formatAudioDuration(total)}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            className="px-1.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 font-semibold text-[10px] cursor-pointer"
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
};

export const MessageAttachment: React.FC<MessageAttachmentProps> = ({
  message,
  isMine,
  onJumpToPost,
}) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Story Reply banner
  if (message.storyReplyId) {
    return (
      <div className="mb-1.5 px-2.5 py-1.5 rounded-[12px] bg-black/25 border-l-2 border-[#BF5AF2] text-[11px] text-white/80">
        <span className="font-semibold text-[#BF5AF2] block text-[10px]">
          Replied to moment
        </span>
        {message.storyReplyCaption && (
          <span className="line-clamp-1 opacity-80">{message.storyReplyCaption}</span>
        )}
      </div>
    );
  }

  // Call log card
  if (message.type === 'call') {
    const isVideo = message.callKind === 'video';
    return (
      <div className="flex items-center gap-3 py-0.5 min-w-[180px]">
        <div
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
            isMine ? 'bg-white/22' : 'bg-[#30D158]/22 border border-[#30D158]/40'
          }`}
        >
          {isVideo ? (
            <Video className="w-4 h-4 text-white" />
          ) : (
            <Phone className="w-4 h-4 text-white" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-white">
            {isVideo ? 'Video Call' : 'Voice Call'}
          </p>
          <p className="text-[11px] text-white/70 tabular-nums">
            {message.duration ? formatAudioDuration(message.duration) : 'Started'}
          </p>
        </div>
      </div>
    );
  }

  // Shared Instagram post card
  if (message.sharedPostId) {
    const postMediaUrl = message.sharedPostFileId ? getChatMediaUrl(message.sharedPostFileId) : '';
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onJumpToPost?.(message.sharedPostId!);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="mb-1.5 w-full min-w-[200px] max-w-[260px] text-left rounded-[14px] overflow-hidden bg-black/30 border border-white/18 hover:border-white/35 transition-colors cursor-pointer"
      >
        <div className="px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-white/90 border-b border-white/10">
          {message.sharedPostType === 'video' ? (
            <Film className="w-3.5 h-3.5 text-[#BF5AF2]" />
          ) : (
            <ImageIcon className="w-3.5 h-3.5 text-[#64D2FF]" />
          )}
          <span className="truncate">Post by {message.sharedPostAuthor || 'friend'}</span>
        </div>
        {postMediaUrl && message.sharedPostType === 'image' && (
          <img src={postMediaUrl} alt="Shared post" className="w-full h-36 object-cover" loading="lazy" />
        )}
        {postMediaUrl && message.sharedPostType === 'video' && (
          <video src={postMediaUrl} className="w-full h-36 object-cover bg-black" muted preload="metadata" />
        )}
        {message.sharedPostCaption && (
          <p className="px-2.5 py-2 text-[12px] text-white/85 line-clamp-2">
            {message.sharedPostCaption}
          </p>
        )}
      </button>
    );
  }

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

  // Resolve URL via Appwrite storage.getFileView('chat-media', fileId)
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

  // Voice Note / Audio rendering
  if (resolvedType === 'audio') {
    return <VoiceNotePlayer url={mediaUrl} durationHint={message.duration} isMine={isMine} />;
  }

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

  // File card rendering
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

  // Image rendering with lightbox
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
