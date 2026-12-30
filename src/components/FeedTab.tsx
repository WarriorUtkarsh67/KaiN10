import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Plus,
  Heart,
  MessageCircle,
  Bookmark,
  Send,
  Trash2,
  X,
  Image as ImageIcon,
  Film,
  Type,
  MapPin,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  FeedPost,
  PostComment,
  StoryItem,
  DirectConversation,
  UserProfile,
  STORY_GRADIENTS,
  formatRelativeTime,
  isCreator,
} from '../types';
import { CreatorBadge } from './CreatorBadge';
import { StoriesStrip, CreateStoryModal, StoryViewerModal, StoryGroup } from './StoriesView';
import { getChatMediaUrl, uploadChatMedia, detectMediaType, MAX_CHAT_MEDIA_BYTES } from '../lib/appwrite';
import {
  publishPost,
  togglePostLike,
  togglePostSave,
  deletePost,
  subscribeToPostComments,
  addPostComment,
  deletePostComment,
} from '../firebase';

// -------------------- CREATE POST MODAL --------------------
interface CreatePostModalProps {
  open: boolean;
  currentUser: UserProfile;
  onClose: () => void;
}

const CreatePostModal: React.FC<CreatePostModalProps> = ({ open, currentUser, onClose }) => {
  const [mode, setMode] = useState<'media' | 'text'>('media');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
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

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (picked.size > MAX_CHAT_MEDIA_BYTES) {
      setError('Maximum file size is 20 MB.');
      return;
    }
    const t = detectMediaType(picked);
    if (t !== 'image' && t !== 'video') {
      setError('Pick a photo or video.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'media' && !file) {
      setError('Choose a photo or video reel.');
      return;
    }
    if (mode === 'text' && !caption.trim()) {
      setError('Write something to post.');
      return;
    }

    setUploading(true);
    setError(null);
    setProgress(0);
    try {
      if (mode === 'media' && file) {
        const type = detectMediaType(file) === 'video' ? 'video' : 'image';
        const uploaded = await uploadChatMedia(file, (pct) => setProgress(pct));
        await publishPost(currentUser, {
          type,
          fileId: uploaded.$id,
          fileName: file.name,
          mimeType: file.type,
          caption: caption.trim(),
          location: location.trim() || undefined,
        });
      } else {
        await publishPost(currentUser, {
          type: 'text',
          caption: caption.trim(),
          location: location.trim() || undefined,
          textBg: bg,
        });
      }
      setCaption('');
      setLocation('');
      setFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      onClose();
    } catch {
      setError('Upload failed — try again.');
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
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <input ref={fileRef} type="file" accept="image/*,video/*" onChange={handleFile} className="hidden" />

            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-white">New Post / Reel</h3>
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
                  onClick={() => setMode('media')}
                  className={`py-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    mode === 'media' ? 'glass-btn-primary' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Photo / Reel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('text')}
                  className={`py-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    mode === 'text' ? 'glass-btn-primary' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>Text Card</span>
                </button>
              </div>

              {mode === 'media' ? (
                previewUrl && file ? (
                  <div className="relative rounded-[18px] overflow-hidden bg-black border border-white/20">
                    {detectMediaType(file) === 'video' ? (
                      <video src={previewUrl} controls className="w-full max-h-64 object-contain" />
                    ) : (
                      <img src={previewUrl} alt="Preview" className="w-full max-h-64 object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="absolute bottom-2 right-2 px-3 py-1 rounded-full bg-black/65 text-white text-xs font-medium border border-white/20 cursor-pointer"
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
                    <Film className="w-8 h-8 text-[#BF5AF2]" />
                    <span>Upload a photo or video reel (max 20 MB)</span>
                  </button>
                )
              ) : (
                <div className="space-y-3">
                  <div
                    className="h-48 rounded-[18px] p-5 flex items-center justify-center border border-white/20"
                    style={{ background: bg }}
                  >
                    <p className="text-xl font-bold text-white text-center line-clamp-4">
                      {caption || 'Your post preview...'}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    {STORY_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setBg(g.value)}
                        className={`w-6 h-6 rounded-full cursor-pointer ${
                          bg === g.value ? 'ring-2 ring-white scale-110' : 'opacity-80'
                        }`}
                        style={{ background: g.value }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Write a caption..."
                className="w-full p-3.5 rounded-[16px] glass-field text-xs placeholder:text-white/45 resize-none"
              />

              <div className="relative">
                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/45" />
                <input
                  type="text"
                  value={location}
                  maxLength={60}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Add location (optional)"
                  className="w-full pl-9 pr-4 py-2 rounded-full glass-field text-xs placeholder:text-white/45"
                />
              </div>

              {uploading && (
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#64D2FF] via-[#0A84FF] to-[#BF5AF2]"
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

            <div className="px-5 py-3.5 border-t border-white/12 flex justify-end gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium glass-btn-ghost cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-5 py-2 text-xs font-semibold glass-btn-primary cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Publish</span>
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- COMMENTS MODAL --------------------
const CommentsModal: React.FC<{
  post: FeedPost | null;
  currentUser: UserProfile;
  onClose: () => void;
}> = ({ post, currentUser, onClose }) => {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!post?.id) return;
    return subscribeToPostComments(post.id, setComments);
  }, [post?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || !text.trim()) return;
    setSending(true);
    try {
      await addPostComment(post.id, currentUser, text.trim());
      setText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {post && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-md max-h-[82dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-white/12 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-white">Comments</h3>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {comments.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/55">
                  No comments yet. Start the conversation!
                </p>
              ) : (
                comments.map((c) => {
                  const canDel =
                    c.authorId.toLowerCase() === currentUser.id.toLowerCase() ||
                    isCreator(currentUser.username);
                  return (
                    <div key={c.id} className="flex items-start gap-2.5">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 overflow-hidden"
                        style={{ backgroundColor: c.authorAvatarColor || '#0A84FF' }}
                      >
                        {c.authorAvatarUrl ? (
                          <img src={c.authorAvatarUrl} alt={c.authorName} className="w-full h-full object-cover" />
                        ) : (
                          c.authorName.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white">{c.authorName}</span>
                          {isCreator(c.authorName) && <CreatorBadge size="sm" />}
                          <span className="text-[10px] text-white/45">{formatRelativeTime(c.createdAt)}</span>
                        </div>
                        <p className="text-[13px] text-white/85 break-words">{c.text}</p>
                      </div>
                      {canDel && (
                        <button
                          type="button"
                          onClick={() => deletePostComment(post.id, c.id)}
                          className="p-1 text-white/40 hover:text-[#FF6961] cursor-pointer"
                          aria-label="Delete comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSubmit} className="p-3 border-t border-white/12 flex items-center gap-2">
              <input
                type="text"
                value={text}
                maxLength={500}
                onChange={(e) => setText(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 px-4 py-2 rounded-full glass-field text-xs placeholder:text-white/45"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="w-9 h-9 rounded-full glass-btn-primary flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- MAIN FEED TAB --------------------
interface FeedTabProps {
  posts: FeedPost[];
  stories: StoryItem[];
  conversations: DirectConversation[];
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onSharePostToChat: (post: FeedPost, chatId: string) => void;
  onReplyToStory: (story: StoryItem, text: string) => Promise<void>;
}

export const FeedTab: React.FC<FeedTabProps> = ({
  posts,
  stories,
  conversations,
  currentUser,
  registeredUsers,
  onSharePostToChat,
  onReplyToStory,
}) => {
  const [filter, setFilter] = useState<'all' | 'reels' | 'saved'>('all');
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [activeStoryGroup, setActiveStoryGroup] = useState<StoryGroup | null>(null);
  const [commentPost, setCommentPost] = useState<FeedPost | null>(null);
  const [sharePost, setSharePost] = useState<FeedPost | null>(null);
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);

  const userKey = currentUser.username.trim().toLowerCase();

  const visiblePosts = posts.filter((p) => {
    if (filter === 'reels') return p.type === 'video';
    if (filter === 'saved') return (p.savedBy || []).map((s) => s.toLowerCase()).includes(userKey);
    return true;
  });

  const handleMediaTap = (post: FeedPost) => {
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.id === post.id && now - lastTapRef.current.time < 280) {
      lastTapRef.current = null;
      const liked = (post.likes || []).map((l) => l.toLowerCase()).includes(userKey);
      if (!liked) togglePostLike(post.id, currentUser.username, false);
      setHeartBurstId(post.id);
      window.setTimeout(() => setHeartBurstId((prev) => (prev === post.id ? null : prev)), 700);
      return;
    }
    lastTapRef.current = { id: post.id, time: now };
  };

  return (
    <div className="flex flex-col h-full w-full text-[#F5F5F7] overflow-hidden">
      <header className="h-14 sm:h-16 px-4 sm:px-6 shrink-0 glass-header flex items-center justify-between gap-2 select-none">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-white">Feed</h2>
          <p className="text-[11px] text-white/60">Posts, Reels &amp; Moments</p>
        </div>

        <button
          type="button"
          onClick={() => setCreatePostOpen(true)}
          className="px-4 py-2 text-xs font-semibold glass-btn-primary flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Post</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <StoriesStrip
          stories={stories}
          currentUser={currentUser}
          onAddStory={() => setCreateStoryOpen(true)}
          onOpenGroup={(g) => setActiveStoryGroup(g)}
        />

        {/* Filter Pills */}
        <div className="px-4 pt-3 flex items-center gap-2 max-w-xl mx-auto w-full">
          {([
            { id: 'all', label: 'All Posts' },
            { id: 'reels', label: 'Reels' },
            { id: 'saved', label: 'Saved' },
          ] as const).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                filter === f.id ? 'glass-btn-primary' : 'glass-btn-secondary'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Feed Stream */}
        <div className="p-4 space-y-5 max-w-xl mx-auto w-full pb-8">
          {visiblePosts.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-white/55">
              <Sparkles className="w-9 h-9 mx-auto opacity-45" />
              <p className="text-sm font-semibold text-white/80">
                {filter === 'saved'
                  ? 'No saved posts yet'
                  : filter === 'reels'
                  ? 'No video reels yet'
                  : 'Your feed is quiet'}
              </p>
              <p className="text-xs">Share your first photo, video reel, or thought card!</p>
            </div>
          ) : (
            visiblePosts.map((post) => {
              const likes = post.likes || [];
              const liked = likes.map((l) => l.toLowerCase()).includes(userKey);
              const saved = (post.savedBy || []).map((s) => s.toLowerCase()).includes(userKey);
              const canDelete =
                post.authorId.toLowerCase() === currentUser.id.toLowerCase() ||
                isCreator(currentUser.username);
              const mediaUrl = post.fileId ? getChatMediaUrl(post.fileId) : '';

              return (
                <article key={post.id} className="glass-panel overflow-hidden">
                  {/* Author Header */}
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden glass-avatar-ring shrink-0"
                        style={{ backgroundColor: post.authorAvatarColor || '#0A84FF' }}
                      >
                        {post.authorAvatarUrl ? (
                          <img src={post.authorAvatarUrl} alt={post.authorName} className="w-full h-full object-cover" />
                        ) : (
                          post.authorName.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-white truncate">{post.authorName}</span>
                          {isCreator(post.authorName) && <CreatorBadge size="sm" />}
                        </div>
                        <p className="text-[11px] text-white/55 truncate">
                          {post.location ? `${post.location} · ` : ''}
                          {formatRelativeTime(post.createdAt)}
                        </p>
                      </div>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => deletePost(post.id)}
                        className="p-2 rounded-full text-white/45 hover:text-[#FF6961] hover:bg-[#FF453A]/15 cursor-pointer"
                        aria-label="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Media / Text Body */}
                  <div
                    className="relative bg-black/40 cursor-pointer select-none"
                    onClick={() => handleMediaTap(post)}
                  >
                    {post.type === 'text' ? (
                      <div
                        className="min-h-[210px] p-8 flex items-center justify-center text-center"
                        style={{ background: post.textBg || STORY_GRADIENTS[0].value }}
                      >
                        <p className="text-xl sm:text-2xl font-bold text-white leading-snug break-words drop-shadow">
                          {post.caption}
                        </p>
                      </div>
                    ) : post.type === 'video' ? (
                      <video
                        src={mediaUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-[480px] object-contain bg-black"
                      />
                    ) : (
                      <img
                        src={mediaUrl}
                        alt={post.caption || 'Post'}
                        className="w-full max-h-[500px] object-cover"
                        loading="lazy"
                      />
                    )}

                    <AnimatePresence>
                      {heartBurstId === post.id && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.3 }}
                          animate={{ opacity: 1, scale: 1.4 }}
                          exit={{ opacity: 0, scale: 1.9 }}
                          transition={{ type: 'spring', stiffness: 450, damping: 18 }}
                          className="absolute inset-0 flex items-center justify-center text-6xl pointer-events-none drop-shadow-[0_6px_28px_rgba(255,55,95,0.9)]"
                        >
                          ❤️
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Action Bar */}
                  <div className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => togglePostLike(post.id, currentUser.username, liked)}
                          className={`flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-transform active:scale-90 ${
                            liked ? 'text-[#FF375F]' : 'text-white/85 hover:text-white'
                          }`}
                        >
                          <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
                          {likes.length > 0 && <span className="tabular-nums">{likes.length}</span>}
                        </button>

                        <button
                          type="button"
                          onClick={() => setCommentPost(post)}
                          className="flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white cursor-pointer"
                        >
                          <MessageCircle className="w-5 h-5" />
                          {(post.commentsCount || 0) > 0 && (
                            <span className="tabular-nums">{post.commentsCount}</span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setSharePost(post)}
                          className="text-white/85 hover:text-[#64D2FF] cursor-pointer"
                          aria-label="Share post to chat"
                        >
                          <Send className="w-[18px] h-[18px]" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePostSave(post.id, currentUser.username, saved)}
                        className={`cursor-pointer ${
                          saved ? 'text-[#FFD60A]' : 'text-white/85 hover:text-white'
                        }`}
                        aria-label={saved ? 'Remove bookmark' : 'Save post'}
                      >
                        <Bookmark className={`w-5 h-5 ${saved ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    {post.type !== 'text' && post.caption && (
                      <p className="text-[13px] text-white/90 leading-relaxed">
                        <strong className="text-white mr-1.5">{post.authorName}</strong>
                        {post.caption}
                      </p>
                    )}

                    {(post.commentsCount || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setCommentPost(post)}
                        className="text-xs text-white/55 hover:text-white/85 cursor-pointer"
                      >
                        View all {post.commentsCount} comment{post.commentsCount === 1 ? '' : 's'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      <CreatePostModal open={createPostOpen} currentUser={currentUser} onClose={() => setCreatePostOpen(false)} />
      <CreateStoryModal open={createStoryOpen} currentUser={currentUser} onClose={() => setCreateStoryOpen(false)} />
      <StoryViewerModal
        group={activeStoryGroup}
        currentUser={currentUser}
        registeredUsers={registeredUsers}
        onClose={() => setActiveStoryGroup(null)}
        onReplyToStory={onReplyToStory}
      />
      <CommentsModal post={commentPost} currentUser={currentUser} onClose={() => setCommentPost(null)} />

      {/* Share Post to Chat Modal */}
      <AnimatePresence>
        {sharePost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSharePost(null)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-modal w-full max-w-sm max-h-[75dvh] flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-white/12 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-white">Share to Chat</h3>
                <button
                  type="button"
                  onClick={() => setSharePost(null)}
                  className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {conversations.length === 0 ? (
                  <p className="py-8 text-center text-xs text-white/55">No chats available yet.</p>
                ) : (
                  conversations.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSharePostToChat(sharePost, c.id);
                        setSharePost(null);
                      }}
                      className="w-full px-3 py-2.5 rounded-[14px] hover:bg-white/10 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="text-sm font-medium text-white truncate">{c.participantName}</span>
                      <Send className="w-4 h-4 text-[#64D2FF] shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
