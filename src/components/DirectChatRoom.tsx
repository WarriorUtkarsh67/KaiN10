import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Paperclip,
  Send,
  ArrowLeft,
  CheckCheck,
  Loader2,
  AlertCircle,
  Smile,
  X,
  FileText,
  Film,
  Mic,
  Search,
  MoreVertical,
  Pin,
  Star,
  Clock,
  Image as ImageIcon,
  VolumeX,
  Volume2,
  Palette,
  Users,
  Reply,
  Pencil,
  Forward,
  EyeOff,
  Eye,
} from 'lucide-react';
import { useBackHandler } from '../utils/backHistory';
import {
  ChatMessage,
  ChatAttachment,
  MediaMessageType,
  DirectConversation,
  UserProfile,
  CHAT_WALLPAPERS,
  isCreator,
} from '../types';
import { CreatorBadge } from './CreatorBadge';
import {
  AppPreferences,
  loadAppPreferences,
  isChatHidden as checkChatHidden,
  setChatHidden,
} from '../utils/preferences';
import { StickerPicker } from './StickerPicker';
import { MessageAttachment } from './MessageAttachment';
import { VoiceNoteRecorder } from './VoiceNoteRecorder';
import {
  MessageActionBar,
  ReactionPills,
  MessageReadInfoModal,
  getMessageReaders,
} from './MessageActions';
import {
  GroupInfoModal,
  ForwardMessageModal,
  ChatMediaGalleryModal,
  StarredMessagesModal,
} from './ChatModals';
import {
  uploadChatMedia,
  detectMediaType,
  formatFileSize,
  getChatMediaUrl,
  MAX_CHAT_MEDIA_BYTES,
  logMediaUploadError,
} from '../lib/appwrite';
import {
  editDirectMessage,
  toggleStarDirectMessage,
  setChatPinnedMessage,
  setChatDisappearingMode,
  setChatTypingStatus,
  updateGroupChatDetails,
  addGroupMember,
  removeGroupMember,
} from '../firebase';

interface DirectChatRoomProps {
  conversation: DirectConversation;
  allConversations?: DirectConversation[];
  currentUser: UserProfile;
  messages: ChatMessage[];
  onSendMessage: (text: string, attachment?: ChatAttachment) => void;
  onForwardMessage?: (targetChatId: string, msg: ChatMessage) => void;
  onDeleteMessage?: (messageId: string) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onMarkRead?: (messageIds: string[]) => void;
  onBack?: () => void;
  onJumpToPost?: (postId: string) => void;
  onHideChat?: (chatId: string, hidden: boolean) => void;
  isParticipantOnline?: boolean;
  registeredUsers?: UserProfile[];
  onInspectUser?: (user: UserProfile) => void;
}

