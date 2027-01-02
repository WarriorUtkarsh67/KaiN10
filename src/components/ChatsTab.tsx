import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Search,
  MessageSquare,
  X,
  Users,
  UserPlus,
  Check,
  Inbox,
  Pin,
  VolumeX,
  Bell,
  EyeOff,
  Eye,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import {
  DirectConversation,
  UserProfile,
  FriendRequest,
  StoryItem,
  isCreator,
  isUserTrulyOnline,
} from '../types';
import { CreatorBadge } from './CreatorBadge';
import { StoriesStrip, CreateStoryModal, StoryViewerModal, groupStoriesByAuthor } from './StoriesView';
import { CreateGroupModal } from './ChatModals';
import { useBackHandler } from '../utils/backHistory';
import { getHiddenChatIds, setChatHidden } from '../utils/preferences';
import { PWAInstallButton } from './PWAInstallButton';
import {
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
} from '../firebase';

interface ChatsTabProps {
  conversations: DirectConversation[];
  registeredUsers: UserProfile[];
  currentUser: UserProfile;
  activeChatId: string | null;
  incomingRequests: FriendRequest[];
  stories?: StoryItem[];
  onSelectChat: (chatId: string) => void;
  onStartChatWithUser: (targetUser: UserProfile) => void;
  onCreateGroup?: (name: string, color: string, members: UserProfile[]) => Promise<void>;
  onReplyToStory?: (story: StoryItem, text: string) => Promise<void>;
  sentRequests?: string[];
  onAddFriend?: (targetUsername: string) => void;
  onInspectUser?: (user: UserProfile) => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  openInboxNonce?: number;
}

