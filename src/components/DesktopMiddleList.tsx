import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import { Users, Search, MessageSquare, UserPlus, Check } from 'lucide-react';
import { AppTab, DirectConversation, UserProfile, FriendRequest, isCreator, isUserTrulyOnline } from '../types';
import { ChatsTab } from './ChatsTab';
import { CreatorBadge } from './CreatorBadge';
import { sendFriendRequest } from '../firebase';

interface DesktopMiddleListProps {
  currentTab: AppTab;
  conversations: DirectConversation[];
  registeredUsers: UserProfile[];
  currentUser: UserProfile;
  activeChatId: string | null;
  incomingRequests: FriendRequest[];
  onSelectChat: (chatId: string) => void;
  onStartChatWithUser: (targetUser: UserProfile) => void;
  onlineCount?: number;
  sentRequests?: string[];
  onAddFriend?: (targetUsername: string) => void;
  onInspectUser?: (user: UserProfile) => void;
  className?: string;
}

export const DesktopMiddleList: React.FC<DesktopMiddleListProps> = ({
  currentTab,
  conversations,
  registeredUsers,
  currentUser,
  activeChatId,
  incomingRequests,
  onSelectChat,
  onStartChatWithUser,
  onlineCount = 1,
  sentRequests = [],
  onAddFriend,
  onInspectUser,
  className,
}) => {
  const [memberFilter, setMemberFilter] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotification = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3000);
  };

  if (currentTab === 'chats') {
    return (
      <div className={className || 'w-[252px] xl:w-[272px] shrink-0 h-full glass-panel overflow-hidden'}>
        <ChatsTab
          conversations={conversations}
          registeredUsers={registeredUsers}
          currentUser={currentUser}
          activeChatId={activeChatId}
          incomingRequests={incomingRequests}
          onSelectChat={onSelectChat}
          onStartChatWithUser={onStartChatWithUser}
          sentRequests={sentRequests}
          onAddFriend={onAddFriend}
          onInspectUser={onInspectUser}
        />
      </div>
    );
  }

  // Filter real registered classmates from Firestore (excluding current user)
  const classmates = registeredUsers.filter((u) => u.username.toLowerCase() !== currentUser.username.toLowerCase());
  const filteredClassmates = classmates.filter((c) =>
    c.username.toLowerCase().includes(memberFilter.toLowerCase())
  );

  const isFriend = (username: string) => {
    const list = currentUser.friends || [];
    return list.map((f) => f.toLowerCase()).includes(username.toLowerCase());
  };

  const handleClassmateClick = async (student: UserProfile) => {
    const studentLower = student.username.toLowerCase();
    if (isFriend(student.username)) {
      onStartChatWithUser(student);
    } else if (sentRequests.map((s) => s.toLowerCase()).includes(studentLower)) {
      showNotification(`Friend request already sent to ${student.username}.`);
    } else {
      if (onAddFriend) onAddFriend(student.username);
      try {
        const res = await sendFriendRequest(currentUser, student.username);
        showNotification(res.message);
      } catch {
        showNotification('Failed to send friend request.');
      }
    }
  };

  return (
    <div className={className || 'w-[252px] xl:w-[272px] shrink-0 h-full glass-panel flex flex-col overflow-hidden'}>
      {/* Header */}
      <header className="h-16 px-5 shrink-0 border-b border-white/12 flex items-center justify-between">
        <div>
          <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F5F7]">Class 10</h3>
          <p className="text-[11px] text-[#F5F5F7]/65">No randoms just N10s...</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#30D158]/15 border border-[#30D158]/35 text-[11px] font-semibold text-[#30D158] select-none">
          <span className="w-2 h-2 rounded-full online-glow" />
          <span>{onlineCount}</span>
        </span>
      </header>

      {/* Notice toast */}
      {notice && (
        <div className="mx-3 mt-2.5 px-3 py-2 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/35 text-[#F5F5F7] text-xs">
          {notice}
        </div>
      )}

      {/* Member Search */}
      <div className="px-3.5 pt-3 pb-2 shrink-0">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F5F5F7]/50" />
          <input
            type="text"
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            placeholder="Filter students..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-full glass-field placeholder:text-[#F5F5F7]/45"
          />
        </div>
      </div>

      {/* Real Classmate list */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]/45 px-2 block mb-1.5">
          Students ({filteredClassmates.length})
        </span>

        {filteredClassmates.length === 0 ? (
          <div className="py-12 px-3 text-center text-xs text-[#F5F5F7]/55 space-y-2">
            <Users className="w-6 h-6 text-[#F5F5F7]/40 mx-auto" />
            <p>No other authenticated students found yet.</p>
            <p className="text-[11px] text-[#F5F5F7]/45">
              New accounts appear here in real time.
            </p>
          </div>
        ) : (
          filteredClassmates.map((student, idx) => {
            const studentIsCreator = isCreator(student.username);
            const alreadyFriend = isFriend(student.username);
            const isAdded = sentRequests.map((s) => s.toLowerCase()).includes(student.username.toLowerCase());
            const isOnline = isUserTrulyOnline(student, currentUser.username);

            return (
              <motion.div
                key={student.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.04, 0.35), duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => handleClassmateClick(student)}
                className="h-16 px-2.5 rounded-full hover:bg-white/8 border border-transparent hover:border-white/12 flex items-center justify-between transition-all cursor-pointer select-none"
                title={
                  alreadyFriend
                    ? `Message ${student.username}`
                    : isAdded
                    ? `Friend request sent to ${student.username}`
                    : `Add ${student.username} as friend`
                }
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="relative cursor-pointer shrink-0 group/av"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectUser?.(student);
                    }}
                    title="Click to view profile card"
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center font-semibold text-xs text-white overflow-hidden glass-avatar-ring group-hover/av:scale-105 transition-transform"
                      style={{ backgroundColor: student.avatarColor || '#0A84FF' }}
                    >
                      {student.avatarUrl ? (
                        <img
                          src={student.avatarUrl}
                          alt={student.username}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        student.username.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    {isOnline ? (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full online-glow border-2 border-[#161622]" />
                    ) : (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-white/35 border-2 border-[#161622]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-medium text-[#F5F5F7] truncate">
                        {student.username}
                      </span>
                      {studentIsCreator && <CreatorBadge size="sm" />}
                    </div>
                    <div className="text-[11px] text-[#F5F5F7]/60 truncate">
                      {alreadyFriend
                        ? isOnline ? 'Friend · Online' : 'Friend · Offline'
                        : isAdded
                        ? 'Request sent'
                        : isOnline ? 'Online' : 'Offline'}
                    </div>
                  </div>
                </div>

                {alreadyFriend ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-medium text-[#64D2FF] bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center gap-1 shrink-0">
                    <MessageSquare className="w-3 h-3" />
                    <span>DM</span>
                  </span>
                ) : isAdded ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-medium text-[#30D158] bg-[#30D158]/15 border border-[#30D158]/30 flex items-center gap-1 shrink-0">
                    <Check className="w-3 h-3" />
                    <span>Added</span>
                  </span>
                ) : (
                  <span className="p-2 rounded-full text-[#F5F5F7]/65 hover:text-white hover:bg-white/10 transition-colors shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </span>
                )}
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};