export const DirectChatRoom: React.FC<DirectChatRoomProps> = ({
  conversation,
  allConversations = [],
  currentUser,
  messages,
  onSendMessage,
  onForwardMessage,
  onDeleteMessage,
  onToggleReaction,
  onMarkRead,
  onBack,
  onJumpToPost,
  onHideChat,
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
  const [toastMsg, setToastMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [showStickerPicker, setShowStickerPicker] = useState(false);

  // WhatsApp & Instagram extras
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mediaGalleryOpen, setMediaGalleryOpen] = useState(false);
  const [starredOpen, setStarredOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [wallpaperPickerOpen, setWallpaperPickerOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  useBackHandler(showStickerPicker, () => setShowStickerPicker(false));
  useBackHandler(searchOpen, () => {
    setSearchOpen(false);
    setSearchTerm('');
  });
  useBackHandler(menuOpen, () => setMenuOpen(false));
  useBackHandler(mediaGalleryOpen, () => setMediaGalleryOpen(false));
  useBackHandler(starredOpen, () => setStarredOpen(false));
  useBackHandler(groupInfoOpen, () => setGroupInfoOpen(false));
  useBackHandler(wallpaperPickerOpen, () => setWallpaperPickerOpen(false));
  useBackHandler(Boolean(forwardMsg), () => setForwardMsg(null));

  const [appPrefs, setAppPrefs] = useState<AppPreferences>(() => loadAppPreferences());

  useEffect(() => {
    const handlePrefs = (ev: Event) => {
      const detail = (ev as CustomEvent<AppPreferences>).detail;
      setAppPrefs(detail || loadAppPreferences());
    };
    window.addEventListener('kai-prefs-changed', handlePrefs);
    return () => window.removeEventListener('kai-prefs-changed', handlePrefs);
  }, []);

  const [wallpaperId, setWallpaperId] = useState<string>(() => {
    try {
      return localStorage.getItem(`kai_wall_${conversation.id}`) || loadAppPreferences().defaultWallpaperId || 'default';
    } catch {
      return 'default';
    }
  });
  const [isChatMuted, setIsChatMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`kai_mute_${conversation.id}`) === '1';
    } catch {
      return false;
    }
  });
  const [isHidden, setIsHidden] = useState<boolean>(() => checkChatHidden(conversation.id));

  useEffect(() => {
    const syncHidden = () => setIsHidden(checkChatHidden(conversation.id));
    window.addEventListener('kai-hidden-chats-changed', syncHidden);
    return () => window.removeEventListener('kai-hidden-chats-changed', syncHidden);
  }, [conversation.id]);

  // Reload per-chat local preferences when switching conversations or global prefs change
  useEffect(() => {
    try {
      setWallpaperId(localStorage.getItem(`kai_wall_${conversation.id}`) || appPrefs.defaultWallpaperId || 'default');
      setIsChatMuted(localStorage.getItem(`kai_mute_${conversation.id}`) === '1');
    } catch {}
    setIsHidden(checkChatHidden(conversation.id));
    setReplyingTo(null);
    setEditingMsg(null);
    setSearchOpen(false);
    setSearchTerm('');
    setMenuOpen(false);
    setRecordingVoice(false);
  }, [conversation.id, appPrefs.defaultWallpaperId]);

  // Typing indicator broadcast (debounced >= 1.5s)
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingPingRef = useRef<number>(0);

  const notifyTyping = (text: string) => {
    if (!appPrefs.typingIndicators) return;
    const now = Date.now();
    if (!text.trim()) {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      setChatTypingStatus(conversation.id, currentUser.username, false);
      return;
    }
    if (now - lastTypingPingRef.current > 2000) {
      lastTypingPingRef.current = now;
      setChatTypingStatus(conversation.id, currentUser.username, true);
    }
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      setChatTypingStatus(conversation.id, currentUser.username, false);
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      setChatTypingStatus(conversation.id, currentUser.username, false);
    };
  }, [conversation.id, currentUser.username]);

  // Compute active typing peers (within last 8s)
  const activeTypers = Object.entries(conversation.typingBy || {})
    .filter(([k, ts]) => {
      if (k.toLowerCase() === currentUser.username.toLowerCase()) return false;
      if (k.toLowerCase() === currentUser.id.toLowerCase()) return false;
      const ms = new Date(String(ts)).getTime();
      return !isNaN(ms) && Date.now() - ms < 8000;
    })
    .map(([k]) => k);

  // Message actions & Instagram-style reactions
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

  // Rate Limiting
  const [isMuted, setIsMuted] = useState(false);
  const [muteRemainingSeconds, setMuteRemainingSeconds] = useState(0);
  const recentSentTimestampsRef = useRef<number[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // WhatsApp-style swipe-right-to-reply gesture state
  const SWIPE_REPLY_TRIGGER = 54;
  const [swipeMsgId, setSwipeMsgId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const swipeStateRef = useRef<{
    msgId: string;
    msg: ChatMessage;
    pointerId: number;
    startX: number;
    startY: number;
    lock: 'none' | 'h' | 'v';
    offset: number;
    vibrated: boolean;
  } | null>(null);
  const swipeFiredRef = useRef(false);

  useEffect(() => {
    markedReadRef.current = new Set();
  }, [conversation.id]);

  // Filter out expired disappearing messages
  const visibleMessages = messages.filter((m) => {
    if (m.expiresAt) {
      const expMs = new Date(m.expiresAt).getTime();
      if (!isNaN(expMs) && expMs <= Date.now()) return false;
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        (m.text || '').toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q) ||
        (m.senderName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Mark unread messages as read automatically (respects Read Receipts setting)
  useEffect(() => {
    if (!onMarkRead || !appPrefs.readReceipts || messages.length === 0) return;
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
    return () => document.removeEventListener('visibilitychange', flushUnread);
  }, [messages, conversation.id, currentUser.id, currentUser.username, onMarkRead, appPrefs.readReceipts]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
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

  const resetSwipe = () => {
    swipeStateRef.current = null;
    setSwipeMsgId(null);
    setSwipeOffset(0);
  };

  const triggerReplyForMessage = (msg: ChatMessage) => {
    setEditingMsg(null);
    setActiveActionMsgId(null);
    setReplyingTo(msg);
    window.setTimeout(() => textInputRef.current?.focus(), 40);
  };

  const handleMessagePointerDown = (e: React.PointerEvent, msg: ChatMessage) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearLongPress();
    longPressFiredRef.current = false;
    swipeFiredRef.current = false;
    pressStartPosRef.current = { x: e.clientX, y: e.clientY };
    swipeStateRef.current = {
      msgId: msg.id,
      msg,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lock: 'none',
      offset: 0,
      vibrated: false,
    };
    setPressingMsgId(msg.id);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      swipeStateRef.current = null;
      setPressingMsgId(null);
      setActiveActionMsgId(msg.id);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(15);
        } catch {}
      }
    }, 450);
  };

  const handleMessagePointerMove = (e: React.PointerEvent) => {
    const dx = e.clientX - (pressStartPosRef.current?.x ?? e.clientX);
    const dy = e.clientY - (pressStartPosRef.current?.y ?? e.clientY);

    if (pressStartPosRef.current && longPressTimerRef.current) {
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        clearLongPress();
      }
    }

    const st = swipeStateRef.current;
    if (!st || st.pointerId !== e.pointerId || st.lock === 'v') return;

    const sdx = e.clientX - st.startX;
    const sdy = e.clientY - st.startY;

    if (st.lock === 'none') {
      if (Math.abs(sdy) > 10 && Math.abs(sdy) >= Math.abs(sdx)) {
        st.lock = 'v';
        return;
      }
      if (sdx > 12 && sdx > Math.abs(sdy) * 1.2) {
        st.lock = 'h';
        clearLongPress();
        setSwipeMsgId(st.msgId);
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {}
      } else {
        return;
      }
    }

    const raw = Math.max(0, sdx);
    const damped = raw <= 68 ? raw : Math.min(86, 68 + (raw - 68) * 0.28);
    st.offset = damped;
    setSwipeOffset(damped);

    if (damped >= SWIPE_REPLY_TRIGGER && !st.vibrated) {
      st.vibrated = true;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(18);
        } catch {}
      }
    } else if (damped < SWIPE_REPLY_TRIGGER - 6 && st.vibrated) {
      st.vibrated = false;
    }
  };

  const handleMessagePointerEnd = (e: React.PointerEvent) => {
    clearLongPress();
    const st = swipeStateRef.current;
    if (st && st.pointerId === e.pointerId) {
      const shouldReply = st.lock === 'h' && st.offset >= SWIPE_REPLY_TRIGGER;
      const targetMsg = st.msg;
      if (st.lock === 'h' && st.offset > 8) {
        swipeFiredRef.current = true;
      }
      try {
        if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        }
      } catch {}
      resetSwipe();
      if (shouldReply) {
        triggerReplyForMessage(targetMsg);
      }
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
    window.setTimeout(() => setHeartBurstMsgId((prev) => (prev === msgId ? null : prev)), 650);
  };

  const handleBubbleClick = (msgId: string) => {
    if (swipeFiredRef.current) {
      swipeFiredRef.current = false;
      return;
    }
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
    if (activeActionMsgId) setActiveActionMsgId(null);
  };

  const jumpToMessage = (messageId: string) => {
    const el = msgRefs.current[messageId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => setHighlightedMsgId((p) => (p === messageId ? null : p)), 1500);
  };

  const lastMsgIdRef = useRef<string | null>(null);
  useEffect(() => {
    lastMsgIdRef.current = null;
  }, [conversation.id]);

  useEffect(() => {
    if (searchTerm.trim()) return;
    const newestId = messages.length > 0 ? messages[messages.length - 1].id : null;
    if (newestId && newestId !== lastMsgIdRef.current) {
      messagesEndRef.current?.scrollIntoView({
        behavior: lastMsgIdRef.current !== null ? 'smooth' : 'auto',
      });
      lastMsgIdRef.current = newestId;
    } else if (!newestId) {
      lastMsgIdRef.current = null;
    }
  }, [messages, searchTerm]);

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
    if (recent.length >= 4) {
      setIsMuted(true);
      setMuteRemainingSeconds(60);
      return false;
    }
    recentSentTimestampsRef.current = [...recent, now];
    return true;
  };

  const showToast = (text: string, isError = false) => {
    setToastMsg({ text, isError });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (file.size > MAX_CHAT_MEDIA_BYTES) {
      setUploadError('File is too large. Maximum size is 20 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
    const mediaType = detectMediaType(file);
    setSelectedFile(file);
    setSelectedMediaType(mediaType);
    setUploadProgress(0);
    setSelectedImagePreview(
      mediaType === 'image' || mediaType === 'video' ? URL.createObjectURL(file) : null
    );
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const clearSelectedFile = () => {
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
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
      expiresAt: conversation.disappearingHours
        ? new Date(Date.now() + conversation.disappearingHours * 3600000).toISOString()
        : undefined,
    });
  };

  const handleSendVoiceNote = async (file: File, durationSec: number) => {
    setRecordingVoice(false);
    setIsUploadingFile(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadChatMedia(file, (pct) => setUploadProgress(pct));
      onSendMessage('', {
        type: 'audio',
        fileId: uploaded.$id,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        duration: durationSec,
        attachmentType: 'audio',
        attachmentName: file.name,
        expiresAt: conversation.disappearingHours
          ? new Date(Date.now() + conversation.disappearingHours * 3600000).toISOString()
          : undefined,
      });
    } catch (err) {
      showToast(logMediaUploadError('voice-note', err), true);
    } finally {
      setIsUploadingFile(false);
      setUploadProgress(0);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMuted || isUploadingFile) return;

    const trimmed = inputText.trim();
    if (!trimmed && !selectedFile) return;

    // Inline Edit Mode
    if (editingMsg && !selectedFile) {
      try {
        await editDirectMessage(conversation.id, editingMsg.id, trimmed);
        showToast('Message edited');
      } catch {
        showToast('Could not edit message.', true);
      }
      setEditingMsg(null);
      setInputText('');
      setChatTypingStatus(conversation.id, currentUser.username, false);
      return;
    }

    if (!checkRateLimit()) return;

    let attachment: ChatAttachment | undefined = undefined;
    if (selectedFile) {
      const mediaType: MediaMessageType = selectedMediaType || detectMediaType(selectedFile);
      setIsUploadingFile(true);
      setUploadProgress(0);
      setUploadError(null);
      try {
        const uploaded = await uploadChatMedia(selectedFile, (pct) => setUploadProgress(pct));
        attachment = {
          type: mediaType,
          fileId: uploaded.$id,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          mimeType: selectedFile.type || 'application/octet-stream',
          attachmentType: mediaType === 'call' ? undefined : mediaType,
          attachmentName: selectedFile.name,
        };
      } catch (err) {
        showToast(logMediaUploadError('chat-media', err), true);
        setIsUploadingFile(false);
        setUploadProgress(0);
        return;
      } finally {
        setIsUploadingFile(false);
      }
      clearSelectedFile();
    }

    const extra: ChatAttachment = {
      ...attachment,
      ...(replyingTo
        ? {
            replyToId: replyingTo.id,
            replyToSender: replyingTo.senderName,
            replyToText:
              replyingTo.text ||
              replyingTo.sticker ||
              replyingTo.fileName ||
              (replyingTo.type === 'audio' ? 'Voice note' : 'Media'),
          }
        : {}),
      ...(conversation.disappearingHours
        ? {
            expiresAt: new Date(
              Date.now() + conversation.disappearingHours * 3600000
            ).toISOString(),
          }
        : {}),
    };

    onSendMessage(trimmed, Object.keys(extra).length > 0 ? extra : undefined);
    setInputText('');
    setReplyingTo(null);
    setChatTypingStatus(conversation.id, currentUser.username, false);
  };

  const initials = conversation.participantName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const recipientIsCreator = !conversation.isGroup && isCreator(conversation.participantName);
  const isOnline = !conversation.isGroup && (isParticipantOnline ?? (conversation.status === 'Online'));
  const currentWallpaper = CHAT_WALLPAPERS.find((w) => w.id === wallpaperId)?.style || '';
  const userKey = currentUser.username.trim().toLowerCase();

  const toggleMuteChat = () => {
    const next = !isChatMuted;
    setIsChatMuted(next);
    try {
      localStorage.setItem(`kai_mute_${conversation.id}`, next ? '1' : '0');
    } catch {}
    showToast(next ? 'Notifications muted for this chat' : 'Notifications unmuted');
  };

  const handleToggleHideChat = () => {
    const nextHidden = !isHidden;
    setChatHidden(conversation.id, nextHidden);
    setIsHidden(nextHidden);
    setMenuOpen(false);
    showToast(
      nextHidden
        ? conversation.isGroup
          ? 'Group moved to Hidden'
          : 'Chat moved to Hidden'
        : conversation.isGroup
        ? 'Group unhidden'
        : 'Chat unhidden'
    );
    onHideChat?.(conversation.id, nextHidden);
  };

  const selectWallpaper = (id: string) => {
    setWallpaperId(id);
    setWallpaperPickerOpen(false);
    try {
      localStorage.setItem(`kai_wall_${conversation.id}`, id);
    } catch {}
  };

  return (
    <div
      className="flex flex-col h-full w-full bg-transparent text-[#F5F5F7] relative overflow-hidden"
      style={currentWallpaper ? { backgroundImage: currentWallpaper } : undefined}
    >
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            className={`absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full backdrop-blur-xl border text-xs font-medium flex items-center gap-2 shadow-lg whitespace-nowrap ${
              toastMsg.isError
                ? 'bg-[#2A1216]/92 border-[#FF453A]/45 text-[#FFD2CF]'
                : 'bg-[#121626]/92 border-[#64D2FF]/40 text-white'
            }`}
          >
            {toastMsg.isError && <AlertCircle className="w-4 h-4 text-[#FF6961] shrink-0" />}
            <span>{toastMsg.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.json,.mp4,.webm,.mov,.mp3,.m4a"
        className="hidden"
      />

      {/* 64px Glass Header */}
      <header className="h-14 sm:h-16 px-2.5 sm:px-4 shrink-0 glass-header flex items-center justify-between gap-2 z-20 select-none relative">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to chats"
              className="w-9 h-9 -ml-1 rounded-full glass-btn-ghost flex items-center justify-center md:hidden cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </button>
          )}

          <div
            className="relative cursor-pointer group/av shrink-0"
            onClick={() => {
              if (conversation.isGroup) {
                setGroupInfoOpen(true);
                return;
              }
              const participant = registeredUsers.find(
                (u) =>
                  u.id.toLowerCase() === conversation.participantId.toLowerCase() ||
                  u.username.toLowerCase() === conversation.participantName.toLowerCase()
              ) || {
                id: conversation.participantId,
                username: conversation.participantName,
                avatarColor: conversation.avatarColor || '#0A84FF',
                avatarUrl: conversation.avatarUrl,
                classBadge: 'Member',
                status: isOnline ? 'Online' : 'Offline',
                joinedAt: new Date().toISOString(),
              };
              onInspectUser?.(participant);
            }}
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-sm text-white overflow-hidden glass-avatar-ring group-hover/av:scale-105 transition-transform"
              style={{ backgroundColor: conversation.avatarColor || '#0A84FF' }}
            >
              {conversation.isGroup ? (
                <Users className="w-5 h-5" />
              ) : conversation.avatarUrl ? (
                <img
                  src={conversation.avatarUrl}
                  alt={conversation.participantName}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            {!conversation.isGroup && (
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#161622] ${
                  isOnline ? 'online-glow' : 'bg-white/35'
                }`}
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] sm:text-[16px] font-semibold tracking-[-0.02em] text-[#F5F5F7] truncate">
                {conversation.participantName}
              </h2>
              {recipientIsCreator && <CreatorBadge size="sm" />}
              {isChatMuted && <VolumeX className="w-3.5 h-3.5 text-white/45 shrink-0" />}
              {(conversation.disappearingHours || 0) > 0 && (
                <Clock className="w-3.5 h-3.5 text-[#64D2FF] shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#F5F5F7]/65 truncate">
              {activeTypers.length > 0 ? (
                <span className="text-[#30D158] font-medium animate-pulse">
                  {activeTypers.join(', ')} typing...
                </span>
              ) : conversation.isGroup ? (
                <span>{conversation.participantIds?.length || 0} members</span>
              ) : (
                <>
                  <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'online-glow' : 'bg-white/35'}`} />
                  <span>{isOnline ? 'Online' : 'Offline'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Icons: Search, Menu */}
        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((s) => !s);
              if (searchOpen) setSearchTerm('');
            }}
            aria-label="Search messages"
            title="Search"
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center cursor-pointer ${
              searchOpen ? 'bg-white/15 text-[#64D2FF]' : 'glass-btn-ghost'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((m) => !m)}
            aria-label="Chat options"
            title="More options"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {/* Dropdown Menu */}
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: -6 }}
                className="absolute top-12 right-0 w-52 p-1.5 rounded-[18px] bg-[#161622]/96 backdrop-blur-2xl border border-white/20 shadow-[0_18px_48px_rgba(0,0,0,0.6)] z-40 space-y-0.5 text-xs"
              >
                {conversation.isGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      setGroupInfoOpen(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center gap-2.5 text-white cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-[#64D2FF]" />
                    <span>Group Info</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaGalleryOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center gap-2.5 text-white cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#64D2FF]" />
                  <span>Shared Media</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStarredOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center gap-2.5 text-white cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5 text-[#FFD60A]" />
                  <span>Starred Messages</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const next = (conversation.disappearingHours || 0) > 0 ? 0 : 24;
                    await setChatDisappearingMode(conversation.id, next);
                    showToast(next ? 'Disappearing messages ON (24h)' : 'Disappearing messages OFF');
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center justify-between text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Clock className="w-3.5 h-3.5 text-[#BF5AF2]" />
                    <span>Disappearing 24h</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#64D2FF]">
                    {(conversation.disappearingHours || 0) > 0 ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWallpaperPickerOpen((p) => !p);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center gap-2.5 text-white cursor-pointer"
                >
                  <Palette className="w-3.5 h-3.5 text-[#30D158]" />
                  <span>Chat Wallpaper</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleMuteChat();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center gap-2.5 text-white cursor-pointer"
                >
                  {isChatMuted ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#30D158]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-white/65" />
                  )}
                  <span>{isChatMuted ? 'Unmute Chat' : 'Mute Chat'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleHideChat}
                  className="w-full px-3 py-2 rounded-[12px] hover:bg-white/10 flex items-center gap-2.5 text-white cursor-pointer"
                >
                  {isHidden ? (
                    <Eye className="w-3.5 h-3.5 text-[#64D2FF]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[#FF9F0A]" />
                  )}
                  <span>
                    {isHidden
                      ? conversation.isGroup
                        ? 'Unhide Group'
                        : 'Unhide Chat'
                      : conversation.isGroup
                      ? 'Hide Group'
                      : 'Hide Chat'}
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Search Bar */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-4 py-2 border-b border-white/12 bg-black/20 shrink-0 overflow-hidden"
          >
            <div className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-white/50 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search in conversation..."
                className="flex-1 bg-transparent text-xs text-white placeholder:text-white/45 focus:outline-hidden"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="text-white/60 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Wallpaper Picker Bar */}
      <AnimatePresence>
        {wallpaperPickerOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-4 py-2 border-b border-white/12 bg-black/30 flex items-center justify-between gap-2 shrink-0 overflow-x-auto"
          >
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-white/65">Theme:</span>
              {CHAT_WALLPAPERS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => selectWallpaper(w.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                    wallpaperId === w.id ? 'glass-btn-primary' : 'glass-btn-secondary'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setWallpaperPickerOpen(false)}
              className="text-white/60 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pinned Message Banner */}
      {conversation.pinnedMessageId && (
        <div
          onClick={() => jumpToMessage(conversation.pinnedMessageId!)}
          className="px-4 py-2 bg-[#0A84FF]/14 backdrop-blur-md border-b border-[#64D2FF]/25 flex items-center justify-between gap-2 cursor-pointer shrink-0 hover:bg-[#0A84FF]/20 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <Pin className="w-3.5 h-3.5 text-[#64D2FF] shrink-0" />
            <span className="font-semibold text-[#64D2FF] shrink-0">
              {conversation.pinnedMessageSender || 'Pinned'}:
            </span>
            <span className="text-white/85 truncate">{conversation.pinnedMessageText}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setChatPinnedMessage(conversation.id, null);
            }}
            aria-label="Unpin message"
            className="text-white/55 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Messages */}
      <div
        onClick={() => {
          setActiveActionMsgId(null);
          setMenuOpen(false);
        }}
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 sm:py-5 space-y-3"
      >
        <div className="flex items-center justify-center my-2">
          <span className="px-3.5 py-1 rounded-full text-[11px] font-medium text-[#F5F5F7]/65 glass-pill select-none">
            {conversation.isGroup ? `Group · ${conversation.participantName}` : `Direct · ${conversation.participantName}`}
            {(conversation.disappearingHours || 0) > 0 && ' · 24h auto-delete'}
          </span>
        </div>

        {visibleMessages.map((msg, index) => {
          const isMine = msg.senderId === currentUser.id || msg.senderName === currentUser.username;
          const parsedDate = new Date(msg.createdAt);
          const formattedTime = !isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '';

          const canDelete = Boolean(
            onDeleteMessage && (isMine || isCreator(currentUser.username))
          );
          const showActionBar = activeActionMsgId === msg.id || hoveredMsgId === msg.id;
          const readers = getMessageReaders(msg, registeredUsers);
          const isPressing = pressingMsgId === msg.id;
          const isSeen = readers.length > 0;
          const isStarred =
            Array.isArray(msg.starredBy) &&
            msg.starredBy.map((u) => u.toLowerCase()).includes(userKey);
          const isPinned = conversation.pinnedMessageId === msg.id;
          const isHighlighted = highlightedMsgId === msg.id;

          return (
            <motion.div
              key={msg.id || index}
              ref={(el) => {
                if (msg.id) msgRefs.current[msg.id] = el;
              }}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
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
              className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} space-y-1 transition-all ${
                isHighlighted ? 'ring-2 ring-[#64D2FF]/75 rounded-[22px] p-1 bg-[#0A84FF]/10' : ''
              }`}
            >
              {/* Sender label for group chats */}
              {conversation.isGroup && !isMine && (
                <span
                  className="text-[11px] font-semibold px-2"
                  style={{ color: msg.senderAvatarColor || '#64D2FF' }}
                >
                  {msg.senderName}
                </span>
              )}

              <div
                className={`relative flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                } max-w-[90%] sm:max-w-[78%] md:max-w-md`}
              >
                {/* Floating Action Bar */}
                <div
                  className={`absolute -top-11 z-30 ${
                    isMine ? 'right-0' : 'left-0'
                  } ${showActionBar ? 'pointer-events-auto' : 'pointer-events-none'}`}
                >
                  <MessageActionBar
                    message={msg}
                    currentUsername={currentUser.username}
                    isMine={isMine}
                    canDelete={canDelete}
                    isCopied={copiedMsgId === msg.id}
                    isStarred={isStarred}
                    isPinned={isPinned}
                    visible={showActionBar}
                    onReact={(emoji) => onToggleReaction?.(msg.id, emoji)}
                    onReply={() => {
                      triggerReplyForMessage(msg);
                    }}
                    onEdit={() => {
                      setReplyingTo(null);
                      setEditingMsg(msg);
                      setInputText(msg.text);
                    }}
                    onForward={() => setForwardMsg(msg)}
                    onToggleStar={() =>
                      toggleStarDirectMessage(conversation.id, msg.id, currentUser.username, isStarred)
                    }
                    onTogglePin={() =>
                      setChatPinnedMessage(
                        conversation.id,
                        isPinned
                          ? null
                          : {
                              id: msg.id,
                              text: msg.text || msg.sticker || msg.fileName || 'Attachment',
                              senderName: msg.senderName,
                            }
                      )
                    }
                    onCopy={() => handleCopyMessage(msg)}
                    onDelete={() => onDeleteMessage?.(msg.id)}
                    onShowInfo={() => setInfoMsgId(msg.id)}
                    onClose={() => {
                      setActiveActionMsgId(null);
                      setHoveredMsgId(null);
                    }}
                  />
                </div>

                {(() => {
                  const isSwipingThis = swipeMsgId === msg.id && swipeOffset > 0;
                  const swipeProgress = isSwipingThis ? Math.min(1, swipeOffset / SWIPE_REPLY_TRIGGER) : 0;
                  const swipeReady = isSwipingThis && swipeOffset >= SWIPE_REPLY_TRIGGER;
                  const replyBadge = (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-150 ${
                        isMine ? '-left-10' : 'left-1.5'
                      } ${
                        swipeReady
                          ? 'bg-[#0A84FF] text-white shadow-[0_0_16px_rgba(10,132,255,0.7)]'
                          : 'bg-white/14 text-white/80 border border-white/20'
                      }`}
                      style={{
                        opacity: swipeProgress,
                        transform: `translateY(-50%) scale(${swipeReady ? 1.12 : 0.6 + swipeProgress * 0.4})`,
                      }}
                    >
                      <Reply className="w-4 h-4" />
                    </div>
                  );

                  if (msg.sticker && !msg.text && !msg.replyToId) {
                    return (
                      <div className="relative flex items-center">
                        {replyBadge}
                        <div
                          onPointerDown={(e) => handleMessagePointerDown(e, msg)}
                          onPointerMove={handleMessagePointerMove}
                          onPointerUp={handleMessagePointerEnd}
                          onPointerCancel={handleMessagePointerEnd}
                          onContextMenu={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBubbleClick(msg.id);
                          }}
                          style={{
                            transform: isSwipingThis ? `translateX(${swipeOffset}px)` : undefined,
                            transition: isSwipingThis
                              ? 'none'
                              : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                          className={`relative flex flex-col cursor-pointer select-none touch-pan-y ${
                            isMine ? 'items-end' : 'items-start'
                          } ${isPressing || activeActionMsgId === msg.id ? 'scale-[1.04]' : ''}`}
                        >
                          <MessageAttachment message={msg} isMine={isMine} onJumpToPost={onJumpToPost} />
                          <div className="flex items-center gap-1.5 mt-1 px-1.5 text-[11px] text-[#F5F5F7]/60">
                            {isStarred && <Star className="w-3 h-3 text-[#FFD60A] fill-current" />}
                            <span>{formattedTime}</span>
                            {isMine && (
                              <CheckCheck className={`w-3.5 h-3.5 ${isSeen ? 'text-[#64D2FF]' : 'text-white/45'}`} />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="relative w-full">
                      {replyBadge}
                      <div
                        onPointerDown={(e) => handleMessagePointerDown(e, msg)}
                        onPointerMove={handleMessagePointerMove}
                        onPointerUp={handleMessagePointerEnd}
                        onPointerCancel={handleMessagePointerEnd}
                        onContextMenu={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBubbleClick(msg.id);
                        }}
                        style={{
                          transform: isSwipingThis ? `translateX(${swipeOffset}px)` : undefined,
                          transition: isSwipingThis
                            ? 'none'
                            : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                        className={`relative w-full px-3.5 sm:px-4 py-2.5 break-words cursor-pointer select-none touch-pan-y ${
                          isMine ? 'bubble-mine' : 'bubble-other'
                        } ${isPressing || activeActionMsgId === msg.id ? 'bubble-holding' : ''}`}
                      >
                    {msg.forwarded && (
                      <div className="flex items-center gap-1 text-[10px] italic text-white/65 mb-1">
                        <Forward className="w-3 h-3" />
                        <span>Forwarded</span>
                      </div>
                    )}

                    {/* Quoted Reply Block */}
                    {msg.replyToId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToMessage(msg.replyToId!);
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-[10px] bg-black/22 border-l-2 border-[#64D2FF] text-[11px] cursor-pointer hover:bg-black/30"
                      >
                        <span className="font-semibold text-[#64D2FF] block">
                          {msg.replyToSender || 'Message'}
                        </span>
                        <span className="text-white/75 line-clamp-1">{msg.replyToText}</span>
                      </button>
                    )}

                    <MessageAttachment message={msg} isMine={isMine} onJumpToPost={onJumpToPost} />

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
                      {isPinned && <Pin className="w-3 h-3 text-[#64D2FF]" />}
                      {isStarred && <Star className="w-3 h-3 text-[#FFD60A] fill-current" />}
                      {msg.edited && <span className="italic opacity-75">edited</span>}
                      <span>{formattedTime}</span>
                      {isMine && (
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInfoMsgId(msg.id);
                          }}
                          className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          title="View read status"
                        >
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${isSeen ? 'text-[#64D2FF]' : 'text-white/55'}`}
                          />
                          {isSeen && !conversation.isGroup && (
                            <span className="text-[10px] font-medium text-white/95">Seen</span>
                          )}
                        </button>
                      )}
                    </div>
                    </div>
                    </div>
                  );
                })()}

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
        <div className="px-4 pb-2">
          <div className="px-3.5 py-2 rounded-[14px] bg-[#FF453A]/18 border border-[#FF453A]/35 text-[#FFD2CF] text-xs flex items-center justify-between gap-2">
            <span className="truncate">{uploadError}</span>
            <button type="button" onClick={() => setUploadError(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Reply / Edit Banner */}
      <AnimatePresence>
        {(replyingTo || editingMsg) && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="px-3 sm:px-4 pb-1.5"
          >
            <div className="px-3.5 py-2 rounded-[14px] glass-panel border-l-2 border-[#64D2FF] flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {editingMsg ? (
                  <Pencil className="w-3.5 h-3.5 text-[#FFD60A] shrink-0" />
                ) : (
                  <Reply className="w-3.5 h-3.5 text-[#64D2FF] shrink-0" />
                )}
                <div className="min-w-0">
                  <span className="font-semibold text-[#64D2FF] block text-[11px]">
                    {editingMsg ? 'Editing message' : `Replying to ${replyingTo?.senderName}`}
                  </span>
                  <span className="text-white/70 truncate block">
                    {editingMsg
                      ? editingMsg.text
                      : replyingTo?.text || replyingTo?.sticker || replyingTo?.fileName || 'Attachment'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReplyingTo(null);
                  setEditingMsg(null);
                  if (editingMsg) setInputText('');
                }}
                className="text-white/60 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Media Upload Preview bar */}
      <AnimatePresence>
        {selectedFile && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="px-3 sm:px-4 pb-2"
          >
            <div className="p-2.5 rounded-[18px] glass-panel space-y-2 text-xs">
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
                      <video src={selectedImagePreview} className="w-full h-full object-cover opacity-80" muted />
                      <Film className="w-4 h-4 text-white absolute" />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-[12px] bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-[#64D2FF]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{selectedFile.name}</p>
                    <p className="text-[11px] text-white/60 tabular-nums">
                      {formatFileSize(selectedFile.size)}
                      {isUploadingFile ? ` · Uploading ${uploadProgress}%` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isUploadingFile}
                  onClick={clearSelectedFile}
                  className="px-3 py-1 rounded-full glass-btn-ghost cursor-pointer text-xs disabled:opacity-40"
                >
                  Cancel
                </button>
              </div>
              {isUploadingFile && (
                <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#64D2FF] via-[#0A84FF] to-[#5E5CE6] transition-all"
                    style={{ width: `${Math.max(6, uploadProgress)}%` }}
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spam Notice */}
      {isMuted && (
        <div className="px-4 pb-2">
          <div className="px-4 py-2.5 rounded-[16px] bg-[#FF453A]/18 border border-[#FF453A]/40 text-[#FFD2CF] text-xs flex items-center justify-between">
            <span>Slow down — muted briefly.</span>
            <span className="font-mono font-semibold">{muteRemainingSeconds}s</span>
          </div>
        </div>
      )}

      {/* Input Bar */}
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

          {recordingVoice ? (
            <VoiceNoteRecorder
              onSendVoiceNote={handleSendVoiceNote}
              onCancel={() => setRecordingVoice(false)}
            />
          ) : (
            <>
              <button
                type="button"
                disabled={isMuted}
                onClick={() => setShowStickerPicker((prev) => !prev)}
                title="Send sticker"
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40 ${
                  showStickerPicker
                    ? 'text-[#64D2FF] bg-white/14 border border-white/22'
                    : 'glass-btn-ghost'
                }`}
              >
                <Smile className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                disabled={isMuted || isUploadingFile}
                onClick={() => fileInputRef.current?.click()}
                title="Attach image, video, audio, or file"
                aria-label="Attach media"
                className="w-9 h-9 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40"
              >
                {isUploadingFile ? (
                  <Loader2 className="w-[18px] h-[18px] animate-spin text-[#64D2FF]" />
                ) : (
                  <Paperclip className="w-[18px] h-[18px]" />
                )}
              </button>

              <input
                ref={textInputRef}
                type="text"
                disabled={isMuted}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  notifyTyping(e.target.value);
                }}
                placeholder={
                  editingMsg
                    ? 'Edit your message...'
                    : isMuted
                    ? `Muted for ${muteRemainingSeconds}s...`
                    : `Message ${conversation.participantName}...`
                }
                className="flex-1 bg-transparent px-2 py-2 text-[15px] text-[#F5F5F7] placeholder:text-[#F5F5F7]/45 focus:outline-hidden min-w-0"
              />

              {inputText.trim() || selectedFile || editingMsg ? (
                <button
                  type="submit"
                  disabled={isMuted || isUploadingFile || (!inputText.trim() && !selectedFile)}
                  className="w-9 h-9 rounded-full glass-btn-primary active:scale-90 transition-transform cursor-pointer disabled:opacity-40 shrink-0 flex items-center justify-center"
                  aria-label="Send message"
                >
                  {isUploadingFile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isMuted || isUploadingFile}
                  onClick={() => setRecordingVoice(true)}
                  aria-label="Record voice note"
                  title="Record voice note"
                  className="w-9 h-9 rounded-full glass-btn-primary active:scale-90 transition-transform cursor-pointer shrink-0 flex items-center justify-center"
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </form>
      </div>

      {/* Modals */}
      <MessageReadInfoModal
        message={infoMsgId ? messages.find((m) => m.id === infoMsgId) || null : null}
        registeredUsers={registeredUsers}
        isDirectChat={!conversation.isGroup}
        directRecipientName={conversation.participantName}
        onClose={() => setInfoMsgId(null)}
      />

      <ForwardMessageModal
        message={forwardMsg}
        conversations={allConversations.filter((c) => c.id !== conversation.id)}
        onClose={() => setForwardMsg(null)}
        onForwardToChat={(targetChatId) => {
          if (forwardMsg && onForwardMessage) {
            onForwardMessage(targetChatId, forwardMsg);
            showToast('Message forwarded');
          }
        }}
      />

      <ChatMediaGalleryModal
        open={mediaGalleryOpen}
        messages={messages}
        onClose={() => setMediaGalleryOpen(false)}
      />

      <StarredMessagesModal
        open={starredOpen}
        messages={messages}
        currentUsername={currentUser.username}
        onClose={() => setStarredOpen(false)}
        onJumpToMessage={jumpToMessage}
      />

      {conversation.isGroup && (
        <GroupInfoModal
          open={groupInfoOpen}
          conversation={conversation}
          currentUser={currentUser}
          registeredUsers={registeredUsers}
          onClose={() => setGroupInfoOpen(false)}
          onRenameGroup={async (newName) => {
            await updateGroupChatDetails(conversation.id, newName);
            showToast('Group renamed');
          }}
          onAddMember={async (member) => {
            await addGroupMember(conversation.id, member);
            showToast(`Added ${member.username}`);
          }}
          onRemoveMember={async (memberId) => {
            await removeGroupMember(conversation.id, memberId);
            showToast('Member removed');
          }}
          onLeaveGroup={async () => {
            await removeGroupMember(conversation.id, currentUser.id);
            onBack?.();
          }}
        />
      )}
    </div>
  );
};