export const ChatsTab: React.FC<ChatsTabProps> = ({
  conversations,
  registeredUsers,
  currentUser,
  activeChatId,
  incomingRequests,
  stories = [],
  onSelectChat,
  onStartChatWithUser,
  onCreateGroup,
  onReplyToStory,
  sentRequests = [],
  onAddFriend,
  onInspectUser,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  openInboxNonce,
}) => {
  const [activeSubView, setActiveSubView] = useState<'chats' | 'find' | 'requests'>('chats');
  const [chatFilter, setChatFilter] = useState<'all' | 'direct' | 'groups'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [activeMomentAuthorId, setActiveMomentAuthorId] = useState<string | null>(null);
  const [hiddenChatIds, setHiddenChatIds] = useState<string[]>(() => getHiddenChatIds());
  const [showHiddenView, setShowHiddenView] = useState(false);
  const [rowMenuChatId, setRowMenuChatId] = useState<string | null>(null);
  const rowLongPressRef = useRef<number | null>(null);
  const rowLongPressFiredRef = useRef(false);
  const liveMomentGroups = groupStoriesByAuthor(stories, currentUser.username);
  const activeStoryGroup = activeMomentAuthorId
    ? liveMomentGroups.find((g) => g.authorId.toLowerCase() === activeMomentAuthorId.toLowerCase()) || null
    : null;
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncHidden = (ev: Event) => {
      const detail = (ev as CustomEvent<string[]>).detail;
      const next = Array.isArray(detail) ? detail : getHiddenChatIds();
      setHiddenChatIds(next);
      if (next.length === 0) setShowHiddenView(false);
    };
    window.addEventListener('kai-hidden-chats-changed', syncHidden);
    return () => window.removeEventListener('kai-hidden-chats-changed', syncHidden);
  }, []);

  useBackHandler(showHiddenView, () => setShowHiddenView(false));
  useBackHandler(activeSubView !== 'chats', () => setActiveSubView('chats'));
  useBackHandler(createGroupOpen, () => setCreateGroupOpen(false));

  useEffect(() => {
    if (openInboxNonce && openInboxNonce > 0) {
      setActiveSubView('requests');
    }
  }, [openInboxNonce]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setActionNotice(null), 3500);
  };

  const hiddenIdSet = new Set(hiddenChatIds);
  const hiddenConversations = conversations.filter((c) => hiddenIdSet.has(c.id));
  const hiddenUnreadTotal = hiddenConversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

  const filteredConversations = conversations.filter((c) => {
    const isHiddenRow = hiddenIdSet.has(c.id);
    if (showHiddenView ? !isHiddenRow : isHiddenRow) return false;
    if (chatFilter === 'direct' && c.isGroup) return false;
    if (chatFilter === 'groups' && !c.isGroup) return false;
    return (
      c.participantName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.lastMessageText.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleToggleHideRow = (chat: DirectConversation) => {
    const currentlyHidden = hiddenIdSet.has(chat.id);
    const nextHidden = !currentlyHidden;
    setChatHidden(chat.id, nextHidden);
    setRowMenuChatId(null);
    showNotice(
      nextHidden
        ? `${chat.isGroup ? 'Group' : 'Chat'} "${chat.participantName}" hidden.`
        : `${chat.isGroup ? 'Group' : 'Chat'} "${chat.participantName}" unhidden.`
    );
  };

  const clearRowLongPress = () => {
    if (rowLongPressRef.current) {
      window.clearTimeout(rowLongPressRef.current);
      rowLongPressRef.current = null;
    }
  };

  const searchResults = registeredUsers.filter((u) => {
    if (u.username.toLowerCase() === currentUser.username.toLowerCase()) return false;
    if (!friendSearchQuery.trim()) return true;
    return u.username.toLowerCase().includes(friendSearchQuery.toLowerCase().trim());
  });

  const handleSendRequest = async (targetUsername: string) => {
    setProcessingId(targetUsername);
    if (onAddFriend) onAddFriend(targetUsername);
    try {
      const res = await sendFriendRequest(currentUser, targetUsername);
      showNotice(res.message);
    } catch {
      showNotice('Failed to send friend request.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleAccept = async (req: FriendRequest) => {
    setProcessingId(req.id);
    try {
      await acceptFriendRequest(req, currentUser.username);
      showNotice(`You and ${req.fromUsername} are now friends.`);
    } catch {
      showNotice('Failed to accept friend request.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDecline = async (req: FriendRequest) => {
    setProcessingId(req.id);
    try {
      await declineFriendRequest(req.id);
      showNotice(`Declined friend request from ${req.fromUsername}.`);
    } catch {
      showNotice('Failed to decline friend request.');
    } finally {
      setProcessingId(null);
    }
  };

  const isFriend = (username: string) => {
    const list = currentUser.friends || [];
    return list.map((f) => f.toLowerCase()).includes(username.toLowerCase());
  };

  return (
    <div className="flex flex-col h-full w-full text-[#F5F5F7] relative overflow-hidden">
      {/* Header */}
      <header className="h-16 px-3.5 shrink-0 border-b border-white/12 flex items-center gap-2 select-none">
        <div className="flex-1 min-w-0 grid grid-cols-3 gap-1 p-1 rounded-full bg-black/25 border border-white/14">
          <button
            type="button"
            onClick={() => setActiveSubView('chats')}
            className={`relative py-1.5 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeSubView === 'chats' ? 'text-white' : 'text-[#F5F5F7]/65 hover:text-white'
            }`}
          >
            {activeSubView === 'chats' && (
              <motion.span
                layoutId="chatsSubViewPill"
                transition={{ type: 'spring', stiffness: 380, damping: 28, mass: 0.85 }}
                className="absolute inset-0 rounded-full glass-btn-primary -z-0"
              />
            )}
            <MessageSquare className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Chats</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('find')}
            className={`relative py-1.5 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeSubView === 'find' ? 'text-white' : 'text-[#F5F5F7]/65 hover:text-white'
            }`}
          >
            {activeSubView === 'find' && (
              <motion.span
                layoutId="chatsSubViewPill"
                transition={{ type: 'spring', stiffness: 380, damping: 28, mass: 0.85 }}
                className="absolute inset-0 rounded-full glass-btn-primary -z-0"
              />
            )}
            <UserPlus className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Find</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('requests')}
            className={`relative py-1.5 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeSubView === 'requests' ? 'text-white' : 'text-[#F5F5F7]/65 hover:text-white'
            }`}
          >
            {activeSubView === 'requests' && (
              <motion.span
                layoutId="chatsSubViewPill"
                transition={{ type: 'spring', stiffness: 380, damping: 28, mass: 0.85 }}
                className="absolute inset-0 rounded-full glass-btn-primary -z-0"
              />
            )}
            <Inbox className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Inbox</span>
            {incomingRequests.length > 0 && (
              <span className="relative z-10 w-2 h-2 rounded-full bg-[#FF453A] shadow-[0_0_8px_rgba(255,69,58,0.8)]" />
            )}
          </button>
        </div>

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
      </header>

      <div className="lg:hidden px-3.5 pt-2 empty:hidden">
        <PWAInstallButton variant="header" />
      </div>

      {/* Action Notice */}
      {actionNotice && (
        <div className="px-3.5 pt-2.5">
          <div className="px-3 py-2 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/35 text-[#F5F5F7] text-xs font-medium flex items-center justify-between gap-2">
            <span className="truncate">{actionNotice}</span>
            <button onClick={() => setActionNotice(null)} className="p-0.5 text-[#F5F5F7]/65 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SUBVIEW 1: CHATS + GROUPS + STORIES STRIP */}
      {activeSubView === 'chats' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {showHiddenView ? (
            <div className="px-3.5 py-2.5 shrink-0 border-b border-white/10 bg-white/4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowHiddenView(false)}
                className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F7] hover:text-white cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center">
                  <ArrowLeft className="w-3.5 h-3.5" />
                </span>
                <span>Hidden Chats &amp; Groups</span>
                <span className="px-1.5 py-0.5 rounded-full bg-white/12 text-[10px] font-bold text-[#64D2FF] tabular-nums">
                  {hiddenConversations.length}
                </span>
              </button>
            </div>
          ) : (
            <StoriesStrip
              stories={stories}
              currentUser={currentUser}
              onAddStory={() => setCreateStoryOpen(true)}
              onOpenGroup={(g) => setActiveMomentAuthorId(g.authorId)}
            />
          )}

          <div className="px-3.5 py-2.5 space-y-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F5F5F7]/50" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-full glass-field placeholder:text-[#F5F5F7]/45"
                />
              </div>
              {onCreateGroup && (
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen(true)}
                  title="New group chat"
                  aria-label="New group chat"
                  className="h-8 px-2.5 rounded-full glass-btn-secondary flex items-center gap-1 text-[11px] font-semibold text-[#64D2FF] cursor-pointer shrink-0"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Group</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {(['all', 'direct', 'groups'] as const).map((f) => {
                const isActive = chatFilter === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setChatFilter(f)}
                    className={`relative px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                      isActive
                        ? 'text-white'
                        : 'text-white/55 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="chatsFilterPill"
                        transition={{ type: 'spring', stiffness: 400, damping: 28, mass: 0.85 }}
                        className="absolute inset-0 rounded-full liquid-nav-pill"
                      />
                    )}
                    <span className="relative z-10">{f}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1.5">
            {!showHiddenView && hiddenConversations.length > 0 && !searchQuery.trim() && (
              <button
                type="button"
                onClick={() => {
                  setRowMenuChatId(null);
                  setShowHiddenView(true);
                }}
                className="w-full h-12 px-3 rounded-[16px] bg-white/6 hover:bg-white/12 border border-white/12 flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#FF9F0A]/18 border border-[#FF9F0A]/30 flex items-center justify-center shrink-0">
                    <EyeOff className="w-4 h-4 text-[#FFB340]" />
                  </div>
                  <span className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                    Hidden
                  </span>
                  <span className="text-[11px] text-[#F5F5F7]/55 shrink-0">
                    {hiddenConversations.length} {hiddenConversations.length === 1 ? 'chat' : 'chats'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hiddenUnreadTotal > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#0A84FF] text-white text-[10px] font-semibold tabular-nums">
                      {hiddenUnreadTotal}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-white/45" />
                </div>
              </button>
            )}

            {filteredConversations.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#F5F5F7]/55 space-y-3 px-4">
                <MessageSquare className="w-8 h-8 text-[#F5F5F7]/35 mx-auto" />
                <p className="font-semibold text-[#F5F5F7]/80">
                  {showHiddenView
                    ? 'No hidden chats or groups here.'
                    : chatFilter === 'groups'
                    ? 'No group chats yet.'
                    : 'No active chats yet.'}
                </p>
                <div className="pt-1 flex justify-center gap-2 flex-wrap">
                  {chatFilter === 'groups' && onCreateGroup ? (
                    <button
                      onClick={() => setCreateGroupOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 glass-btn-primary text-xs font-semibold cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Create Group</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => setActiveSubView('find')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 glass-btn-primary text-xs font-semibold cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Find Friends</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              filteredConversations.map((chat, idx) => {
                const isSelected = activeChatId === chat.id;
                const initials = chat.participantName
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();

                const participantProfile = !chat.isGroup
                  ? registeredUsers.find(
                      (u) =>
                        u.id.toLowerCase() === chat.participantId.toLowerCase() ||
                        u.username.toLowerCase() === chat.participantName.toLowerCase()
                    )
                  : undefined;
                const isOnline = !chat.isGroup && isUserTrulyOnline(participantProfile, currentUser.username);

                let muted = false;
                try {
                  muted = localStorage.getItem(`kai_mute_${chat.id}`) === '1';
                } catch {}

                const typingNames = Object.entries(chat.typingBy || {})
                  .filter(([k, ts]) => {
                    if (k.toLowerCase() === currentUser.username.toLowerCase()) return false;
                    if (k.toLowerCase() === currentUser.id.toLowerCase()) return false;
                    const ms = new Date(String(ts)).getTime();
                    return !isNaN(ms) && Date.now() - ms < 8000;
                  })
                  .map(([k]) => k);

                const isHiddenRow = hiddenIdSet.has(chat.id);
                const isRowMenuOpen = rowMenuChatId === chat.id;

                return (
                  <motion.div
                    key={chat.id}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{
                      type: 'spring',
                      stiffness: 400,
                      damping: 30,
                      delay: Math.min(idx * 0.03, 0.25),
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setRowMenuChatId((prev) => (prev === chat.id ? null : chat.id));
                    }}
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse' && e.button !== 0) return;
                      rowLongPressFiredRef.current = false;
                      clearRowLongPress();
                      rowLongPressRef.current = window.setTimeout(() => {
                        rowLongPressFiredRef.current = true;
                        setRowMenuChatId(chat.id);
                        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                          try {
                            navigator.vibrate(14);
                          } catch {}
                        }
                      }, 480);
                    }}
                    onPointerMove={clearRowLongPress}
                    onPointerUp={clearRowLongPress}
                    onPointerCancel={clearRowLongPress}
                    onClick={() => {
                      if (rowLongPressFiredRef.current) {
                        rowLongPressFiredRef.current = false;
                        return;
                      }
                      if (isRowMenuOpen) {
                        setRowMenuChatId(null);
                        return;
                      }
                      onSelectChat(chat.id);
                    }}
                    className={`group relative h-16 px-3 rounded-[18px] transition-colors cursor-pointer flex items-center gap-3 select-none ${
                      isSelected
                        ? 'bg-white/13 border border-white/26 shadow-[inset_0_1px_0_rgba(255,255,255,0.34)]'
                        : 'bg-transparent border border-transparent hover:bg-white/8'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white overflow-hidden glass-avatar-ring"
                        style={{ backgroundColor: chat.avatarColor || '#0A84FF' }}
                      >
                        {chat.isGroup ? (
                          <Users className="w-4 h-4" />
                        ) : chat.avatarUrl || participantProfile?.avatarUrl ? (
                          <img
                            src={chat.avatarUrl || participantProfile?.avatarUrl}
                            alt={chat.participantName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          initials
                        )}
                      </div>
                      {!chat.isGroup && (
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#161622] ${
                            isOnline ? 'online-glow' : 'bg-white/35'
                          }`}
                        />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                            {chat.participantName}
                          </h3>
                          {!chat.isGroup && isCreator(chat.participantName) && <CreatorBadge size="sm" />}
                          {chat.pinnedMessageId && <Pin className="w-3 h-3 text-[#64D2FF] shrink-0" />}
                          {muted && <VolumeX className="w-3 h-3 text-white/40 shrink-0" />}
                        </div>
                        <span className="text-[11px] text-[#F5F5F7]/55 shrink-0">
                          {chat.lastMessageTime}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {typingNames.length > 0 ? (
                          <p className="text-xs text-[#30D158] font-medium truncate animate-pulse">
                            {chat.isGroup ? `${typingNames[0]} typing...` : 'typing...'}
                          </p>
                        ) : (
                          <p className="text-xs text-[#F5F5F7]/65 truncate">
                            {chat.lastMessageText}
                          </p>
                        )}
                        <div className="flex items-center gap-1 shrink-0">
                          {chat.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#0A84FF] text-white text-[10px] font-semibold shrink-0">
                              {chat.unreadCount}
                            </span>
                          )}
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleHideRow(chat);
                            }}
                            title={
                              isHiddenRow
                                ? `Unhide ${chat.isGroup ? 'group' : 'chat'}`
                                : `Hide ${chat.isGroup ? 'group' : 'chat'}`
                            }
                            aria-label={
                              isHiddenRow
                                ? `Unhide ${chat.isGroup ? 'group' : 'chat'}`
                                : `Hide ${chat.isGroup ? 'group' : 'chat'}`
                            }
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                              isHiddenRow
                                ? 'bg-[#0A84FF]/22 text-[#64D2FF] border border-[#64D2FF]/35 opacity-100 hover:bg-[#0A84FF]/34'
                                : isRowMenuOpen
                                ? 'bg-[#FF9F0A]/24 text-[#FFB340] border border-[#FF9F0A]/40 opacity-100'
                                : 'opacity-0 group-hover:opacity-100 bg-white/10 hover:bg-[#FF9F0A]/25 text-white/70 hover:text-[#FFB340]'
                            }`}
                          >
                            {isHiddenRow ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {isRowMenuOpen && !isHiddenRow && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute right-2 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#151824]/96 backdrop-blur-xl border border-white/22 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleHideRow(chat)}
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-[#FFB340] hover:text-white cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide {chat.isGroup ? 'Group' : 'Chat'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRowMenuChatId(null)}
                          aria-label="Cancel"
                          className="w-5 h-5 rounded-full hover:bg-white/12 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 2: FIND FRIENDS */}
      {activeSubView === 'find' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-3.5 py-3 shrink-0 space-y-1.5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F5F5F7]/50" />
              <input
                type="text"
                value={friendSearchQuery}
                onChange={(e) => setFriendSearchQuery(e.target.value)}
                placeholder="Find people by username..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-full glass-field placeholder:text-[#F5F5F7]/45"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1.5">
            {searchResults.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#F5F5F7]/55 space-y-2">
                <Users className="w-8 h-8 text-[#F5F5F7]/35 mx-auto" />
                <p>No users found matching "{friendSearchQuery}".</p>
              </div>
            ) : (
              searchResults.map((user, idx) => {
                const alreadyFriends = isFriend(user.username);
                const userIsCreator = isCreator(user.username);

                return (
                  <motion.div
                    key={user.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.04, 0.35), duration: 0.24 }}
                    className="h-16 px-3 rounded-[18px] bg-white/6 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2.5 select-none transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="relative shrink-0 cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectUser?.(user);
                        }}
                      >
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white overflow-hidden glass-avatar-ring"
                          style={{ backgroundColor: user.avatarColor || '#0A84FF' }}
                        >
                          {user.avatarUrl ? (
                            <img src={user.avatarUrl} alt={user.username} className="w-full h-full object-cover" />
                          ) : (
                            user.username.slice(0, 1).toUpperCase()
                          )}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#161622] ${
                            isUserTrulyOnline(user, currentUser.username) ? 'online-glow' : 'bg-white/35'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                            {user.username}
                          </span>
                          {userIsCreator && <CreatorBadge size="sm" />}
                        </div>
                        <div className="text-[11px] text-[#F5F5F7]/60 truncate">
                          {isUserTrulyOnline(user, currentUser.username) ? 'Online' : 'Offline'}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {alreadyFriends ? (
                        <button
                          type="button"
                          onClick={() => {
                            onStartChatWithUser(user);
                            setActiveSubView('chats');
                          }}
                          className="px-3 py-1.5 glass-btn-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>DM</span>
                        </button>
                      ) : sentRequests.map((s) => s.toLowerCase()).includes(user.username.toLowerCase()) ? (
                        <button
                          type="button"
                          onClick={() => showNotice(`Friend request already sent to ${user.username}.`)}
                          className="px-3 py-1.5 rounded-full bg-[#30D158]/15 border border-[#30D158]/35 text-[#30D158] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Added</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={processingId === user.username}
                          onClick={() => handleSendRequest(user.username)}
                          className="px-3 py-1.5 glass-btn-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Add</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 3: REQUESTS INBOX */}
      {activeSubView === 'requests' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-4 py-3 shrink-0 border-b border-white/10">
            <h3 className="text-xs font-semibold text-[#F5F5F7] uppercase tracking-wider">
              Requests ({incomingRequests.length})
            </h3>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
            {incomingRequests.length === 0 ? (
              <div className="py-16 text-center text-xs text-[#F5F5F7]/55 space-y-2">
                <Inbox className="w-8 h-8 text-[#F5F5F7]/35 mx-auto" />
                <p className="font-semibold text-[#F5F5F7]/80">Inbox is empty.</p>
                <p className="text-[11px]">No pending friend requests right now.</p>
              </div>
            ) : (
              incomingRequests.map((req, idx) => (
                <motion.div
                  key={req.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.35), duration: 0.24 }}
                  className="p-3 rounded-[18px] bg-white/8 border border-white/14 flex items-center justify-between gap-3 select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white shrink-0 glass-avatar-ring"
                      style={{ backgroundColor: req.fromAvatarColor || '#0A84FF' }}
                    >
                      {req.fromUsername.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                          {req.fromUsername}
                        </span>
                        {isCreator(req.fromUsername) && <CreatorBadge size="sm" />}
                      </div>
                      <span className="text-[11px] text-[#F5F5F7]/60">Wants to connect</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => handleAccept(req)}
                      className="p-2 rounded-full bg-[#30D158]/25 hover:bg-[#30D158]/40 border border-[#30D158]/45 text-[#30D158] transition-all active:scale-90 cursor-pointer"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => handleDecline(req)}
                      className="p-2 rounded-full bg-[#FF453A]/18 hover:bg-[#FF453A]/30 border border-[#FF453A]/35 text-[#FF6961] transition-all active:scale-90 cursor-pointer"
                    >
                      <X className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>
      )}

      {onCreateGroup && (
        <CreateGroupModal
          open={createGroupOpen}
          currentUser={currentUser}
          registeredUsers={registeredUsers}
          onClose={() => setCreateGroupOpen(false)}
          onCreateGroup={onCreateGroup}
        />
      )}

      <CreateStoryModal
        open={createStoryOpen}
        currentUser={currentUser}
        onClose={() => setCreateStoryOpen(false)}
      />

      <StoryViewerModal
        group={activeStoryGroup}
        currentUser={currentUser}
        registeredUsers={registeredUsers}
        onClose={() => setActiveMomentAuthorId(null)}
        onReplyToStory={onReplyToStory}
      />
    </div>
  );
};
