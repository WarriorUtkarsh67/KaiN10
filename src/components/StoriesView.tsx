import React, { useState, useEffect, useRef } from 'react';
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
  CircleDashed,
} from 'lucide-react';
import {
  StoryItem,
  UserProfile,
  STORY_GRADIENTS,
  formatRelativeTime,
  isCreator,
} from '../types';
import { getChatMediaUrl, uploadChatMedia, detectMediaType, MAX_CHAT_MEDIA_BYTES, logMediaUploadError } from '../lib/appwrite';
import {
  publishStory,
  markStoryViewed,
  toggleStoryReaction,
  deleteStory,
} from '../firebase';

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

// -------------------- CREATE STORY MODAL --------------------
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
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (picked.size > MAX_CHAT_MEDIA_BYTES) {
      setError('Max file size is 20 MB.');
      return;
    }
    const t = detectMediaType(picked);
    if (t !== 'image' && t !== 'video') {
      setError('Please pick an image or video.');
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
    if (mode === 'text' && !caption.trim()) {
      setError('Write something for your status.');
      return;
    }
    if (mode === 'media' && !file) {
      setError('Choose a photo or video.');
      return;
    }

    setUploading(true);
    setError(null);
    setProgress(0);
    try {
      if (mode === 'media' && file) {
        const mediaType = detectMediaType(file) === 'video' ? 'video' : 'image';
        const uploaded = await uploadChatMedia(file, (pct) => setProgress(pct));
        await publishStory(currentUser, {
          type: mediaType,
          fileId: uploaded.$id,
          mimeType: file.type,
          caption: caption.trim() || undefined,
        });
      } else {
        await publishStory(currentUser, {
          type: 'text',
          caption: caption.trim(),
          textBg: bg,
        });
      }
      setCaption('');
      setFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      onClose();
    } catch (err) {
      setError(logMediaUploadError('story', err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !uploading && onClose()}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.form
            onSubmit={handlePost}
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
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

            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-white">Add to Story / Status</h3>
              <button
                type="button"
                disabled={uploading}
                onClick={onClose}
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black/25 border border-white/14">
                <button
                  type="button"
                  onClick={() => setMode('text')}
                  className={`py-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    mode === 'text' ? 'glass-btn-primary' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>Text Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('media');
                    if (!file) fileRef.current?.click();
                  }}
                  className={`py-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    mode === 'media' ? 'glass-btn-primary' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Photo / Video</span>
                </button>
              </div>

              {mode === 'text' ? (
                <div className="space-y-3">
                  <div
                    className="h-56 rounded-[20px] p-5 flex items-center justify-center border border-white/20 shadow-lg"
                    style={{ background: bg }}
                  >
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      maxLength={280}
                      rows={4}
                      placeholder="Type a status update..."
                      className="w-full bg-transparent text-center text-xl font-bold text-white placeholder:text-white/60 focus:outline-hidden resize-none"
                    />
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    {STORY_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setBg(g.value)}
                        title={g.label}
                        className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                          bg === g.value ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ background: g.value }}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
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
                            alt="Story preview"
                            className="relative z-10 w-full max-h-[50dvh] object-contain"
                          />
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="absolute bottom-2 right-2 z-20 px-3 py-1 rounded-full bg-black/65 hover:bg-black/80 text-white text-xs font-medium border border-white/20 cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full h-44 rounded-[18px] border border-dashed border-white/25 bg-white/5 hover:bg-white/10 flex flex-col items-center justify-center gap-2 text-xs text-white/70 cursor-pointer"
                    >
                      <ImageIcon className="w-8 h-8 text-[#64D2FF]" />
                      <span>Tap to pick a photo or video (max 20 MB)</span>
                    </button>
                  )}

                  <input
                    type="text"
                    value={caption}
                    maxLength={250}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Add a caption..."
                    className="w-full px-4 py-2.5 rounded-full glass-field text-xs placeholder:text-white/45"
                  />
                </div>
              )}

              {uploading && (
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#64D2FF] via-[#0A84FF] to-[#BF5AF2] transition-all"
                    style={{ width: `${Math.max(8, progress)}%` }}
                  />
                </div>
              )}

              {error && (
                <div className="p-2.5 rounded-[12px] bg-[#FF453A]/18 border border-[#FF453A]/40 text-xs text-[#FFD2CF]">
                  {error}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/12 flex items-center justify-between">
              <span className="text-[11px] text-white/55">Expires after 24 hours</span>
              <button
                type="submit"
                disabled={uploading}
                className="px-5 py-2 text-xs font-semibold glass-btn-primary cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Share Story</span>
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- STORY VIEWER MODAL --------------------
interface StoryViewerModalProps {
  group: StoryGroup | null;
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onClose: () => void;
  onReplyToStory?: (story: StoryItem, text: string) => Promise<void>;
}

const STORY_EMOJIS = ['❤️', '😂', '😮', '🔥', '👏', '😢'];

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  group,
  currentUser,
  registeredUsers,
  onClose,
  onReplyToStory,
}) => {
  const [index, setIndex] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [showViewers, setShowViewers] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sendingReply, setSendingReply] = useState(false);
  const [fillMode, setFillMode] = useState(false);

  const story = group?.stories[index] || null;

  useEffect(() => {
    setIndex(0);
    setProgress(0);
    setShowViewers(false);
    setReplyText('');
  }, [group?.authorId]);

  useEffect(() => {
    if (!story) return;
    if (story.authorName.toLowerCase() !== currentUser.username.toLowerCase()) {
      markStoryViewed(story.id, currentUser.username);
    }
    setProgress(0);
    if (showViewers || story.type === 'video') return;

    const duration = 6000;
    const step = 100;
    let elapsed = 0;
    const timer = window.setInterval(() => {
      elapsed += step;
      setProgress(Math.min(100, (elapsed / duration) * 100));
      if (elapsed >= duration) {
        if (group && index < group.stories.length - 1) {
          setIndex((i) => i + 1);
        } else {
          onClose();
        }
      }
    }, step);
    return () => window.clearInterval(timer);
  }, [story?.id, index, showViewers]);

  if (!group || !story) return null;

  const isOwn =
    story.authorId.toLowerCase() === currentUser.id.toLowerCase() ||
    story.authorName.toLowerCase() === currentUser.username.toLowerCase();
  const canDelete = isOwn || isCreator(currentUser.username);
  const mediaUrl = story.fileId ? getChatMediaUrl(story.fileId) : '';
  const viewerEntries = Object.entries(story.viewers || {}).filter(
    ([k]) => k.toLowerCase() !== story.authorName.toLowerCase()
  );

  const goPrev = () => {
    if (index > 0) setIndex((i) => i - 1);
  };
  const goNext = () => {
    if (index < group.stories.length - 1) setIndex((i) => i + 1);
    else onClose();
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !onReplyToStory) return;
    setSendingReply(true);
    try {
      await onReplyToStory(story, replyText.trim());
      setReplyText('');
      onClose();
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] bg-[#06060A]/96 backdrop-blur-2xl flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-[430px] h-[min(92dvh,760px)] rounded-[24px] overflow-hidden border border-white/20 bg-black flex flex-col shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Progress Bars */}
        <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
          {group.stories.map((s, i) => (
            <div key={s.id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-100"
                style={{
                  width: i < index ? '100%' : i === index ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-6 left-3 right-3 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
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
            <div className="min-w-0 drop-shadow">
              <p className="text-sm font-semibold text-white truncate">{group.authorName}</p>
              <p className="text-[11px] text-white/75">{formatRelativeTime(story.createdAt)}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {story.type === 'image' && (
              <button
                type="button"
                onClick={() => setFillMode((v) => !v)}
                className="px-2.5 h-8 rounded-full bg-black/45 hover:bg-black/70 text-[11px] font-semibold text-white/90 border border-white/15 cursor-pointer"
                title={fillMode ? 'Show complete photo' : 'Fill frame'}
              >
                {fillMode ? 'Fit' : 'Fill'}
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={async () => {
                  await deleteStory(story.id);
                  if (group.stories.length <= 1) onClose();
                  else goNext();
                }}
                className="w-8 h-8 rounded-full bg-black/45 hover:bg-[#FF453A]/60 text-white flex items-center justify-center cursor-pointer"
                aria-label="Delete story"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close story viewer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-black">
          {story.type === 'text' ? (
            <div
              className="w-full h-full flex items-center justify-center p-8 text-center"
              style={{ background: story.textBg || STORY_GRADIENTS[0].value }}
            >
              <p className="text-2xl sm:text-3xl font-bold text-white leading-snug break-words drop-shadow">
                {story.caption}
              </p>
            </div>
          ) : story.type === 'video' ? (
            <video
              src={mediaUrl}
              autoPlay
              controls
              playsInline
              onEnded={goNext}
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <>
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
                alt={story.caption || 'Story'}
                className={`relative z-10 w-full h-full ${fillMode ? 'object-cover' : 'object-contain'}`}
              />
            </>
          )}

          {/* Tap nav zones */}
          {story.type !== 'video' && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous story"
                className="absolute inset-y-16 left-0 w-1/3 cursor-pointer flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity"
              >
                {index > 0 && <ChevronLeft className="w-6 h-6 text-white drop-shadow" />}
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next story"
                className="absolute inset-y-16 right-0 w-1/3 cursor-pointer flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity"
              >
                <ChevronRight className="w-6 h-6 text-white drop-shadow" />
              </button>
            </>
          )}

          {story.type !== 'text' && story.caption && (
            <div className="absolute bottom-4 left-4 right-4 z-10 px-3.5 py-2 rounded-[14px] bg-black/55 backdrop-blur-md text-sm text-white text-center">
              {story.caption}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-black/80 border-t border-white/12 space-y-2 z-20">
          {isOwn ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowViewers((v) => !v)}
                className="w-full py-2 px-3 rounded-full bg-white/10 hover:bg-white/16 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#64D2FF]" />
                <span>{viewerEntries.length} viewer{viewerEntries.length === 1 ? '' : 's'}</span>
              </button>

              {showViewers && (
                <div className="max-h-36 overflow-y-auto space-y-1.5 pt-1">
                  {viewerEntries.length === 0 ? (
                    <p className="text-center text-xs text-white/50 py-2">No views yet.</p>
                  ) : (
                    viewerEntries.map(([username, ts]) => {
                      const p = registeredUsers.find(
                        (u) => u.username.toLowerCase() === username.toLowerCase()
                      );
                      return (
                        <div key={username} className="flex items-center justify-between px-2 py-1 text-xs text-white/90">
                          <span className="font-medium truncate">{p?.username || username}</span>
                          <span className="text-[11px] text-white/55">{formatRelativeTime(String(ts))}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-around">
                {STORY_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => toggleStoryReaction(story.id, emoji, currentUser.username)}
                    className="w-9 h-9 rounded-full hover:bg-white/14 text-lg flex items-center justify-center cursor-pointer active:scale-125 transition-transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              {onReplyToStory && (
                <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${group.authorName}...`}
                    className="flex-1 px-4 py-2 rounded-full bg-white/12 border border-white/20 text-xs text-white placeholder:text-white/50 focus:outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="w-9 h-9 rounded-full glass-btn-primary flex items-center justify-center cursor-pointer disabled:opacity-40"
                    aria-label="Send story reply"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// -------------------- STORIES STRIP (CHATS / FEED HEADER) --------------------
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
    <div className="flex items-center gap-3 overflow-x-auto no-scrollbar px-3.5 py-2.5 border-b border-white/10 shrink-0">
      {/* Your Story */}
      <button
        type="button"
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
        <span className="text-[10px] text-white/75 truncate max-w-[56px]">Your Story</span>
      </button>

      {/* Friends' Stories */}
      {otherGroups.map((g) => (
        <button
          key={g.authorId}
          type="button"
          onClick={() => onOpenGroup(g)}
          className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
        >
          <div
            className={`p-[2px] rounded-full ${
              g.hasUnseen
                ? 'bg-gradient-to-tr from-[#FF9F0A] via-[#FF375F] to-[#BF5AF2]'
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
          <span className="text-[10px] text-white/80 truncate max-w-[56px]">{g.authorName}</span>
        </button>
      ))}
    </div>
  );
};

// -------------------- FULL STORIES / STATUS TAB --------------------
interface StoriesTabProps {
  stories: StoryItem[];
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onReplyToStory: (story: StoryItem, text: string) => Promise<void>;
}

export const StoriesTab: React.FC<StoriesTabProps> = ({
  stories,
  currentUser,
  registeredUsers,
  onReplyToStory,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<StoryGroup | null>(null);

  const groups = groupStoriesByAuthor(stories, currentUser.username);
  const myGroup = groups.find(
    (g) => g.authorName.toLowerCase() === currentUser.username.toLowerCase()
  );
  const recent = groups.filter(
    (g) => g.authorName.toLowerCase() !== currentUser.username.toLowerCase() && g.hasUnseen
  );
  const viewed = groups.filter(
    (g) => g.authorName.toLowerCase() !== currentUser.username.toLowerCase() && !g.hasUnseen
  );

  return (
    <div className="flex flex-col h-full w-full text-[#F5F5F7] overflow-hidden">
      <header className="h-14 sm:h-16 px-4 sm:px-6 shrink-0 glass-header flex items-center justify-between gap-2 select-none">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-white">Stories</h2>
          <p className="text-[11px] text-white/60">24-hour Status &amp; Updates</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="px-4 py-2 text-xs font-semibold glass-btn-primary flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Status</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {/* My Status */}
        <div
          onClick={() => (myGroup ? setActiveGroup(myGroup) : setCreateOpen(true))}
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
                aria-label="Add new status"
                className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#0A84FF] border-2 border-[#12121A] flex items-center justify-center text-white cursor-pointer"
              >
                <Plus className="w-3 h-3 stroke-[3]" />
              </button>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">My Status</p>
              <p className="text-xs text-white/60 truncate">
                {myGroup
                  ? `${myGroup.stories.length} active · ${formatRelativeTime(myGroup.stories[myGroup.stories.length - 1].createdAt)}`
                  : 'Tap to add a status update'}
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
        </div>

        {/* Recent Updates */}
        {recent.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64D2FF] px-1">
              Recent Updates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recent.map((g) => (
                <button
                  key={g.authorId}
                  type="button"
                  onClick={() => setActiveGroup(g)}
                  className="p-3 glass-panel hover:bg-white/12 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="p-[2.5px] rounded-full bg-gradient-to-tr from-[#FF9F0A] via-[#FF375F] to-[#BF5AF2] shrink-0">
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
                      {g.stories.length} update{g.stories.length > 1 ? 's' : ''} · {formatRelativeTime(g.stories[g.stories.length - 1].createdAt)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Viewed Updates */}
        {viewed.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/50 px-1">
              Viewed Updates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {viewed.map((g) => (
                <button
                  key={g.authorId}
                  type="button"
                  onClick={() => setActiveGroup(g)}
                  className="p-3 glass-panel opacity-80 hover:opacity-100 flex items-center gap-3 text-left cursor-pointer transition-all"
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
                </button>
              ))}
            </div>
          </div>
        )}

        {recent.length === 0 && viewed.length === 0 && !myGroup && (
          <div className="py-16 text-center space-y-2 text-white/55">
            <CircleDashed className="w-10 h-10 mx-auto opacity-45" />
            <p className="text-sm font-semibold text-white/80">No active stories yet</p>
            <p className="text-xs">Post a photo, video, or text status — it disappears in 24 hours.</p>
          </div>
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
        onClose={() => setActiveGroup(null)}
        onReplyToStory={onReplyToStory}
      />
    </div>
  );
};
