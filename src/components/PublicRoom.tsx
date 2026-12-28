import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Paperclip, Send, CheckCheck, Loader2, AlertCircle, Smile, X, Menu } from 'lucide-react';
import { ChatMessage, ChatAttachment, UserProfile, isCreator } from '../types';
import { CreatorBadge } from './CreatorBadge';
import { StickerPicker } from './StickerPicker';
import { MessageAttachment } from './MessageAttachment';
import { MessageActionBar, ReactionPills } from './MessageActions';
import { uploadChatImage } from '../firebase';

interface PublicRoomProps {
  currentUser: UserProfile;
  messages: ChatMessage[];
  onSendMessage: (text: string, attachment?: ChatAttachment) => void;
  onDeleteMessage?: (messageId: string) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onlineCount?: number;
  registeredUsers?: UserProfile[];
  onInspectUser?: (user: UserProfile) => void;
  onOpenDrawer?: () => void;
}

export const PublicRoom: React.FC<PublicRoomProps> = ({
  currentUser,
  messages,
  onSendMessage,
  onDeleteMessage,
  onToggleReaction,
  onlineCount = 28,
  registeredUsers = [],
  onInspectUser,
  onOpenDrawer,
}) => {
  const [inputText, setInputText] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showStickerPicker, setShowStickerPicker] = useState(false);

  // Message actions & Instagram-style reactions
  const [hoveredMsgId, setHoveredMsgId] = useState<string | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [heartBurstMsgId, setHeartBurstMsgId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Rate Limiting / Spam Ban State
  const [isMuted, setIsMuted] = useState(false);
  const [muteRemainingSeconds, setMuteRemainingSeconds] = useState(0);
  const recentSentTimestampsRef = useRef<number[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const handleCopyMessage = (msg: ChatMessage) => {
    const content = msg.text || msg.sticker || msg.imageUrl || msg.attachmentUrl || '';
    if (!content) return;
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedMsgId(msg.id);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedMsgId((prev) => (prev === msg.id ? null : prev));
    }, 1500);
  };

  const triggerHeartBurst = (msgId: string) => {
    if (!onToggleReaction) return;
    onToggleReaction(msgId, '❤️');
    setHeartBurstMsgId(msgId);
    window.setTimeout(() => {
      setHeartBurstMsgId((prev) => (prev === msgId ? null : prev));
    }, 650);
  };

  const handleBubbleClick = (msgId: string) => {
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.id === msgId && now - lastTapRef.current.time < 280) {
      lastTapRef.current = null;
      setActiveActionMsgId(null);
      triggerHeartBurst(msgId);
      return;
    }
    lastTapRef.current = { id: msgId, time: now };
    setActiveActionMsgId((prev) => (prev === msgId ? null : msgId));
  };

  const scrollToBottom = (smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Handle Mute Countdown
  useEffect(() => {
    if (isMuted && muteRemainingSeconds > 0) {
      const interval = setInterval(() => {
        setMuteRemainingSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            setIsMuted(false);
            recentSentTimestampsRef.current = [];
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isMuted, muteRemainingSeconds]);

  const checkRateLimit = (): boolean => {
    const now = Date.now();
    const recent = recentSentTimestampsRef.current.filter((t) => now - t <= 5000);
    if (recent.length >= 3) {
      setIsMuted(true);
      setMuteRemainingSeconds(60);
      return false;
    }
    recentSentTimestampsRef.current = [...recent, now];
    return true;
  };

  // Handle Image Selection Only
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Only image files are allowed.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Image is too large. Maximum size is 10 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (selectedImagePreview) {
      URL.revokeObjectURL(selectedImagePreview);
    }

    setSelectedFile(file);
    setSelectedImagePreview(URL.createObjectURL(file));

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const clearSelectedFile = () => {
    if (selectedImagePreview) {
      URL.revokeObjectURL(selectedImagePreview);
    }
    setSelectedFile(null);
    setSelectedImagePreview(null);
    setUploadError(null);
  };

  const handleSendSticker = (sticker: string) => {
    if (isMuted) return;
    if (!checkRateLimit()) return;
    onSendMessage('', {
      attachmentType: 'sticker',
      sticker,
    });
  };

  // Submit Message with Spam Rate Limiting check
  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMuted) return;

    const trimmed = inputText.trim();
    if (!trimmed && !selectedFile) return;

    if (!checkRateLimit()) return;

    let attachment: ChatAttachment | undefined = undefined;

    if (selectedFile) {
      setIsUploadingFile(true);
      setUploadError(null);
      try {
        const uploadedUrl = await uploadChatImage(selectedFile);
        attachment = {
          attachmentUrl: uploadedUrl,
          attachmentName: selectedFile.name,
          attachmentType: 'image',
          imageUrl: uploadedUrl,
        };
      } catch (err: any) {
        console.error('Image upload failed:', err);
        setUploadError(err?.message || 'Failed to upload image.');
        setIsUploadingFile(false);
        return;
      } finally {
        setIsUploadingFile(false);
      }
      clearSelectedFile();
    }

    onSendMessage(trimmed, attachment);
    setInputText('');
  };

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F5F5F7] relative overflow-hidden">
      {/* Hidden File Input for Image Upload Only */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* 1. Header: 64px glass header with online status */}
      <header className="h-14 sm:h-16 px-3 sm:px-5 shrink-0 glass-header flex items-center justify-between gap-2 z-10 select-none">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {onOpenDrawer && (
            <button
              type="button"
              onClick={onOpenDrawer}
              className="w-9 h-9 -ml-1 rounded-full glass-btn-ghost flex items-center justify-center md:hidden cursor-pointer shrink-0"
              aria-label="Open Class 10 menu"
            >
              <Menu className="w-[18px] h-[18px]" />
            </button>
          )}
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center text-[#64D2FF] font-bold text-xs shrink-0 select-none">
            N10
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[15px] sm:text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate">
              Class 10
            </h2>
            {/* Real Online Indicator */}
            <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#30D158]/15 border border-[#30D158]/30 shrink-0 select-none">
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full online-glow"></span>
              <span className="text-[11px] font-semibold text-[#30D158]">
                {onlineCount} <span className="hidden sm:inline">Online</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCreator(currentUser.username) && <CreatorBadge size="sm" />}
        </div>
      </header>

      {/* 2. Chat Area: Scrolling messages */}
      <div
        onClick={() => setActiveActionMsgId(null)}
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 sm:py-5 space-y-3"
      >
        {/* Date divider */}
        <div className="flex items-center justify-center my-3">
          <span className="px-3.5 py-1 rounded-full text-[11px] font-medium text-[#F5F5F7]/65 glass-pill select-none">
            Today · Encrypted Session
          </span>
        </div>

        {messages.map((msg, index) => {
          const isMine = msg.senderId === currentUser.id || msg.senderName === currentUser.username;
          const showAvatar =
            index === 0 || messages[index - 1].senderId !== msg.senderId;

          const formattedTime = new Date(msg.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });

          const msgAuthorIsCreator = isCreator(msg.senderName);
          const isBlocked = (currentUser.blockedUsers || [])
            .map((b) => b.toLowerCase())
            .includes(msg.senderName.toLowerCase());

          const handleAvatarClick = () => {
            if (!onInspectUser) return;
            const author = registeredUsers.find(
              (u) =>
                u.id.toLowerCase() === msg.senderId.toLowerCase() ||
                u.username.toLowerCase() === msg.senderName.toLowerCase()
            ) || {
              id: msg.senderId,
              username: msg.senderName,
              avatarColor: msg.senderAvatarColor || '#0A84FF',
              avatarUrl: msg.senderAvatarUrl,
              classBadge: 'Class 10',
              status: 'Online',
              joinedAt: msg.createdAt,
            };
            onInspectUser(author);
          };

          if (isBlocked && !isMine) {
            return (
              <div key={msg.id || index} className="flex flex-col items-start space-y-1">
                <div className="text-[11px] text-[#F5F5F7]/50 italic py-1.5 px-3 rounded-full bg-white/5 border border-white/10 flex items-center gap-2">
                  <span>Message hidden (blocked user: {msg.senderName})</span>
                  <button
                    onClick={handleAvatarClick}
                    className="text-[#64D2FF] hover:underline font-normal cursor-pointer"
                  >
                    View
                  </button>
                </div>
              </div>
            );
          }

          const canDelete = Boolean(
            onDeleteMessage && (isMine || isCreator(currentUser.username))
          );
          const showActionBar = activeActionMsgId === msg.id || hoveredMsgId === msg.id;

          return (
            <motion.div
              key={msg.id || index}
              initial={{ opacity: 0, y: 8, x: isMine ? 12 : -12 }}
              animate={{ opacity: 1, y: 0, x: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onMouseEnter={() => setHoveredMsgId(msg.id)}
              onMouseLeave={() => setHoveredMsgId((prev) => (prev === msg.id ? null : prev))}
              className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} space-y-1`}
            >
              {/* Sender name for others when grouped */}
              {!isMine && showAvatar && (
                <div className="flex items-center gap-2 pl-1 mb-0.5">
                  <div
                    onClick={handleAvatarClick}
                    title={`View ${msg.senderName}'s Profile`}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white select-none overflow-hidden shrink-0 cursor-pointer glass-avatar-ring hover:scale-105 transition-transform"
                    style={{ backgroundColor: msg.senderAvatarColor || '#0A84FF' }}
                  >
                    {msg.senderAvatarUrl ? (
                      <img src={msg.senderAvatarUrl} alt={msg.senderName} className="w-full h-full object-cover" />
                    ) : (
                      msg.senderName.slice(0, 1)
                    )}
                  </div>
                  <span
                    onClick={handleAvatarClick}
                    className="text-xs font-medium text-[#F5F5F7]/75 hover:text-[#F5F5F7] cursor-pointer transition-colors"
                  >
                    {msg.senderName}
                  </span>
                  {msgAuthorIsCreator && <CreatorBadge size="sm" />}
                </div>
              )}

              <div
                className={`relative flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                } max-w-[88%] sm:max-w-[78%] md:max-w-md`}
              >
                {/* Floating Instagram-style Reaction + Copy + Delete Bar */}
                <div
                  className={`absolute -top-10 z-30 ${
                    isMine ? 'right-0' : 'left-0'
                  } ${showActionBar ? 'pointer-events-auto' : 'pointer-events-none'}`}
                >
                  <MessageActionBar
                    message={msg}
                    currentUsername={currentUser.username}
                    isMine={isMine}
                    canDelete={canDelete}
                    isCopied={copiedMsgId === msg.id}
                    visible={showActionBar}
                    onReact={(emoji) => onToggleReaction?.(msg.id, emoji)}
                    onCopy={() => handleCopyMessage(msg)}
                    onDelete={() => onDeleteMessage?.(msg.id)}
                    onClose={() => {
                      setActiveActionMsgId(null);
                      setHoveredMsgId(null);
                    }}
                  />
                </div>

                {/* Message Bubble or Standalone Sticker */}
                {msg.sticker && !msg.text ? (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBubbleClick(msg.id);
                    }}
                    className={`relative flex flex-col cursor-pointer select-none ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <MessageAttachment message={msg} isMine={isMine} />
                    <AnimatePresence>
                      {heartBurstMsgId === msg.id && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.4 }}
                          animate={{ opacity: 1, scale: 1.35 }}
                          exit={{ opacity: 0, scale: 1.8 }}
                          transition={{ duration: 0.45 }}
                          className="absolute inset-0 flex items-center justify-center text-4xl pointer-events-none drop-shadow-[0_4px_16px_rgba(255,55,95,0.75)]"
                        >
                          ❤️
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <div className="flex items-center gap-1 mt-1 px-1.5 text-[11px] text-[#F5F5F7]/60">
                      <span>{formattedTime}</span>
                      {isMine && <CheckCheck className="w-3 h-3 text-[#64D2FF]" />}
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBubbleClick(msg.id);
                    }}
                    className={`relative w-full px-3.5 sm:px-4 py-2.5 break-words cursor-pointer transition-transform active:scale-[0.985] ${
                      isMine ? 'bubble-mine' : 'bubble-other'
                    }`}
                  >
                    <MessageAttachment message={msg} isMine={isMine} />

                    {msg.text && (
                      <p className="text-[15px] font-normal leading-relaxed whitespace-pre-wrap select-text">
                        {msg.text}
                      </p>
                    )}

                    <AnimatePresence>
                      {heartBurstMsgId === msg.id && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.4 }}
                          animate={{ opacity: 1, scale: 1.35 }}
                          exit={{ opacity: 0, scale: 1.8 }}
                          transition={{ duration: 0.45 }}
                          className="absolute inset-0 flex items-center justify-center text-4xl pointer-events-none drop-shadow-[0_4px_16px_rgba(255,55,95,0.75)]"
                        >
                          ❤️
                        </motion.span>
                      )}
                    </AnimatePresence>

                    <div
                      className={`flex items-center justify-end gap-1 mt-1 text-[11px] ${
                        isMine ? 'text-white/70' : 'text-[#F5F5F7]/60'
                      }`}
                    >
                      <span>{formattedTime}</span>
                      {isMine && <CheckCheck className="w-3.5 h-3.5 text-white/80" />}
                    </div>
                  </div>
                )}

                <ReactionPills
                  reactions={msg.reactions}
                  currentUsername={currentUser.username}
                  isMine={isMine}
                  onToggleReaction={(emoji) => onToggleReaction?.(msg.id, emoji)}
                />
              </div>
            </motion.div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Upload Error Notice */}
      {uploadError && (
        <div className="px-4 sm:px-6 pb-2">
          <div className="px-3.5 py-2.5 rounded-[16px] bg-[#FF453A]/15 backdrop-blur-md border border-[#FF453A]/35 text-[#FFD2CF] text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-[#FF6961] shrink-0" />
              <span className="truncate">{uploadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="p-1 text-[#FFD2CF]/80 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Image Upload Staging Preview */}
      {selectedImagePreview && selectedFile && (
        <div className="px-4 sm:px-6 pb-2">
          <div className="p-2.5 rounded-[18px] glass-panel flex items-center justify-between gap-3 text-xs text-[#F5F5F7]">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={selectedImagePreview}
                alt="Upload preview"
                className="w-10 h-10 object-cover rounded-[12px] border border-white/20 shrink-0"
              />
              <span className="font-medium text-xs text-[#F5F5F7] truncate">{selectedFile.name}</span>
            </div>
            <button
              type="button"
              onClick={clearSelectedFile}
              className="px-3 py-1 rounded-full glass-btn-ghost cursor-pointer text-xs shrink-0"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* 4. Spam Ban Error Notice */}
      {isMuted && (
        <div className="px-4 sm:px-6 pb-2">
          <div className="px-4 py-3 rounded-[18px] bg-[#FF453A]/18 backdrop-blur-md border border-[#FF453A]/40 text-[#FFD2CF] text-xs font-medium flex items-center justify-between animate-pulse shadow-lg">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF6961] shrink-0" />
              <span>Spam detected. Muted for 60s.</span>
            </div>
            <span className="font-mono text-white font-semibold tabular-nums">
              {muteRemainingSeconds}s remaining
            </span>
          </div>
        </div>
      )}

      {/* Floating Glass Pill Input Bar (56px height) */}
      <div className="px-2.5 sm:px-4 pb-2.5 sm:pb-4 pt-1.5 shrink-0">
        <form
          onSubmit={handleSend}
          className={`relative flex items-center gap-1.5 sm:gap-2 h-14 px-2 glass-input-shell transition-all ${
            isMuted ? 'border-[#FF453A]/45 opacity-65' : ''
          }`}
        >
          {showStickerPicker && (
            <StickerPicker
              onSelectSticker={handleSendSticker}
              onClose={() => setShowStickerPicker(false)}
            />
          )}

          {/* Ghost Glass Sticker Picker Button */}
          <button
            type="button"
            disabled={isMuted}
            onClick={() => setShowStickerPicker((prev) => !prev)}
            title="Send sticker"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none ${
              showStickerPicker
                ? 'text-[#64D2FF] bg-white/14 border border-white/22'
                : 'glass-btn-ghost'
            }`}
          >
            <Smile className="w-[18px] h-[18px]" />
          </button>

          {/* Ghost Glass Paperclip Button for image upload only */}
          <button
            type="button"
            disabled={isMuted || isUploadingFile}
            onClick={() => fileInputRef.current?.click()}
            title="Upload image"
            className="w-9 h-9 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none"
          >
            {isUploadingFile ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin text-[#64D2FF]" />
            ) : (
              <Paperclip className="w-[18px] h-[18px]" />
            )}
          </button>

          {/* Text Input */}
          <input
            type="text"
            disabled={isMuted}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isMuted
                ? `Muted for ${muteRemainingSeconds}s...`
                : 'Broadcast to Class 10...'
            }
            className="flex-1 bg-transparent px-2 py-2 text-[15px] text-[#F5F5F7] placeholder:text-[#F5F5F7]/45 focus:outline-hidden disabled:cursor-not-allowed min-w-0"
          />

          {/* 36px Circular Accent Gradient Send Button */}
          <button
            type="submit"
            disabled={isMuted || isUploadingFile || (!inputText.trim() && !selectedFile)}
            className="w-9 h-9 rounded-full glass-btn-primary active:scale-90 transition-transform cursor-pointer disabled:opacity-40 disabled:pointer-events-none shrink-0 flex items-center justify-center"
            aria-label="Send message"
          >
            {isUploadingFile ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
