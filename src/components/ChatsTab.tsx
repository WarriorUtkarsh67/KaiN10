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
} from 'lucide-react';
import { DirectConversation, UserProfile, FriendRequest, isCreator, isUserTrulyOnline } from '../types';
import { CreatorBadge } from './CreatorBadge';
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
  onSelectChat: (chatId: string) => void;
  onStartChatWithUser: (targetUser: UserProfile) => void;
  sentRequests?: string[];
  onAddFriend?: (targetUsername: string) => void;
  onInspectUser?: (user: UserProfile) => void;
}

export const ChatsTab: React.FC<ChatsTabProps> = ({
  conversations,
  registeredUsers,
  currentUser,
  activeChatId,
  incomingRequests,
  onSelectChat,
  onStartChatWithUser,
  sentRequests = [],
  onAddFriend,
  onInspectUser,
}) => {
  const [activeSubView, setActiveSubView] = useState<'chats' | 'find' | 'requests'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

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

  // Filter conversations
  const filteredConversations = conversations.filter((c) =>
    c.participantName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.lastMessageText.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Search users in Firestore directory for Find Friends
  const searchResults = registeredUsers.filter((u) => {
    if (u.username.toLowerCase() === currentUser.username.toLowerCase()) return false;
    if (!friendSearchQuery.trim()) return true;
    return u.username.toLowerCase().includes(friendSearchQuery.toLowerCase().trim());
  });

  // Handle sending friend request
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

  // Handle accepting friend request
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

  // Handle declining friend request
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

  // Friends list helper
  const isFriend = (username: string) => {
    const list = currentUser.friends || [];
    return list.map((f) => f.toLowerCase()).includes(username.toLowerCase());
  };

  return (
    <div className="flex flex-col h-full w-full text-[#F5F5F7] relative overflow-hidden">
      {/* Header with Segmented Glass Pill Navigation */}
      <header className="h-16 px-3.5 shrink-0 border-b border-white/12 flex items-center justify-center select-none">
        <div className="w-full grid grid-cols-3 gap-1 p-1 rounded-full bg-black/25 border border-white/14">
          <button
            type="button"
            onClick={() => setActiveSubView('chats')}
            title="Active Chats"
            className={`py-1.5 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSubView === 'chats'
                ? 'glass-btn-primary'
                : 'text-[#F5F5F7]/65 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>DMs</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('find')}
            title="Find Friends"
            className={`py-1.5 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSubView === 'find'
                ? 'glass-btn-primary'
                : 'text-[#F5F5F7]/65 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Find</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('requests')}
            title="Friend Requests Inbox"
            className={`relative py-1.5 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeSubView === 'requests'
                ? 'glass-btn-primary'
                : 'text-[#F5F5F7]/65 hover:text-white'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Inbox</span>
            {incomingRequests.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#FF453A] shadow-[0_0_8px_rgba(255,69,58,0.8)]" />
            )}
          </button>
        </div>
      </header>

      {/* Floating Action Notice Toast */}
      {actionNotice && (
        <div className="px-3.5 pt-2.5">
          <div className="px-3 py-2 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/35 text-[#F5F5F7] text-xs font-medium flex items-center justify-between gap-2">
            <span className="truncate">{actionNotice}</span>
            <button
              onClick={() => setActionNotice(null)}
              className="p-0.5 text-[#F5F5F7]/65 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ===================== SUBVIEW 1: DIRECT MESSAGES ===================== */}
      {activeSubView === 'chats' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-3.5 py-3 shrink-0">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F5F5F7]/50" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search direct messages..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-full glass-field placeholder:text-[#F5F5F7]/45"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1.5">
            {filteredConversations.length === 0 ? (
              <div className="py-16 text-center text-xs text-[#F5F5F7]/55 space-y-3 px-4">
                <MessageSquare className="w-8 h-8 text-[#F5F5F7]/35 mx-auto" />
                <p className="font-semibold text-[#F5F5F7]/80">No active direct messages yet.</p>
                <p className="text-[11px] leading-relaxed max-w-xs mx-auto">
                  Start a conversation with a classmate from Find.
                </p>
                <div className="pt-2 flex justify-center">
                  <button
                    onClick={() => setActiveSubView('find')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 glass-btn-primary text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Find Friends</span>
                  </button>
                </div>
              </div>
            ) : (
              filteredConversations.map((chat, idx) => {
                const isSelected = activeChatId === chat.id;
                const initials = chat.participantName
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase();

                const participantProfile = registeredUsers.find(
                  (u) =>
                    u.id.toLowerCase() === chat.participantId.toLowerCase() ||
                    u.username.toLowerCase() === chat.participantName.toLowerCase()
                );
                const isOnline = isUserTrulyOnline(participantProfile, currentUser.username);

                return (
                  <motion.div
                    key={chat.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.04, 0.35), duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => onSelectChat(chat.id)}
                    className={`h-16 px-3 rounded-[18px] transition-all cursor-pointer flex items-center gap-3 select-none ${
                      isSelected
                        ? 'bg-white/12 border border-white/24 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                        : 'bg-transparent border border-transparent hover:bg-white/8'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white overflow-hidden glass-avatar-ring"
                        style={{ backgroundColor: chat.avatarColor || '#0A84FF' }}
                      >
                        {chat.avatarUrl || participantProfile?.avatarUrl ? (
                          <img
                            src={chat.avatarUrl || participantProfile?.avatarUrl}
                            alt={chat.participantName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          initials
                        )}
                      </div>
                      {isOnline ? (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full online-glow border-2 border-[#161622]" />
                      ) : (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-white/35 border-2 border-[#161622]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                            {chat.participantName}
                          </h3>
                          {isCreator(chat.participantName) && <CreatorBadge size="sm" />}
                        </div>
                        <span className="text-[11px] text-[#F5F5F7]/55 shrink-0">
                          {chat.lastMessageTime}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-[#F5F5F7]/65 truncate">
                          {chat.lastMessageText}
                        </p>
                        {chat.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#0A84FF] text-white text-[10px] font-semibold shrink-0">
                            {chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================== SUBVIEW 2: FIND FRIENDS ===================== */}
      {activeSubView === 'find' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-3.5 py-3 shrink-0 space-y-1.5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F5F5F7]/50" />
              <input
                type="text"
                value={friendSearchQuery}
                onChange={(e) => setFriendSearchQuery(e.target.value)}
                placeholder="Find classmates by username..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-full glass-field placeholder:text-[#F5F5F7]/45"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1.5">
            {searchResults.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#F5F5F7]/55 space-y-2">
                <Users className="w-8 h-8 text-[#F5F5F7]/35 mx-auto" />
                <p>No students found matching "{friendSearchQuery}".</p>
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
                        className="relative shrink-0 cursor-pointer group/av"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectUser?.(user);
                        }}
                        title="Click to view profile card"
                      >
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white overflow-hidden glass-avatar-ring group-hover/av:scale-105 transition-transform"
                          style={{ backgroundColor: user.avatarColor || '#0A84FF' }}
                        >
                          {user.avatarUrl ? (
                            <img
                              src={user.avatarUrl}
                              alt={user.username}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            user.username.slice(0, 1).toUpperCase()
                          )}
                        </div>
                        {isUserTrulyOnline(user, currentUser.username) ? (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full online-glow border-2 border-[#161622]" />
                        ) : (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-white/35 border-2 border-[#161622]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                            {user.username}
                          </span>
                          {userIsCreator && <CreatorBadge size="sm" />}
                        </div>
                        <div className="text-[11px] text-[#F5F5F7]/60">{user.classBadge}</div>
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

      {/* ===================== SUBVIEW 3: FRIEND REQUESTS INBOX ===================== */}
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
                      title="Accept friend request"
                      className="p-2 rounded-full bg-[#30D158]/25 hover:bg-[#30D158]/40 border border-[#30D158]/45 text-[#30D158] transition-all active:scale-90 cursor-pointer"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => handleDecline(req)}
                      title="Decline friend request"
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
    </div>
  );
};
