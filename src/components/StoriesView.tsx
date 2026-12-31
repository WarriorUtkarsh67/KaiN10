import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Plus,
  X,
  Eye,
  Trash2,
  Send,
  Type,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
  Heart,
  Pause,
  Play,
  Music2,
  Volume2,
  VolumeX,
  Bell,
} from 'lucide-react';
import {
  StoryItem,
  UserProfile,
  STORY_GRADIENTS,
  formatRelativeTime,
  formatAudioDuration,
  isCreator,
} from '../types';
import {
  getChatMediaUrl,
  uploadChatMedia,
  detectMediaType,
  MAX_CHAT_MEDIA_BYTES,
  logMediaUploadError,
} from '../lib/appwrite';
import {
  publishStory,
  markStoryViewed,
  toggleStoryReaction,
  deleteStory,
} from '../firebase';
import { sound } from '../utils/sound';
import { useBackHandler } from '../utils/backHistory';
import { MusicPickerModal, SelectedMomentMusic } from './MusicPickerModal';

export interface StoryGroup {
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorAvatarUrl?: string;
  stories: StoryItem[];
  hasUnseen: boolean;
}

export function groupStoriesByAuthor(
  stories: StoryItem[],
  currentUsername: string
): StoryGroup[] {
  const userKey = currentUsername.trim().toLowerCase();
  const map = new Map<string, StoryGroup>();

  const sorted = [...stories].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const s of sorted) {
    const k = s.authorId.toLowerCase();
    const seen =
      s.authorName.toLowerCase() === userKey ||
      Boolean(s.viewers && s.viewers[userKey]);
    const existing = map.get(k);
    if (existing) {
      existing.stories.push(s);
      if (!seen) existing.hasUnseen = true;
    } else {
      map.set(k, {
        authorId: s.authorId,
        authorName: s.authorName,
        authorAvatarColor: s.authorAvatarColor || '#0A84FF',
        authorAvatarUrl: s.authorAvatarUrl,
        stories: [s],
        hasUnseen: !seen,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const aMine = a.authorName.toLowerCase() === userKey;
    const bMine = b.authorName.toLowerCase() === userKey;
    if (aMine !== bMine) return aMine ? -1 : 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    const aLast = new Date(a.stories[a.stories.length - 1].createdAt).getTime();
    const bLast = new Date(b.stories[b.stories.length - 1].createdAt).getTime();
    return bLast - aLast;
  });
}

// Helper: extract like users for a Moment (stored under reactions['❤️'])
function getMomentLikes(story: StoryItem): string[] {
  const raw = story.reactions?.['❤️'];
  return Array.isArray(raw) ? Array.from(new Set(raw.map((u) => String(u).toLowerCase()))) : [];
}

// -------------------- CREATE MOMENT MODAL --------------------
interface CreateStoryModalProps {
  open: boolean;
  currentUser: UserProfile;
  onClose: () => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  open,
  currentUser,
  onClose,
}) => {
  const [mode, setMode] = useState<'text' | 'media'>('text');
  const [caption, setCaption] = useState('');
  const [bg, setBg] = useState<string>(STORY_GRADIENTS[0].value);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState<SelectedMomentMusic | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const selectedMusicUrlRef = useRef<string | null>(null);

  useBackHandler(open, () => {
    if (!uploading) onClose();
  }, 'new-moment');

  useEffect(() => {
    selectedMusicUrlRef.current = selectedMusic?.localPreviewUrl || null;
  }, [selectedMusic?.localPreviewUrl]);

  useEffect(() => {
    return () => {
      if (selectedMusicUrlRef.current) {
        URL.revokeObjectURL(selectedMusicUrlRef.current);
      }
      audioPreviewRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopMusicPreview = () => {
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.currentTime = 0;
    }
    setPreviewPlaying(false);
  };

  const clearSelectedMusic = () => {
    stopMusicPreview();
    if (selectedMusic?.localPreviewUrl) {
      URL.revokeObjectURL(selectedMusic.localPreviewUrl);
    }
    setSelectedMusic(null);
  };

  const toggleAttachedPreview = () => {
    const audio = audioPreviewRef.current;
    const src = selectedMusic?.localPreviewUrl || selectedMusic?.music.previewUrl;
    if (!audio || !src) return;
    if (previewPlaying) {
      audio.pause();
      setPreviewPlaying(false);
      return;
    }
    audio.src = src;
    audio.volume = 0.85;
    audio.currentTime = Math.max(0, selectedMusic?.music.startTime || 0);
    audio
      .play()
      .then(() => setPreviewPlaying(true))
      .catch(() => setPreviewPlaying(false));
  };

  useEffect(() => {
    if (!open) {
      setError(null);
      setProgress(0);
      setMusicPickerOpen(false);
      stopMusicPreview();
    }
  }, [open]);

  const clearMedia = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (picked.size > MAX_CHAT_MEDIA_BYTES) {
      setError('Max file size is 20 MB.');
      e.target.value = '';
      return;
    }
    const t = detectMediaType(picked);
    if (t !== 'image' && t !== 'video') {
      setError('Please pick a photo or video.');
      e.target.value = '';
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setMode('media');
    setError(null);
    e.target.value = '';
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (mode === 'text' && !caption.trim()) {
      setError('Write something for your moment.');
      return;
    }
    if (mode === 'media' && !file) {
      setError('Choose a photo or video first.');
      return;
    }

    setUploading(true);
    setError(null);
    setProgress(0);
    stopMusicPreview();
    try {
      let attachedMusic = selectedMusic?.music;
      if (selectedMusic?.music.source === 'upload' && selectedMusic.localFile) {
        const uploadedAudio = await uploadChatMedia(selectedMusic.localFile, (pct) =>
          setProgress(Math.round(mode === 'media' ? pct * 0.35 : pct * 0.9))
        );
        attachedMusic = {
          ...selectedMusic.music,
          audioFileId: uploadedAudio.$id,
        };
      }

      if (mode === 'media' && file) {
        const mediaType = detectMediaType(file) === 'video' ? 'video' : 'image';
        const basePct = selectedMusic?.localFile ? 35 : 0;
        const spanPct = selectedMusic?.localFile ? 65 : 100;
        const uploaded = await uploadChatMedia(file, (pct) =>
          setProgress(Math.round(basePct + (pct * spanPct) / 100))
        );
        await publishStory(currentUser, {
          type: mediaType,
          fileId: uploaded.$id,
          mimeType: file.type,
          caption: caption.trim() || undefined,
          music: attachedMusic,
        });
      } else {
        await publishStory(currentUser, {
          type: 'text',
          caption: caption.trim(),
          textBg: bg,
          music: attachedMusic,
        });
      }
      sound.playSend();
      setCaption('');
      clearMedia();
      clearSelectedMusic();
      onClose();
    } catch (err) {
      setError(logMediaUploadError('moment', err));
    } finally {
      setUploading(false);
    }
  };

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => !uploading && onClose()}
          className="fixed inset-0 z-[9990] bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-hidden"
        >
          <motion.form
            onSubmit={handlePost}
            initial={{ opacity: 0, scale: 0.9, y: 20, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.94, y: 12, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFilePick}
              className="hidden"
            />
            <audio
              ref={audioPreviewRef}
              onEnded={() => setPreviewPlaying(false)}
              className="hidden"
            />

            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#64D2FF]" />
                <h3 className="text-[15px] font-semibold text-white">New Moment</h3>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={onClose}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Segmented mode switch with animated pill */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black/25 border border-white/14">
                <button
                  type="button"
                  onClick={() => {
                    setMode('text');
                    setError(null);
                  }}
                  className={`relative py-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'text' ? 'text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {mode === 'text' && (
                    <motion.span
                      layoutId="momentCreateTabPill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full glass-btn-primary"
                    />
                  )}
                  <Type className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">Text Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('media');
                    setError(null);
                  }}
                  className={`relative py-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'media' ? 'text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {mode === 'media' && (
                    <motion.span
                      layoutId="momentCreateTabPill"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 rounded-full glass-btn-primary"
                    />
                  )}
                  <ImageIcon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">Photo / Video</span>
                </button>
              </div>

              <AnimatePresence mode="wait">
                {mode === 'text' ? (
                  <motion.div
                    key="mode-text"
                    initial={{ opacity: 0, x: -12, scale: 0.98 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 12, scale: 0.98 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="space-y-3"
                  >
                    <motion.div
                      animate={{ background: bg }}
                      transition={{ duration: 0.35 }}
                      className="h-56 rounded-[20px] p-5 flex items-center justify-center border border-white/20 shadow-lg"
                    >
                      <textarea
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        maxLength={280}
                        rows={4}
                        placeholder="Share what's on your mind..."
                        className="w-full bg-transparent text-center text-xl font-bold text-white placeholder:text-white/60 focus:outline-hidden resize-none"
                      />
                    </motion.div>
                    <div className="flex items-center justify-center gap-2">
                      {STORY_GRADIENTS.map((g) => (
                        <motion.button
                          key={g.id}
                          type="button"
                          whileHover={{ scale: 1.15 }}
                          whileTap={{ scale: 0.92 }}
                          onClick={() => setBg(g.value)}
                          title={g.label}
                          className={`w-7 h-7 rounded-full cursor-pointer ${
                            bg === g.value ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ background: g.value }}
                        />
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="mode-media"
                    initial={{ opacity: 0, x: 12, scale: 0.98 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -12, scale: 0.98 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="space-y-3"
                  >
                    {previewUrl && file ? (
                      <div className="relative rounded-[18px] overflow-hidden bg-black border border-white/20 flex items-center justify-center min-h-[200px] max-h-[52dvh]">
                        {detectMediaType(file) === 'video' ? (
                          <video src={previewUrl} controls className="w-full max-h-[50dvh] object-contain" />
                        ) : (
                          <>
                            <img
                              src={previewUrl}
                              alt=""
                              aria-hidden="true"
                              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-50 pointer-events-none"
                            />
                            <img
                              src={previewUrl}
                              alt="Moment preview"
                              className="relative z-10 w-full max-h-[50dvh] object-contain"
                            />
                          </>
                        )}
                        <div className="absolute bottom-2 right-2 z-20 flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={clearMedia}
                            className="px-3 py-1 rounded-full bg-black/65 hover:bg-[#FF453A]/75 text-white text-xs font-medium border border-white/20 cursor-pointer disabled:opacity-40"
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={() => fileRef.current?.click()}
                            className="px-3 py-1 rounded-full bg-black/65 hover:bg-black/85 text-white text-xs font-medium border border-white/20 cursor-pointer disabled:opacity-40"
                          >
                            Change
                          </button>
                        </div>
                      </div>
                    ) : (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => fileRef.current?.click()}
                        className="w-full h-44 rounded-[18px] border border-dashed border-white/25 bg-white/5 hover:bg-white/10 flex flex-col items-center justify-center gap-2 text-xs text-white/70 cursor-pointer transition-colors"
                      >
                        <ImageIcon className="w-8 h-8 text-[#64D2FF]" />
                        <span>Tap to choose a photo or video (max 20 MB)</span>
                      </motion.button>
                    )}

                    <input
                      type="text"
                      value={caption}
                      maxLength={250}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Add a caption..."
                      className="w-full px-4 py-2.5 rounded-full glass-field text-xs placeholder:text-white/45"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Attach / Preview Song */}
              {selectedMusic ? (
                <div className="p-2.5 rounded-[16px] bg-white/[0.08] border border-white/15 flex items-center gap-2.5">
                  <div
                    className={`w-10 h-10 rounded-full overflow-hidden shrink-0 bg-gradient-to-tr from-[#FF375F] via-[#BF5AF2] to-[#0A84FF] flex items-center justify-center border border-white/25 music-disc-spin ${
                      previewPlaying ? '' : 'music-disc-paused'
                    }`}
                  >
                    {selectedMusic.music.artworkUrl ? (
                      <img
                        src={selectedMusic.music.artworkUrl}
                        alt={selectedMusic.music.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music2 className="w-4 h-4 text-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">
                      {selectedMusic.music.title}
                    </p>
                    <p className="text-[11px] text-white/60 truncate">
                      {selectedMusic.music.artist}
                      {typeof selectedMusic.music.startTime === 'number' && selectedMusic.music.startTime > 0
                        ? ` · from ${formatAudioDuration(selectedMusic.music.startTime)}`
                        : ' · 15s clip'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={toggleAttachedPreview}
                    aria-label={previewPlaying ? 'Pause song preview' : 'Play song preview'}
                    className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 text-white flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    {previewPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      stopMusicPreview();
                      setMusicPickerOpen(true);
                    }}
                    className="px-2.5 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={clearSelectedMusic}
                    aria-label="Remove song"
                    className="w-7 h-7 rounded-full hover:bg-[#FF453A]/30 text-white/65 hover:text-white flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    stopMusicPreview();
                    setMusicPickerOpen(true);
                  }}
                  className="w-full px-3 py-2.5 rounded-[16px] bg-white/[0.06] hover:bg-white/[0.11] border border-white/14 flex items-center gap-3 text-left cursor-pointer transition-colors disabled:opacity-40"
                >
                  <span className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#FF375F] via-[#BF5AF2] to-[#0A84FF] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(191,90,242,0.35)]">
                    <Music2 className="w-4 h-4 text-white" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-white">Add Music</span>
                    <span className="block text-[11px] text-white/55 truncate">
                      Search all songs or upload audio
                    </span>
                  </span>
                  <Plus className="w-4 h-4 text-white/60 shrink-0" />
                </button>
              )}

              {uploading && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-white/65">
                    <span>Uploading moment...</span>
                    <span>{Math.max(5, progress)}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                    <motion.div
                      animate={{ width: `${Math.max(5, progress)}%` }}
                      transition={{ duration: 0.15 }}
                      className="h-full bg-gradient-to-r from-[#64D2FF] via-[#0A84FF] to-[#BF5AF2]"
                    />
                  </div>
                </div>
              )}

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="p-2.5 rounded-[12px] bg-[#FF453A]/18 border border-[#FF453A]/40 text-xs text-[#FFD2CF]"
                  >
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="px-5 py-3.5 border-t border-white/12 flex items-center justify-between">
              <span className="text-[11px] text-white/55">Fades after 24 hours</span>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.95 }}
                disabled={uploading}
                className="px-5 py-2 text-xs font-semibold glass-btn-primary cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Post Moment</span>
              </motion.button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const rendered = (
    <>
      {modalContent}
      <MusicPickerModal
        open={open && musicPickerOpen}
        initialSelection={selectedMusic}
        onClose={() => setMusicPickerOpen(false)}
        onSelect={(selection) => {
          stopMusicPreview();
          if (
            selectedMusic?.localPreviewUrl &&
            selectedMusic.localPreviewUrl !== selection.localPreviewUrl
          ) {
            URL.revokeObjectURL(selectedMusic.localPreviewUrl);
          }
          setSelectedMusic(selection);
        }}
      />
    </>
  );

  return typeof document !== 'undefined' ? createPortal(rendered, document.body) : rendered;
};

// -------------------- MOMENT VIEWER MODAL --------------------
interface StoryViewerModalProps {
  group: StoryGroup | null;
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onClose: () => void;
  onReplyToStory?: (story: StoryItem, text: string) => Promise<void>;
}

const MOMENT_EMOJIS = ['😂', '😮', '🔥', '👏', '😢'];

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  group,
  currentUser,
  registeredUsers,
  onClose,
  onReplyToStory,
}) => {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [replyText, setReplyText] = useState('');
  const [showViewers, setShowViewers] = useState(false);
  const [viewerFilter, setViewerFilter] = useState<'all' | 'likes'>('all');
  const [progress, setProgress] = useState(0);
  const [sendingReply, setSendingReply] = useState(false);
  const [fillMode, setFillMode] = useState(false);
  const [mediaLoadError, setMediaLoadError] = useState(false);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [isReplyFocused, setIsReplyFocused] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [burstHeart, setBurstHeart] = useState(0);
  const [floatingEmoji, setFloatingEmoji] = useState<{ id: number; emoji: string } | null>(null);
  const [optimisticLikeMap, setOptimisticLikeMap] = useState<Record<string, boolean>>({});
  const [musicMuted, setMusicMuted] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicBlocked, setMusicBlocked] = useState(false);
  const lastTapRef = useRef<number>(0);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const loadedMusicKeyRef = useRef<string>('');

  // Clamp index safely if moments are deleted/updated in real time
  const safeIndex = group
    ? Math.min(index, Math.max(0, group.stories.length - 1))
    : 0;
  const story = group?.stories[safeIndex] || null;
  const musicUrl = story?.music
    ? story.music.source === 'upload' && story.music.audioFileId
      ? getChatMediaUrl(story.music.audioFileId)
      : story.music.previewUrl || ''
    : '';

  useEffect(() => {
    if (!group) return;
    if (index > group.stories.length - 1) {
      setIndex(Math.max(0, group.stories.length - 1));
    }
  }, [group?.stories.length, index]);

  // Reset per-author state when opening a different person's Moments
  useEffect(() => {
    setIndex(0);
    setDirection(1);
    setProgress(0);
    setShowViewers(false);
    setViewerFilter('all');
    setReplyText('');
    setMediaLoadError(false);
    setMediaLoaded(false);
    setIsPaused(false);
    setIsHolding(false);
    setIsReplyFocused(false);
    setFillMode(false);
    setOptimisticLikeMap({});
  }, [group?.authorId]);

  // Reset media state on moment change
  useEffect(() => {
    setMediaLoadError(false);
    setMediaLoaded(story?.type === 'text' || story?.type === 'video');
    setProgress(0);
  }, [story?.id, story?.type]);

  // Clear optimistic like once real Firestore update arrives
  useEffect(() => {
    if (!story) return;
    setOptimisticLikeMap((prev) => {
      if (!(story.id in prev)) return prev;
      const copy = { ...prev };
      delete copy[story.id];
      return copy;
    });
  }, [story?.reactions]);

  // Mark moment as viewed
  useEffect(() => {
    if (!story) return;
    if (story.authorName.toLowerCase() !== currentUser.username.toLowerCase()) {
      markStoryViewed(story.id, currentUser.username);
    }
  }, [story?.id, story?.authorName, currentUser.username]);

  const goPrev = () => {
    if (!group) return;
    if (safeIndex > 0) {
      setDirection(-1);
      setIndex(safeIndex - 1);
    } else {
      setProgress(0);
    }
  };

  const goNext = () => {
    if (!group) return;
    if (safeIndex < group.stories.length - 1) {
      setDirection(1);
      setIndex(safeIndex + 1);
    } else {
      onClose();
    }
  };

  // Auto-advance progress timer (pauses cleanly when holding, typing, paused, viewing list, video, or loading/error)
  const shouldPause =
    isPaused ||
    isHolding ||
    isReplyFocused ||
    showViewers ||
    deleting ||
    mediaLoadError ||
    !mediaLoaded ||
    story?.type === 'video';

  useEffect(() => {
    if (!story || !group || shouldPause) return;
    const duration = story.music
      ? Math.min(Math.max(story.music.duration || 15, 6), 30) * 1000
      : 6000;
    const step = 50;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (step / duration) * 100;
        if (next >= 100) {
          window.clearInterval(timer);
          if (safeIndex < group.stories.length - 1) {
            setDirection(1);
            setIndex((i) => Math.min(i + 1, group.stories.length - 1));
          } else {
            onClose();
          }
          return 100;
        }
        return next;
      });
    }, step);
    return () => window.clearInterval(timer);
  }, [story?.id, story?.music?.duration, safeIndex, group?.stories.length, shouldPause]);

  // Sync Moment soundtrack playback with current slide, pause state, and mute preference
  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio) return;
    const musicKey = group && story && musicUrl ? `${story.id}:${musicUrl}` : '';
    if (!musicKey || !story?.music) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      loadedMusicKeyRef.current = '';
      setMusicPlaying(false);
      setMusicBlocked(false);
      return;
    }

    const isNewTrack = loadedMusicKeyRef.current !== musicKey;
    if (isNewTrack) {
      loadedMusicKeyRef.current = musicKey;
      audio.src = musicUrl;
      audio.loop = true;
      audio.volume = 0.85;
      const startAt = Math.max(0, story.music.startTime || 0);
      const seekStart = () => {
        try {
          if (startAt > 0 && (!Number.isFinite(audio.duration) || startAt < audio.duration)) {
            audio.currentTime = startAt;
          }
        } catch {
          // Ignore seek errors before metadata is ready
        }
      };
      audio.addEventListener('loadedmetadata', seekStart, { once: true });
      seekStart();
      setMusicBlocked(false);
    }

    audio.muted = musicMuted;
    if (musicMuted || shouldPause) {
      audio.pause();
      setMusicPlaying(false);
    } else {
      audio
        .play()
        .then(() => {
          setMusicPlaying(true);
          setMusicBlocked(false);
        })
        .catch(() => {
          setMusicPlaying(false);
          setMusicBlocked(true);
        });
    }
  }, [Boolean(group), story?.id, musicUrl, story?.music?.startTime, musicMuted, shouldPause]);

  useEffect(() => {
    return () => {
      musicAudioRef.current?.pause();
    };
  }, []);

  const handleToggleMusic = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const audio = musicAudioRef.current;
    if (!musicUrl || !audio) return;
    if (musicBlocked || (!musicPlaying && !shouldPause)) {
      setMusicMuted(false);
      audio.muted = false;
      audio
        .play()
        .then(() => {
          setMusicPlaying(true);
          setMusicBlocked(false);
        })
        .catch(() => setMusicBlocked(true));
      return;
    }
    setMusicMuted((m) => !m);
  };

  // Keyboard navigation
  useEffect(() => {
    if (!group || !story) return;
    const onKey = (e: KeyboardEvent) => {
      if (isReplyFocused) {
        if (e.key === 'Escape') {
          (document.activeElement as HTMLElement | null)?.blur();
        }
        return;
      }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [group?.authorId, safeIndex, group?.stories.length, isReplyFocused]);

  const userKey = currentUser.username.trim().toLowerCase();
  const isOwn = story
    ? story.authorId.toLowerCase() === currentUser.id.toLowerCase() ||
      story.authorName.toLowerCase() === userKey
    : false;
  const canDelete = story ? isOwn || isCreator(currentUser.username) : false;

  // Register viewer before activity sheet so Back closes the sheet first, then the viewer
  useBackHandler(Boolean(group && story), onClose, 'moment');
  useBackHandler(Boolean(group && story && isOwn && showViewers), () => setShowViewers(false), 'activity');
  const mediaUrl = story?.fileId ? getChatMediaUrl(story.fileId) : '';
  const viewerEntries = story
    ? Object.entries(story.viewers || {}).filter(
        ([k]) => k.toLowerCase() !== story.authorName.toLowerCase()
      )
    : [];

  const serverLikes = story ? getMomentLikes(story) : [];
  const serverLikedByMe = serverLikes.includes(userKey);
  const likedByMe =
    story && story.id in optimisticLikeMap
      ? optimisticLikeMap[story.id]
      : serverLikedByMe;
  const displayLikeCount = Math.max(
    0,
    serverLikes.length + (likedByMe === serverLikedByMe ? 0 : likedByMe ? 1 : -1)
  );

  // All non-empty reaction pills (excluding heart which has its own dedicated Like button)
  const otherReactionEntries = story
    ? Object.entries(story.reactions || {}).filter(
        ([emoji, users]) => emoji !== '❤️' && Array.isArray(users) && users.length > 0
      )
    : [];

  // Build unified, sorted activity rows (liked viewers first, then newest view time)
  const activityRows = useMemo(() => {
    if (!story) return [];
    const map = new Map<
      string,
      {
        key: string;
        username: string;
        viewedAt?: string;
        didLike: boolean;
        emojis: string[];
        profile?: UserProfile;
      }
    >();

    const getProfile = (name: string) =>
      registeredUsers.find((u) => u.username.toLowerCase() === name.toLowerCase());

    for (const [rawName, ts] of viewerEntries) {
      const k = rawName.toLowerCase();
      const profile = getProfile(rawName);
      map.set(k, {
        key: k,
        username: profile?.username || rawName,
        viewedAt: String(ts),
        didLike: serverLikes.includes(k),
        emojis: [],
        profile,
      });
    }

    for (const liker of serverLikes) {
      const k = liker.toLowerCase();
      if (!map.has(k)) {
        const profile = getProfile(liker);
        map.set(k, {
          key: k,
          username: profile?.username || liker,
          didLike: true,
          emojis: [],
          profile,
        });
      } else {
        map.get(k)!.didLike = true;
      }
    }

    for (const [emoji, users] of otherReactionEntries) {
      if (!Array.isArray(users)) continue;
      for (const reactor of users) {
        const k = String(reactor).toLowerCase();
        const existing = map.get(k);
        if (existing) {
          if (!existing.emojis.includes(emoji)) existing.emojis.push(emoji);
        } else {
          const profile = getProfile(String(reactor));
          map.set(k, {
            key: k,
            username: profile?.username || String(reactor),
            didLike: false,
            emojis: [emoji],
            profile,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.didLike !== b.didLike) return a.didLike ? -1 : 1;
      const ta = a.viewedAt ? new Date(a.viewedAt).getTime() : 0;
      const tb = b.viewedAt ? new Date(b.viewedAt).getTime() : 0;
      return tb - ta;
    });
  }, [story, viewerEntries, serverLikes, otherReactionEntries, registeredUsers]);

  const likedRowsCount = useMemo(
    () => activityRows.filter((r) => r.didLike).length,
    [activityRows]
  );

  const visibleActivityRows = viewerFilter === 'likes'
    ? activityRows.filter((r) => r.didLike)
    : activityRows;

  const handleToggleLike = async (forceBurst = false) => {
    if (!story) return;
    const nextLiked = !likedByMe;
    setOptimisticLikeMap((prev) => ({ ...prev, [story.id]: nextLiked }));
    if (nextLiked || forceBurst) {
      setBurstHeart((n) => n + 1);
      sound.playSend();
    }
    try {
      await toggleStoryReaction(story.id, '❤️', currentUser.username);
    } catch {
      setOptimisticLikeMap((prev) => {
        const copy = { ...prev };
        delete copy[story.id];
        return copy;
      });
    }
  };

  const handleEmojiReact = async (emoji: string) => {
    if (!story) return;
    setFloatingEmoji({ id: Date.now(), emoji });
    sound.playSend();
    try {
      await toggleStoryReaction(story.id, emoji, currentUser.username);
    } catch {
      // Non-fatal
    }
  };

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!story || story.type === 'video') return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      // Double-tap to like!
      if (!likedByMe) {
        handleToggleLike(true);
      } else {
        setBurstHeart((n) => n + 1);
        sound.playSend();
      }
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;

    // Single tap navigation (left third = prev, right third = next)
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.28) goPrev();
    else if (relX > 0.72) goNext();
  };

  const handleDeleteCurrent = async () => {
    if (!story || !group || deleting) return;
    setDeleting(true);
    try {
      const remaining = group.stories.length - 1;
      await deleteStory(story.id);
      if (remaining <= 0) {
        onClose();
      } else {
        setIndex((i) => Math.max(0, Math.min(i, remaining - 1)));
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!story || !replyText.trim() || !onReplyToStory) return;
    setSendingReply(true);
    try {
      await onReplyToStory(story, replyText.trim());
      setReplyText('');
      onClose();
    } finally {
      setSendingReply(false);
    }
  };

  const viewerContent = (
    <AnimatePresence>
      {group && story && (
        <motion.div
          key="moment-viewer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[9990] bg-[#06060A]/94 backdrop-blur-2xl flex items-center justify-center px-2 py-2 sm:p-4 overflow-hidden"
        >
          <motion.div
            key="moment-viewer-card"
            initial={{ opacity: 0, scale: 0.9, y: 20, filter: 'blur(10px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.94, y: 14, filter: 'blur(8px)' }}
            transition={{ type: 'spring', stiffness: 360, damping: 29, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[430px] h-full min-h-0 max-h-full sm:max-h-[760px] rounded-[24px] sm:rounded-[28px] overflow-hidden border border-white/22 bg-black flex flex-col shadow-[0_28px_90px_rgba(0,0,0,0.82)]"
          >
            <audio ref={musicAudioRef} preload="auto" className="hidden" />
            {/* Top Bar: Segmented Progress + Header (normal flex flow so nothing overlaps or clips) */}
            <div className="shrink-0 bg-black/85 backdrop-blur-xl border-b border-white/10 px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 space-y-2.5 z-30">
              {/* Segmented Progress Bars */}
              <div className="flex gap-1.5 pointer-events-none">
                {group.stories.map((s, i) => (
                  <div key={s.id} className="flex-1 h-[3px] rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                      style={{
                        width: i < safeIndex ? '100%' : i === safeIndex ? `${progress}%` : '0%',
                        transition: i === safeIndex ? 'width 50ms linear' : 'none',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden glass-avatar-ring shrink-0"
                    style={{ backgroundColor: group.authorAvatarColor }}
                  >
                    {group.authorAvatarUrl ? (
                      <img src={group.authorAvatarUrl} alt={group.authorName} className="w-full h-full object-cover" />
                    ) : (
                      group.authorName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{group.authorName}</p>
                    <p className="text-[11px] text-white/75 truncate">
                      {formatRelativeTime(story.createdAt)}
                      {isPaused ? ' · Paused' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {musicUrl && (
                    <button
                      type="button"
                      onClick={handleToggleMusic}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center cursor-pointer"
                      aria-label={musicMuted || musicBlocked ? 'Unmute song' : 'Mute song'}
                    >
                      {musicMuted || musicBlocked ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {story.type !== 'video' && (
                    <button
                      type="button"
                      onClick={() => setIsPaused((p) => !p)}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center cursor-pointer"
                      aria-label={isPaused ? 'Resume moment' : 'Pause moment'}
                    >
                      {isPaused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  {story.type === 'image' && (
                    <button
                      type="button"
                      onClick={() => setFillMode((v) => !v)}
                      className="px-2.5 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white border border-white/15 cursor-pointer whitespace-nowrap"
                      title={fillMode ? 'Show complete photo' : 'Fill frame'}
                    >
                      {fillMode ? 'Fit' : 'Fill'}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDeleteCurrent}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-[#FF453A]/75 text-white border border-white/15 flex items-center justify-center cursor-pointer disabled:opacity-40"
                      aria-label="Delete moment"
                    >
                      {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center cursor-pointer"
                    aria-label="Close moment viewer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Content Stage with directional slide/scale animations */}
            <div
              className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-black select-none"
              onClick={handleSurfaceClick}
              onPointerDown={() => setIsHolding(true)}
              onPointerUp={() => setIsHolding(false)}
              onPointerLeave={() => setIsHolding(false)}
              onPointerCancel={() => setIsHolding(false)}
            >
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={story.id}
                  custom={direction}
                  initial={{ opacity: 0, x: direction * 46, scale: 0.96, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: direction * -46, scale: 0.96, filter: 'blur(6px)' }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.85 }}
                  className="relative w-full h-full flex items-center justify-center"
                >
                  {story.type === 'text' ? (
                    <div
                      className="w-full h-full flex items-center justify-center p-8 text-center"
                      style={{ background: story.textBg || STORY_GRADIENTS[0].value }}
                    >
                      <p className="text-2xl sm:text-3xl font-bold text-white leading-snug break-words drop-shadow">
                        {story.caption}
                      </p>
                    </div>
                  ) : mediaLoadError || !mediaUrl ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center gap-2 text-white/75">
                      <ImageIcon className="w-10 h-10 opacity-45" />
                      <p className="text-sm font-semibold text-white">Couldn&apos;t load this moment</p>
                      <p className="text-xs text-white/55 max-w-[260px] leading-relaxed">
                        Check that Read permission is enabled for &ldquo;Any&rdquo; on the chat-media bucket.
                      </p>
                    </div>
                  ) : story.type === 'video' ? (
                    <video
                      src={mediaUrl}
                      autoPlay
                      controls
                      playsInline
                      onLoadedData={() => setMediaLoaded(true)}
                      onEnded={goNext}
                      onError={() => setMediaLoadError(true)}
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <>
                      {!mediaLoaded && (
                        <div className="absolute inset-0 flex items-center justify-center bg-white/5 animate-pulse z-20">
                          <Loader2 className="w-7 h-7 text-[#64D2FF] animate-spin" />
                        </div>
                      )}
                      {!fillMode && (
                        <img
                          src={mediaUrl}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-45 pointer-events-none"
                        />
                      )}
                      <img
                        src={mediaUrl}
                        alt={story.caption || 'Moment'}
                        onLoad={() => setMediaLoaded(true)}
                        onError={() => setMediaLoadError(true)}
                        className={`relative z-10 w-full h-full transition-opacity duration-300 ${
                          mediaLoaded ? 'opacity-100' : 'opacity-0'
                        } ${fillMode ? 'object-cover' : 'object-contain'}`}
                      />
                    </>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Soft top & bottom gradient scrims for crisp readability */}
              <div className="pointer-events-none absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-black/65 to-transparent z-20" />
              <div className="pointer-events-none absolute bottom-0 inset-x-0 h-24 bg-gradient-to-t from-black/65 to-transparent z-20" />

              {/* Side chevron arrows on desktop hover */}
              {safeIndex > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  aria-label="Previous moment"
                  className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/35 hover:bg-black/65 text-white border border-white/15 items-center justify-center backdrop-blur-md transition-all cursor-pointer opacity-70 hover:opacity-100"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {safeIndex < group.stories.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  aria-label="Next moment"
                  className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/35 hover:bg-black/65 text-white border border-white/15 items-center justify-center backdrop-blur-md transition-all cursor-pointer opacity-70 hover:opacity-100"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}

              {/* Double-tap Heart Burst Animation */}
              <AnimatePresence>
                {burstHeart > 0 && (
                  <motion.div
                    key={burstHeart}
                    initial={{ opacity: 0, scale: 0.35, y: 8 }}
                    animate={{ opacity: [0, 1, 1, 0], scale: [0.35, 1.25, 1.05, 1.35], y: [8, -6, -12, -36] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
                  >
                    <Heart className="w-28 h-28 text-[#FF375F] fill-[#FF375F] drop-shadow-[0_10px_30px_rgba(255,55,95,0.65)]" />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Floating Emoji Reaction Burst */}
              <AnimatePresence>
                {floatingEmoji && (
                  <motion.div
                    key={floatingEmoji.id}
                    initial={{ opacity: 0, scale: 0.4, y: 60 }}
                    animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.4, 1.15, 0.9], y: [60, -10, -50, -110] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.95, ease: 'easeOut' }}
                    onAnimationComplete={() => setFloatingEmoji(null)}
                    className="pointer-events-none absolute bottom-16 inset-x-0 z-30 flex items-center justify-center text-6xl drop-shadow-2xl"
                  >
                    {floatingEmoji.emoji}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Floating Music Pill & live non-heart reaction pills */}
              {(story.music && musicUrl) || otherReactionEntries.length > 0 ? (
                <div className="absolute top-3 left-3.5 right-3.5 z-30 flex flex-col items-start gap-2 pointer-events-none">
                  {story.music && musicUrl && (
                    <button
                      type="button"
                      onClick={handleToggleMusic}
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerUp={(e) => e.stopPropagation()}
                      aria-label={musicMuted || musicBlocked ? 'Play moment song' : 'Mute moment song'}
                      className="pointer-events-auto max-w-[260px] flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-black/55 hover:bg-black/70 backdrop-blur-xl border border-white/18 shadow-[0_8px_24px_rgba(0,0,0,0.45)] cursor-pointer transition-colors"
                    >
                      <span
                        className={`w-7 h-7 rounded-full overflow-hidden shrink-0 bg-gradient-to-tr from-[#FF375F] via-[#BF5AF2] to-[#0A84FF] border border-white/30 flex items-center justify-center music-disc-spin ${
                          musicPlaying && !musicMuted && !shouldPause ? '' : 'music-disc-paused'
                        }`}
                      >
                        {story.music.artworkUrl ? (
                          <img
                            src={story.music.artworkUrl}
                            alt={story.music.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Music2 className="w-3.5 h-3.5 text-white" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 text-left leading-tight">
                        <span className="block text-[11.5px] font-semibold text-white truncate">
                          {story.music.title}
                        </span>
                        <span className="block text-[10px] text-white/65 truncate">
                          {musicBlocked ? 'Tap to play' : story.music.artist}
                        </span>
                      </span>
                      {musicPlaying && !musicMuted && !shouldPause ? (
                        <span className="flex items-end gap-[2px] h-3 shrink-0">
                          <span className="w-[2.5px] h-3 bg-[#64D2FF] rounded-full eq-bar-1" />
                          <span className="w-[2.5px] h-3 bg-[#64D2FF] rounded-full eq-bar-2" />
                          <span className="w-[2.5px] h-3 bg-[#64D2FF] rounded-full eq-bar-3" />
                        </span>
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-white/70 shrink-0" />
                      )}
                    </button>
                  )}

                  {otherReactionEntries.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {otherReactionEntries.map(([emoji, users]) => (
                        <span
                          key={emoji}
                          className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] text-white font-semibold flex items-center gap-1"
                        >
                          <span>{emoji}</span>
                          <span>{(users as string[]).length}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* Caption */}
              {story.type !== 'text' && story.caption && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="pointer-events-none absolute bottom-3 left-3.5 right-3.5 z-30 px-3.5 py-2 rounded-[14px] bg-black/55 backdrop-blur-md border border-white/12 text-sm text-white text-center"
                >
                  {story.caption}
                </motion.div>
              )}
            </div>

            {/* Footer: Likes, Reactions, Reply, or Author Insights */}
            <div className="shrink-0 px-3 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-black/92 backdrop-blur-xl border-t border-white/12 space-y-2 z-30">
              {isOwn ? (
                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setShowViewers((v) => !v)}
                    aria-expanded={showViewers}
                    className={`flex-1 min-h-[44px] py-2 px-4 rounded-full border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                      showViewers
                        ? 'bg-white/22 border-white/30 text-white'
                        : 'bg-white/12 hover:bg-white/20 border-white/15 text-white'
                    }`}
                  >
                    <Eye className="w-4 h-4 text-[#64D2FF] shrink-0" />
                    <span className="tabular-nums">
                      {viewerEntries.length} view{viewerEntries.length === 1 ? '' : 's'}
                    </span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.88 }}
                    onClick={() => handleToggleLike()}
                    className={`min-h-[44px] px-4 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                      likedByMe
                        ? 'bg-[#FF375F]/22 border-[#FF375F]/50 text-[#FF6B8A]'
                        : 'bg-white/12 hover:bg-white/20 border-white/15 text-white'
                    }`}
                    aria-label={likedByMe ? 'Unlike moment' : 'Like moment'}
                  >
                    <Heart
                      className={`w-4 h-4 transition-transform shrink-0 ${
                        likedByMe ? 'fill-[#FF375F] text-[#FF375F]' : ''
                      }`}
                    />
                    <span className="tabular-nums">{displayLikeCount}</span>
                  </motion.button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between px-1">
                    {MOMENT_EMOJIS.map((emoji) => (
                      <motion.button
                        key={emoji}
                        type="button"
                        whileHover={{ scale: 1.28, y: -3 }}
                        whileTap={{ scale: 0.85 }}
                        onClick={() => handleEmojiReact(emoji)}
                        className="w-9 h-9 rounded-full hover:bg-white/14 text-lg flex items-center justify-center cursor-pointer"
                      >
                        {emoji}
                      </motion.button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {onReplyToStory && (
                      <form onSubmit={handleReplySubmit} className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onFocus={() => setIsReplyFocused(true)}
                          onBlur={() => setIsReplyFocused(false)}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Reply to ${group.authorName}...`}
                          className="flex-1 px-4 py-2 rounded-full bg-white/12 border border-white/20 text-xs text-white placeholder:text-white/50 focus:outline-hidden focus:border-[#64D2FF]/60"
                        />
                        {replyText.trim() && (
                          <motion.button
                            type="submit"
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            whileTap={{ scale: 0.9 }}
                            disabled={sendingReply}
                            className="w-9 h-9 rounded-full glass-btn-primary flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
                            aria-label="Send moment reply"
                          >
                            {sendingReply ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                          </motion.button>
                        )}
                      </form>
                    )}

                    {/* Dedicated Animated Heart Like Button */}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.8 }}
                      animate={likedByMe ? { scale: [1, 1.28, 1] } : { scale: 1 }}
                      transition={{ duration: 0.28 }}
                      onClick={() => handleToggleLike()}
                      className={`h-9 px-3 rounded-full border flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                        likedByMe
                          ? 'bg-[#FF375F]/22 border-[#FF375F]/55 text-[#FF6B8A]'
                          : 'bg-white/10 hover:bg-white/18 border-white/18 text-white'
                      }`}
                      aria-label={likedByMe ? 'Unlike moment' : 'Like moment'}
                    >
                      <Heart
                        className={`w-[18px] h-[18px] ${
                          likedByMe ? 'fill-[#FF375F] text-[#FF375F]' : ''
                        }`}
                      />
                      {displayLikeCount > 0 && (
                        <span className="text-xs font-semibold">{displayLikeCount}</span>
                      )}
                    </motion.button>
                  </div>
                </>
              )}
            </div>

            {/* Slide-up Glass Bottom Sheet: Views, Likes & Reactions */}
            <AnimatePresence>
              {isOwn && showViewers && (
                <>
                  <motion.div
                    key="viewers-scrim"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setShowViewers(false)}
                    className="absolute inset-0 z-40 bg-black/50 backdrop-blur-[3px]"
                  />
                  <motion.div
                    key="viewers-sheet"
                    role="dialog"
                    aria-label="Moment activity"
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 390, damping: 34, mass: 0.9 }}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute inset-x-0 bottom-0 z-50 max-h-[66%] flex flex-col rounded-t-[26px] bg-[#14141F]/95 backdrop-blur-2xl border-t border-white/20 shadow-[0_-22px_60px_rgba(0,0,0,0.72)] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                  >
                    {/* Drag handle */}
                    <button
                      type="button"
                      onClick={() => setShowViewers(false)}
                      aria-label="Close activity sheet"
                      className="w-full pt-2.5 pb-1.5 flex items-center justify-center cursor-pointer shrink-0 group"
                    >
                      <span className="w-10 h-1 rounded-full bg-white/25 group-hover:bg-white/40 transition-colors" />
                    </button>

                    {/* Sheet Header + Segmented Filter Tabs */}
                    <div className="px-4 pb-3 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.07]">
                        <button
                          type="button"
                          onClick={() => setViewerFilter('all')}
                          className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                            viewerFilter === 'all' ? 'text-white' : 'text-white/60 hover:text-white/85'
                          }`}
                        >
                          {viewerFilter === 'all' && (
                            <motion.span
                              layoutId="moment-sheet-tab"
                              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                              className="absolute inset-0 rounded-lg bg-white/16 shadow-xs"
                            />
                          )}
                          <Eye className="relative z-10 w-3.5 h-3.5 text-[#64D2FF]" />
                          <span className="relative z-10">
                            All <span className="tabular-nums text-white/75">{activityRows.length}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewerFilter('likes')}
                          className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                            viewerFilter === 'likes' ? 'text-white' : 'text-white/60 hover:text-white/85'
                          }`}
                        >
                          {viewerFilter === 'likes' && (
                            <motion.span
                              layoutId="moment-sheet-tab"
                              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                              className="absolute inset-0 rounded-lg bg-[#FF375F]/24 shadow-xs"
                            />
                          )}
                          <Heart className="relative z-10 w-3.5 h-3.5 text-[#FF375F] fill-[#FF375F]" />
                          <span className="relative z-10">
                            Liked <span className="tabular-nums text-white/75">{likedRowsCount}</span>
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowViewers(false)}
                        aria-label="Close viewers list"
                        className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/16 text-white/80 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Subtle emoji reaction totals summary (unboxed text) */}
                    {otherReactionEntries.length > 0 && viewerFilter === 'all' && (
                      <div className="px-4 py-2 border-b border-white/[0.06] flex items-center gap-3 overflow-x-auto no-scrollbar text-xs text-white/75 shrink-0">
                        {otherReactionEntries.map(([emoji, users], idx) => (
                          <React.Fragment key={emoji}>
                            {idx > 0 && <span className="text-white/25" aria-hidden="true">·</span>}
                            <span className="flex items-center gap-1 whitespace-nowrap shrink-0">
                              <span className="text-sm leading-none">{emoji}</span>
                              <span className="tabular-nums font-medium">{(users as string[]).length}</span>
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}

                    {/* Scrollable Activity List */}
                    <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2">
                      {visibleActivityRows.length === 0 ? (
                        <div className="py-10 px-6 flex flex-col items-center justify-center text-center gap-2.5">
                          <div className="w-12 h-12 rounded-full bg-white/[0.06] flex items-center justify-center">
                            {viewerFilter === 'likes' ? (
                              <Heart className="w-5 h-5 text-[#FF6B8A]/80" />
                            ) : (
                              <Eye className="w-5 h-5 text-[#64D2FF]/80" />
                            )}
                          </div>
                          <div className="space-y-0.5">
                            <p className="text-sm font-semibold text-white/90">
                              {viewerFilter === 'likes' ? 'No likes yet' : 'No views yet'}
                            </p>
                            <p className="text-xs text-white/50">
                              {viewerFilter === 'likes'
                                ? 'When someone likes your moment, they’ll show up here.'
                                : 'People who view your moment will appear here.'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {visibleActivityRows.map((row, i) => (
                            <motion.div
                              key={row.key}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.16, delay: Math.min(i * 0.03, 0.24) }}
                              className="flex items-center gap-3 px-2.5 py-2.5 min-h-[56px] rounded-xl hover:bg-white/[0.05] transition-colors"
                            >
                              {/* Avatar with corner heart indicator */}
                              <div className="relative shrink-0">
                                <div
                                  className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden ring-1 ring-white/20"
                                  style={{ backgroundColor: row.profile?.avatarColor || '#0A84FF' }}
                                >
                                  {row.profile?.avatarUrl ? (
                                    <img
                                      src={row.profile.avatarUrl}
                                      alt={row.username}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    row.username.slice(0, 1).toUpperCase()
                                  )}
                                </div>
                                {row.didLike && (
                                  <span
                                    aria-label="Liked"
                                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FF375F] ring-2 ring-[#14141F] flex items-center justify-center"
                                  >
                                    <Heart className="w-2.5 h-2.5 text-white fill-white" />
                                  </span>
                                )}
                              </div>

                              {/* Name + Unboxed Metadata */}
                              <div className="min-w-0 flex-1">
                                <p className="text-[13.5px] font-semibold text-white truncate">
                                  {row.username}
                                </p>
                                <div className="flex items-center gap-1.5 text-[11.5px] text-white/55 truncate">
                                  <span>
                                    {row.viewedAt
                                      ? formatRelativeTime(row.viewedAt)
                                      : row.didLike
                                        ? 'Liked your moment'
                                        : 'Reacted'}
                                  </span>
                                  {row.emojis.length > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-xs leading-none">{row.emojis.join(' ')}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Clean right-side affordance */}
                              {row.didLike && (
                                <Heart
                                  className="w-4 h-4 text-[#FF375F] fill-[#FF375F] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(viewerContent, document.body) : viewerContent;
};

// -------------------- MOMENTS STRIP (CHATS HEADER) --------------------
interface StoriesStripProps {
  stories: StoryItem[];
  currentUser: UserProfile;
  onAddStory: () => void;
  onOpenGroup: (group: StoryGroup) => void;
}

export const StoriesStrip: React.FC<StoriesStripProps> = ({
  stories,
  currentUser,
  onAddStory,
  onOpenGroup,
}) => {
  const groups = groupStoriesByAuthor(stories, currentUser.username);
  const myGroup = groups.find(
    (g) => g.authorName.toLowerCase() === currentUser.username.toLowerCase()
  );
  const otherGroups = groups.filter(
    (g) => g.authorName.toLowerCase() !== currentUser.username.toLowerCase()
  );

  return (
    <div className="flex items-center gap-3 overflow-x-auto no-scrollbar px-3.5 py-3 border-b border-white/10 shrink-0">
      {/* Your Moment */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 450, damping: 24 }}
        onClick={() => (myGroup ? onOpenGroup(myGroup) : onAddStory())}
        className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
      >
        <div
          className={`relative p-[2px] rounded-full ${
            myGroup
              ? 'bg-gradient-to-tr from-[#0A84FF] via-[#BF5AF2] to-[#FF375F]'
              : 'bg-white/20'
          }`}
        >
          <div
            className="w-12 h-12 rounded-full border-2 border-[#12121A] flex items-center justify-center text-sm font-bold text-white overflow-hidden"
            style={{ backgroundColor: currentUser.avatarColor || '#0A84FF' }}
          >
            {currentUser.avatarUrl ? (
              <img src={currentUser.avatarUrl} alt="You" className="w-full h-full object-cover" />
            ) : (
              currentUser.username.slice(0, 1).toUpperCase()
            )}
          </div>
          <span
            onClick={(e) => {
              e.stopPropagation();
              onAddStory();
            }}
            className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#0A84FF] border-2 border-[#12121A] flex items-center justify-center text-white"
          >
            <Plus className="w-3 h-3 stroke-[3]" />
          </span>
        </div>
        <span className="text-[10px] text-white/75 truncate max-w-[60px]">Your Moment</span>
      </motion.button>

      {/* Friends' Moments */}
      {otherGroups.map((g, idx) => (
        <motion.button
          key={g.authorId}
          type="button"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 420, damping: 26, delay: idx * 0.04 }}
          onClick={() => onOpenGroup(g)}
          className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
        >
          <div
            className={`p-[2px] rounded-full ${
              g.hasUnseen
                ? 'bg-gradient-to-tr from-[#64D2FF] via-[#BF5AF2] to-[#FF375F]'
                : 'bg-white/25'
            }`}
          >
            <div
              className="w-12 h-12 rounded-full border-2 border-[#12121A] flex items-center justify-center text-sm font-bold text-white overflow-hidden"
              style={{ backgroundColor: g.authorAvatarColor }}
            >
              {g.authorAvatarUrl ? (
                <img src={g.authorAvatarUrl} alt={g.authorName} className="w-full h-full object-cover" />
              ) : (
                g.authorName.slice(0, 1).toUpperCase()
              )}
            </div>
          </div>
          <span className="text-[10px] text-white/80 truncate max-w-[60px]">{g.authorName}</span>
        </motion.button>
      ))}
    </div>
  );
};

// -------------------- FULL MOMENTS TAB --------------------
interface StoriesTabProps {
  stories: StoryItem[];
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onReplyToStory: (story: StoryItem, text: string) => Promise<void>;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
}

export const StoriesTab: React.FC<StoriesTabProps> = ({
  stories,
  currentUser,
  registeredUsers,
  onReplyToStory,
  unreadNotificationsCount = 0,
  onOpenNotifications,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [activeAuthorId, setActiveAuthorId] = useState<string | null>(null);

  const groups = useMemo(
    () => groupStoriesByAuthor(stories, currentUser.username),
    [stories, currentUser.username]
  );

  // Always derive live activeGroup so likes, reactions, views & deletions update in real time!
  const activeGroup = useMemo(
    () =>
      activeAuthorId
        ? groups.find((g) => g.authorId.toLowerCase() === activeAuthorId.toLowerCase()) || null
        : null,
    [groups, activeAuthorId]
  );

  useEffect(() => {
    if (activeAuthorId && !activeGroup) {
      setActiveAuthorId(null);
    }
  }, [activeAuthorId, activeGroup]);

  const myGroup = groups.find(
    (g) => g.authorName.toLowerCase() === currentUser.username.toLowerCase()
  );
  const recent = groups.filter(
    (g) => g.authorName.toLowerCase() !== currentUser.username.toLowerCase() && g.hasUnseen
  );
  const viewed = groups.filter(
    (g) => g.authorName.toLowerCase() !== currentUser.username.toLowerCase() && !g.hasUnseen
  );

  const myTotalLikes = myGroup
    ? myGroup.stories.reduce((sum, s) => sum + getMomentLikes(s).length, 0)
    : 0;

  return (
    <div className="flex flex-col h-full w-full text-[#F5F5F7] overflow-hidden">
      <header className="h-14 sm:h-16 px-4 sm:px-6 shrink-0 glass-header flex items-center justify-between gap-2 select-none">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-white">Moments</h2>
          <p className="text-[11px] text-white/60">24-hour Highlights &amp; Notes</p>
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
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2 text-xs font-semibold glass-btn-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Moment</span>
          </motion.button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {/* My Moments */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          onClick={() => (myGroup ? setActiveAuthorId(myGroup.authorId) : setCreateOpen(true))}
          className="p-4 glass-panel flex items-center justify-between gap-3 cursor-pointer hover:bg-white/10 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`relative p-[2.5px] rounded-full ${
                myGroup
                  ? 'bg-gradient-to-tr from-[#0A84FF] via-[#BF5AF2] to-[#FF375F]'
                  : 'bg-white/20'
              }`}
            >
              <div
                className="w-12 h-12 rounded-full border-2 border-[#12121A] flex items-center justify-center font-bold text-white overflow-hidden"
                style={{ backgroundColor: currentUser.avatarColor || '#0A84FF' }}
              >
                {currentUser.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt="You" className="w-full h-full object-cover" />
                ) : (
                  currentUser.username.slice(0, 1).toUpperCase()
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCreateOpen(true);
                }}
                aria-label="Add new moment"
                className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#0A84FF] border-2 border-[#12121A] flex items-center justify-center text-white cursor-pointer"
              >
                <Plus className="w-3 h-3 stroke-[3]" />
              </button>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">My Moments</p>
              <p className="text-xs text-white/60 truncate">
                {myGroup
                  ? `${myGroup.stories.length} active · ${myTotalLikes} like${myTotalLikes === 1 ? '' : 's'} · ${formatRelativeTime(myGroup.stories[myGroup.stories.length - 1].createdAt)}`
                  : 'Tap to share a photo, video, or note'}
              </p>
            </div>
          </div>
          {myGroup && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCreateOpen(true);
              }}
              className="px-3 py-1.5 text-xs font-medium glass-btn-secondary cursor-pointer shrink-0"
            >
              + New
            </button>
          )}
        </motion.div>

        {/* New Moments */}
        {recent.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64D2FF] px-1">
              New Moments
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recent.map((g, idx) => (
                <motion.button
                  key={g.authorId}
                  type="button"
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 26, delay: idx * 0.05 }}
                  onClick={() => setActiveAuthorId(g.authorId)}
                  className="p-3 glass-panel hover:bg-white/12 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="p-[2.5px] rounded-full bg-gradient-to-tr from-[#64D2FF] via-[#BF5AF2] to-[#FF375F] shrink-0">
                    <div
                      className="w-11 h-11 rounded-full border-2 border-[#12121A] flex items-center justify-center font-bold text-white overflow-hidden"
                      style={{ backgroundColor: g.authorAvatarColor }}
                    >
                      {g.authorAvatarUrl ? (
                        <img src={g.authorAvatarUrl} alt={g.authorName} className="w-full h-full object-cover" />
                      ) : (
                        g.authorName.slice(0, 1).toUpperCase()
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{g.authorName}</p>
                    <p className="text-xs text-white/60">
                      {g.stories.length} moment{g.stories.length > 1 ? 's' : ''} · {formatRelativeTime(g.stories[g.stories.length - 1].createdAt)}
                    </p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {/* Seen Moments */}
        {viewed.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/50 px-1">
              Seen
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {viewed.map((g, idx) => (
                <motion.button
                  key={g.authorId}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 0.85, y: 0 }}
                  whileHover={{ opacity: 1, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28, delay: idx * 0.04 }}
                  onClick={() => setActiveAuthorId(g.authorId)}
                  className="p-3 glass-panel hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="p-[2px] rounded-full bg-white/25 shrink-0">
                    <div
                      className="w-11 h-11 rounded-full border-2 border-[#12121A] flex items-center justify-center font-bold text-white overflow-hidden"
                      style={{ backgroundColor: g.authorAvatarColor }}
                    >
                      {g.authorAvatarUrl ? (
                        <img src={g.authorAvatarUrl} alt={g.authorName} className="w-full h-full object-cover" />
                      ) : (
                        g.authorName.slice(0, 1).toUpperCase()
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{g.authorName}</p>
                    <p className="text-xs text-white/60">
                      {formatRelativeTime(g.stories[g.stories.length - 1].createdAt)}
                    </p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {recent.length === 0 && viewed.length === 0 && !myGroup && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="py-16 text-center space-y-2 text-white/55"
          >
            <Sparkles className="w-10 h-10 mx-auto opacity-45 text-[#64D2FF]" />
            <p className="text-sm font-semibold text-white/80">No active moments yet</p>
            <p className="text-xs">Share a photo, video, or note — it fades away in 24 hours.</p>
          </motion.div>
        )}
      </div>

      <CreateStoryModal
        open={createOpen}
        currentUser={currentUser}
        onClose={() => setCreateOpen(false)}
      />

      <StoryViewerModal
        group={activeGroup}
        currentUser={currentUser}
        registeredUsers={registeredUsers}
        onClose={() => setActiveAuthorId(null)}
        onReplyToStory={onReplyToStory}
      />
    </div>
  );
};
