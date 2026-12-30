import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Paperclip, Send, ArrowLeft, CheckCheck, Loader2, AlertCircle, Shield, Smile, X, FileText, Film } from 'lucide-react';
import { ChatMessage, ChatAttachment, MediaMessageType, DirectConversation, UserProfile, isCreator } from '../types';
import { CreatorBadge } from './CreatorBadge';
import { StickerPicker } from './StickerPicker';
import { MessageAttachment } from './MessageAttachment';
import { MessageActionBar, ReactionPills, MessageReadInfoModal, getMessageReaders } from './MessageActions';
import { uploadChatMedia, detectMediaType, formatFileSize, getChatMediaUrl, MAX_CHAT_MEDIA_BYTES } from '../lib/appwrite';

interface DirectChatRoomProps {
  conversation: DirectConversation;
  currentUser: UserProfile;
  messages: ChatMessage[];
  onSendMessage: (text: string, attachment?: ChatAttachment) => void;
  onDeleteMessage?: (messageId: string) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onMarkRead?: (messageIds: string[]) => void;
  onBack?: () => void;
  isParticipantOnline?: boolean;
  registeredUsers?: UserProfile[];
  onInspectUser?: (user: UserProfile) => void;
}

export const DirectChatRoom: React.FC<DirectChatRoomProps> = ({
  conversation,
  currentUser,
  messages,
  onSendMessage,
  onDeleteMessage,
  onToggleReaction,
  onMarkRead,
  onBack,
  isParticipantOnline,
  registeredUsers = [],
  onInspectUser,
}) => {
  const [inputText, setInputText] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedMediaType, setSelectedMediaType] = useState<MediaMessageType | null>(null);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [showStickerPicker, setShowStickerPicker] = useState(false);

  // Message actions & Instagram-style reactions (long-press trigger)
  const [hoveredMsgId, setHoveredMsgId] = useState<string | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [pressingMsgId, setPressingMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [heartBurstMsgId, setHeartBurstMsgId] = useState<string | null>(null);
  const [infoMsgId, setInfoMsgId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pressStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);
  const markedReadRef = useRef<Set<string>>(new Set());

  // Rate Limiting / Spam Ban State
  const [isMuted, setIsMuted] = useState(false);
  const [muteRemainingSeconds, setMuteRemainingSeconds] = useState(0);
  const recentSentTimestampsRef = useRef<number[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Reset tracked read set when switching conversations
  useEffect(() => {
    markedReadRef.current = new Set();
  }, [conversation.id]);

  // Mark unread messages from the other participant as read automatically when visible
  useEffect(() => {
    if (!onMarkRead || messages.length === 0) return;
    const userKey = currentUser.username.trim().toLowerCase();

    const flushUnread = () => {
      if (document.visibilityState !== 'visible') return;
      const toMark: string[] = [];
      for (const m of messages) {
        if (!m.id || m.id.startsWith('msg-dm-')) continue;
        const isMineMsg =
          m.senderId === currentUser.id ||
          m.senderName.trim().toLowerCase() === userKey;
        if (isMineMsg) continue;
        if (m.readBy && m.readBy[userKey]) continue;
        if (markedReadRef.current.has(m.id)) continue;
        markedReadRef.current.add(m.id);
        toMark.push(m.id);
      }
      if (toMark.length > 0) {
        onMarkRead(toMark);
      }
    };

    flushUnread();
    document.addEventListener('visibilitychange', flushUnread);
    return () => {
      document.removeEventListener('visibilitychange', flushUnread);
    };
  }, [messages, conversation.id, currentUser.id, currentUser.username, onMarkRead]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Revoke any active preview object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (selectedImagePreview) {
        URL.revokeObjectURL(selectedImagePreview);
      }
    };
  }, [selectedImagePreview]);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartPosRef.current = null;
    setPressingMsgId(null);
  };

  const handleMessagePointerDown = (
    e: React.PointerEvent,
    msgId: string
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearLongPress();
    longPressFiredRef.current = false;
    pressStartPosRef.current = { x: e.clientX, y: e.clientY };
    setPressingMsgId(msgId);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      setPressingMsgId(null);
      setActiveActionMsgId(msgId);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(15);
        } catch {
          // Ignore vibrate errors on restricted devices
        }
      }
    }, 450);
  };

  const handleMessagePointerMove = (e: React.PointerEvent) => {
    if (!pressStartPosRef.current || !longPressTimerRef.current) return;
    const dx = Math.abs(e.clientX - pressStartPosRef.current.x);
    const dy = Math.abs(e.clientY - pressStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPress();
    }
  };

  const handleCopyMessage = (msg: ChatMessage) => {
    const mediaUrl = msg.fileId ? getChatMediaUrl(msg.fileId) : '';
    const content = msg.text || msg.sticker || mediaUrl || msg.imageUrl || msg.attachmentUrl || msg.fileName || '';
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
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.id === msgId && now - lastTapRef.current.time < 280) {
      lastTapRef.current = null;
      setActiveActionMsgId(null);
      triggerHeartBurst(msgId);
      return;
    }
    lastTapRef.current = { id: msgId, time: now };
    if (activeActionMsgId) {
      setActiveActionMsgId(null);
    }
  };

  const lastMsgIdRef = useRef<string | null>(null);
  useEffect(() => {
    lastMsgIdRef.current = null;
  }, [conversation.id]);

  useEffect(() => {
    const newestId = messages.length > 0 ? messages[messages.length - 1].id : null;
    if (newestId && newestId !== lastMsgIdRef.current) {
      messagesEndRef.current?.scrollIntoView({
        behavior: lastMsgIdRef.current !== null ? 'smooth' : 'auto',
      });
      lastMsgIdRef.current = newestId;
    } else if (!newestId) {
      lastMsgIdRef.current = null;
    }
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

  const showUploadToast = (msg: string) => {
    setToastError(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastError(null);
    }, 3500);
  };

  // Handle Image, Video & File Selection (max 20 MB)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    if (file.size > MAX_CHAT_MEDIA_BYTES) {
      setUploadError('File is too large. Maximum size is 20 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (selectedImagePreview) {
      URL.revokeObjectURL(selectedImagePreview);
    }

    const mediaType = detectMediaType(file);
    setSelectedFile(file);
    setSelectedMediaType(mediaType);
    setUploadProgress(0);
    setSelectedImagePreview(
      mediaType === 'image' || mediaType === 'video' ? URL.createObjectURL(file) : null
    );

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const clearSelectedFile = () => {
    if (selectedImagePreview) {
      URL.revokeObjectURL(selectedImagePreview);
    }
    setSelectedFile(null);
    setSelectedMediaType(null);
    setSelectedImagePreview(null);
    setUploadProgress(0);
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMuted || isUploadingFile) return;

    const trimmed = inputText.trim();
    if (!trimmed && !selectedFile) return;

    if (!checkRateLimit()) return;

    let attachment: ChatAttachment | undefined = undefined;

    if (selectedFile) {
      const mediaType: MediaMessageType = selectedMediaType || detectMediaType(selectedFile);
      setIsUploadingFile(true);
      setUploadProgress(0);
      setUploadError(null);
      try {
        const uploaded = await uploadChatMedia(selectedFile, (pct) => {
          setUploadProgress(pct);
        });
        attachment = {
          type: mediaType,
          fileId: uploaded.$id,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          mimeType: selectedFile.type || 'application/octet-stream',
          attachmentType: mediaType,
          attachmentName: selectedFile.name,
        };
      } catch (err: any) {
        console.error('Upload failed:', err?.message || 'Storage error');
        showUploadToast('Upload failed — try again.');
        setIsUploadingFile(false);
        setUploadProgress(0);
        return;
      } finally {
        setIsUploadingFile(false);
      }
      clearSelectedFile();
    }

    onSendMessage(trimmed, attachment);
    setInputText('');
  };

  const initials = conversation.participantName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  const recipientIsCreator = isCreator(conversation.participantName);
  const isOnline = isParticipantOnline ?? (conversation.status === 'Online');

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F5F5F7] relative overflow-hidden">
      {/* Upload Failure Toast */}
      <AnimatePresence>
        {toastError && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.94, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -12, scale: 0.95, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            role="status"
            className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#2A1216]/92 backdrop-blur-xl border border-[#FF453A]/45 text-[#FFD2CF] text-xs font-medium flex items-center gap-2 shadow-[0_12px_32px_rgba(0,0,0,0.45)] whitespace-nowrap"
          >
            <AlertCircle className="w-4 h-4 text-[#FF6961] shrink-0" />
            <span>{toastError}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden File Input for Images, Videos & Files (max 20 MB) */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.json,.mp4,.webm,.mov"
        className="hidden"
      />

      {/* 64px Glass Header */}
      <header className="h-14 sm:h-16 px-3 sm:px-5 shrink-0 glass-header flex items-center justify-between gap-2 z-10 select-none">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title="Back to Chats"
              aria-label="Back to chats"
              className="w-9 h-9 -ml-1 rounded-full glass-btn-ghost flex items-center justify-center md:hidden cursor-pointer shrink-0 relative z-20"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
          )}

          <div
            className="relative cursor-pointer group/av shrink-0"
            onClick={() => {
              const participant = registeredUsers.find(
                (u) =>
                  u.id.toLowerCase() === conversation.participantId.toLowerCase() ||
                  u.username.toLowerCase() === conversation.participantName.toLowerCase()
              ) || {
                id: conversation.participantId,
                username: conversation.participantName,
                avatarColor: conversation.avatarColor || '#0A84FF',
                avatarUrl: conversation.avatarUrl,
                classBadge: 'Class 10',
                status: isOnline ? 'Online' : 'Offline',
                joinedAt: new Date().toISOString(),
              };
              onInspectUser?.(participant);
            }}
            title="Click to view profile card"
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-sm text-white overflow-hidden glass-avatar-ring group-hover/av:scale-105 transition-transform"
              style={{ backgroundColor: conversation.avatarColor || '#0A84FF' }}
            >
              {conversation.avatarUrl ? (
                <img
                  src={conversation.avatarUrl}
                  alt={conversation.participantName}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            {isOnline ? (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full online-glow border-2 border-[#161622]"
                title="Online now"
              />
            ) : (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-white/35 border-2 border-[#161622]"
                title="Offline"
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate">
                {conversation.participantName}
              </h2>
              {recipientIsCreator ? (
                <CreatorBadge size="sm" />
              ) : (
                <span className="text-[10px] uppercase font-semibold tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-[#64D2FF] border border-white/15 shrink-0">
                  N10
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#F5F5F7]/65">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOnline ? 'online-glow' : 'bg-white/35'
                }`}
              />
              <span>{isOnline ? 'Active in Class 10' : 'Offline'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-[#F5F5F7]/65 shrink-0">
          <Shield className="w-3.5 h-3.5 text-[#64D2FF]" />
          <span className="hidden sm:inline">Direct Encrypted</span>
        </div>
      </header>

      {/* Messages */}
      <div
        onClick={() => setActiveActionMsgId(null)}
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 sm:py-5 space-y-3"
      >
        <div className="flex items-center justify-center my-3">
          <span className="px-3.5 py-1 rounded-full text-[11px] font-medium text-[#F5F5F7]/65 glass-pill select-none">
            Direct Line · {conversation.participantName}
          </span>
        </div>

        {messages.map((msg, index) => {
          const isMine = msg.senderId === currentUser.id || msg.senderName === currentUser.username;
          const parsedDate = new Date(msg.createdAt);
          const formattedTime = !isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })
            : '';

          const canDelete = Boolean(
            onDeleteMessage && (isMine || isCreator(currentUser.username))
          );
          const showActionBar = activeActionMsgId === msg.id || hoveredMsgId === msg.id;
          const readers = getMessageReaders(msg, registeredUsers);
          const isPressing = pressingMsgId === msg.id;
          const isSeen = readers.length > 0;

          return (
            <motion.div
              key={msg.id || index}
              initial={{ opacity: 0, y: 12, scale: 0.92, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              transition={{ type: 'spring', stiffness: 400, damping: 28, mass: 0.8 }}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setHoveredMsgId(msg.id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') {
                  setHoveredMsgId((prev) => (prev === msg.id ? null : prev));
                }
                clearLongPress();
              }}
              className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} space-y-1`}
            >
              <div
                className={`relative flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                } max-w-[88%] sm:max-w-[78%] md:max-w-md`}
              >
                {/* Floating Instagram-style Reaction + Info + Copy + Delete Bar */}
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
                    onShowInfo={() => setInfoMsgId(msg.id)}
                    onClose={() => {
                      setActiveActionMsgId(null);
                      setHoveredMsgId(null);
                    }}
                  />
                </div>

                {msg.sticker && !msg.text ? (
                  <div
                    onPointerDown={(e) => handleMessagePointerDown(e, msg.id)}
                    onPointerMove={handleMessagePointerMove}
                    onPointerUp={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBubbleClick(msg.id);
                    }}
                    className={`relative flex flex-col cursor-pointer select-none transition-transform duration-200 ${
                      isMine ? 'items-end' : 'items-start'
                    } ${isPressing || activeActionMsgId === msg.id ? 'scale-[1.04]' : ''}`}
                  >
                    <MessageAttachment message={msg} isMine={isMine} />
                    <AnimatePresence>
                      {heartBurstMsgId === msg.id && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.25, rotate: -14 }}
                          animate={{ opacity: 1, scale: 1.45, rotate: 0 }}
                          exit={{ opacity: 0, scale: 2, y: -14 }}
                          transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                          className="absolute inset-0 flex items-center justify-center text-4xl pointer-events-none drop-shadow-[0_6px_22px_rgba(255,55,95,0.85)]"
                        >
                          ❤️
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <div className="flex items-center gap-1.5 mt-1 px-1.5 text-[11px] text-[#F5F5F7]/60">
                      <span>{formattedTime}</span>
                      {isMine && (
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInfoMsgId(msg.id);
                          }}
                          className="inline-flex items-center gap-1 hover:text-[#64D2FF] transition-colors cursor-pointer"
                          title="View read status"
                        >
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${
                              isSeen ? 'text-[#64D2FF]' : 'text-white/45'
                            }`}
                          />
                          {isSeen && (
                            <span className="text-[10px] font-medium text-[#64D2FF]">
                              Seen
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    onPointerDown={(e) => handleMessagePointerDown(e, msg.id)}
                    onPointerMove={handleMessagePointerMove}
                    onPointerUp={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBubbleClick(msg.id);
                    }}
                    className={`relative w-full px-3.5 sm:px-4 py-2.5 break-words cursor-pointer select-none ${
                      isMine ? 'bubble-mine' : 'bubble-other'
                    } ${isPressing || activeActionMsgId === msg.id ? 'bubble-holding' : ''}`}
                  >
                    <MessageAttachment message={msg} isMine={isMine} />

                    {msg.text && (
                      <p className="text-[15px] font-normal leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    )}

                    <AnimatePresence>
                      {heartBurstMsgId === msg.id && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.25, rotate: -14 }}
                          animate={{ opacity: 1, scale: 1.45, rotate: 0 }}
                          exit={{ opacity: 0, scale: 2, y: -14 }}
                          transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                          className="absolute inset-0 flex items-center justify-center text-4xl pointer-events-none drop-shadow-[0_6px_22px_rgba(255,55,95,0.85)]"
                        >
                          ❤️
                        </motion.span>
                      )}
                    </AnimatePresence>

                    <div
                      className={`flex items-center justify-end gap-1.5 mt-1 text-[11px] ${
                        isMine ? 'text-white/75' : 'text-[#F5F5F7]/60'
                      }`}
                    >
                      <span>{formattedTime}</span>
                      {isMine && (
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInfoMsgId(msg.id);
                          }}
                          className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                          title="View read status"
                        >
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${
                              isSeen ? 'text-[#64D2FF]' : 'text-white/55'
                            }`}
                          />
                          {isSeen && (
                            <span className="text-[10px] font-medium text-white/95">
                              Seen
                            </span>
                          )}
                        </button>
                      )}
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

      {/* Read Receipts Info Modal */}
      <MessageReadInfoModal
        message={infoMsgId ? messages.find((m) => m.id === infoMsgId) || null : null}
        registeredUsers={registeredUsers}
        isDirectChat
        directRecipientName={conversation.participantName}
        onClose={() => setInfoMsgId(null)}
      />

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

      {/* Media Upload Preview bar + Progress Bar */}
      <AnimatePresence>
        {selectedFile && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="px-4 sm:px-6 pb-2"
          >
            <div className="p-2.5 rounded-[18px] glass-panel space-y-2 text-xs text-[#F5F5F7]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedMediaType === 'image' && selectedImagePreview ? (
                    <img
                      src={selectedImagePreview}
                      alt="Upload preview"
                      className="w-10 h-10 object-cover rounded-[12px] border border-white/20 shrink-0"
                    />
                  ) : selectedMediaType === 'video' && selectedImagePreview ? (
                    <div className="relative w-10 h-10 rounded-[12px] overflow-hidden border border-white/20 bg-black shrink-0 flex items-center justify-center">
                      <video
                        src={selectedImagePreview}
                        className="w-full h-full object-cover opacity-80"
                        muted
                      />
                      <Film className="w-4 h-4 text-white absolute drop-shadow" />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-[12px] bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-[#64D2FF]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-xs text-[#F5F5F7] truncate">{selectedFile.name}</p>
                    <p className="text-[11px] text-[#F5F5F7]/60 tabular-nums">
                      {formatFileSize(selectedFile.size)}
                      {isUploadingFile ? ` · Uploading ${uploadProgress}%` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isUploadingFile}
                  onClick={clearSelectedFile}
                  className="px-3 py-1 rounded-full glass-btn-ghost cursor-pointer text-xs shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                >
                  Cancel
                </button>
              </div>
              {isUploadingFile && (
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(6, uploadProgress)}%` }}
                    transition={{ ease: 'easeOut', duration: 0.2 }}
                    className="h-full rounded-full bg-gradient-to-r from-[#64D2FF] via-[#0A84FF] to-[#5E5CE6]"
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spam Ban Error Notice */}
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
      <div className="px-2.5 sm:px-4 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:pb-3.5 pt-1.5 shrink-0">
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

          {/* Ghost Glass Attachment Button for images, videos & files */}
          <button
            type="button"
            disabled={isMuted || isUploadingFile}
            onClick={() => fileInputRef.current?.click()}
            title="Attach image, video, or file"
            aria-label="Attach image, video, or file"
            className="w-9 h-9 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none"
          >
            {isUploadingFile ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin text-[#64D2FF]" />
            ) : (
              <Paperclip className="w-[18px] h-[18px]" />
            )}
          </button>

          <input
            type="text"
            disabled={isMuted}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isMuted
                ? `Muted for ${muteRemainingSeconds}s...`
                : `Message ${conversation.participantName}...`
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
