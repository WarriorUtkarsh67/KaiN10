import React, { useState } from 'react';
import {
  X,
  Shield,
  MessageSquare,
  UserPlus,
  UserMinus,
  Ban,
  Check,
  Users,
  Server,
  Sparkles,
  Unlock,
  Radio,
} from 'lucide-react';
import { UserProfile, isCreator, isUserTrulyOnline } from '../types';
import { CreatorBadge } from './CreatorBadge';
import { N10Logo } from './N10Logo';

interface UserProfileModalProps {
  targetUser: UserProfile | null;
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  isOpen: boolean;
  onClose: () => void;
  onStartChat: (user: UserProfile) => void;
  onAddFriend: (username: string) => void;
  onRemoveFriend: (username: string) => void;
  onToggleBlock: (username: string, currentlyBlocked: boolean) => void;
  sentRequests?: string[];
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  targetUser,
  currentUser,
  registeredUsers,
  isOpen,
  onClose,
  onStartChat,
  onAddFriend,
  onRemoveFriend,
  onToggleBlock,
  sentRequests = [],
}) => {
  const [activeTab, setActiveTab] = useState<'info' | 'mutualFriends' | 'mutualServers'>('info');

  if (!isOpen || !targetUser) return null;

  const isSelf = targetUser.username.toLowerCase() === currentUser.username.toLowerCase();
  const isFriend = (currentUser.friends || [])
    .map((f) => f.toLowerCase())
    .includes(targetUser.username.toLowerCase());
  const isBlocked = (currentUser.blockedUsers || [])
    .map((b) => b.toLowerCase())
    .includes(targetUser.username.toLowerCase());
  const isRequestSent = sentRequests
    .map((s) => s.toLowerCase())
    .includes(targetUser.username.toLowerCase());

  const isOnline = isUserTrulyOnline(targetUser, currentUser.username);

  const initials = targetUser.username
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // Calculate real mutual friends
  const targetFriends = (targetUser.friends || []).map((f) => f.toLowerCase());
  const currentFriends = (currentUser.friends || []).map((f) => f.toLowerCase());
  const mutualFriendUsernames = currentFriends.filter((f) => targetFriends.includes(f));
  const mutualFriends = registeredUsers.filter((u) =>
    mutualFriendUsernames.includes(u.username.toLowerCase())
  );

  // Mutual Servers (Channels) both students belong to
  const mutualServers = [
    {
      id: 'srv-class-10',
      name: 'Class 10 Main Server',
      desc: 'Official encrypted network for Class 10 students.',
      role: isCreator(targetUser.username) ? 'Admin & Creator' : 'Verified Student',
      membersCount: registeredUsers.length,
      iconType: 'logo',
    },
    {
      id: 'srv-n10-comms',
      name: 'N10 Encrypted Direct Line',
      desc: 'Protected direct peer communication channel.',
      role: 'Participant',
      membersCount: Math.max(2, currentFriends.length + 1),
      iconType: 'shield',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="relative w-full max-w-md bg-[#0A0A0F] border border-blue-900/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Banner Top Background */}
        <div className="h-28 w-full bg-gradient-to-r from-[#1E2A4A] via-[#16213e] to-[#0A0A0F] relative flex items-start justify-end p-4">
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              background: 'radial-gradient(circle at 30% 50%, #4A7DFF 0%, transparent 60%)',
            }}
          />

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-black/40 hover:bg-black/70 text-slate-400 hover:text-white transition-colors cursor-pointer z-10"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar positioned over the banner */}
        <div className="px-6 -mt-12 flex items-end justify-between">
          <div className="relative">
            <div
              className="w-24 h-24 rounded-full flex items-center justify-center font-extrabold text-3xl text-white shadow-2xl border-4 border-[#0A0A0F] overflow-hidden shrink-0"
              style={{ backgroundColor: targetUser.avatarColor || '#4A7DFF' }}
            >
              {targetUser.avatarUrl ? (
                <img
                  src={targetUser.avatarUrl}
                  alt={targetUser.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            {isOnline ? (
              <span
                className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-emerald-500 border-3 border-[#0A0A0F] online-glow"
                title="Online Now"
              ></span>
            ) : (
              <span
                className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-slate-500 border-3 border-[#0A0A0F]"
                title="Offline"
              ></span>
            )}
          </div>

          {/* Action Buttons Top Right */}
          <div className="flex items-center gap-1.5 pb-2">
            {!isSelf && (
              <>
                {/* Add / Added Button */}
                {!isFriend && !isBlocked && (
                  <button
                    type="button"
                    disabled={isRequestSent}
                    onClick={() => onAddFriend(targetUser.username)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isRequestSent
                        ? 'bg-emerald-950/70 border border-emerald-800 text-emerald-300'
                        : 'bg-[#4A7DFF] hover:bg-[#3d6de0] text-white shadow-md electric-glow'
                    }`}
                  >
                    {isRequestSent ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                )}

                {/* Direct Message Button if friend */}
                {isFriend && !isBlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartChat(targetUser);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#4A7DFF] hover:bg-[#3d6de0] text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md electric-glow cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Message</span>
                  </button>
                )}

                {/* Remove Friend Button */}
                {isFriend && (
                  <button
                    type="button"
                    onClick={() => onRemoveFriend(targetUser.username)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#1E2A4A] hover:bg-red-950/80 border border-blue-900/40 hover:border-red-900/50 text-slate-300 hover:text-red-300 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                    title="Remove Friend"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                )}

                {/* Block / Unblock Button */}
                <button
                  type="button"
                  onClick={() => onToggleBlock(targetUser.username, isBlocked)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                    isBlocked
                      ? 'bg-amber-950/70 border-amber-800 text-amber-300 hover:bg-amber-900'
                      : 'bg-[#1E2A4A] hover:bg-red-950/80 border-blue-900/40 hover:border-red-800 text-slate-400 hover:text-red-300'
                  }`}
                  title={isBlocked ? 'Unblock user' : 'Block user'}
                >
                  {isBlocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Unblock</span>
                    </>
                  ) : (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Block</span>
                    </>
                  )}
                </button>
              </>
            )}

            {isSelf && (
              <span className="text-[11px] px-2.5 py-1 rounded-xl bg-[#1E2A4A] text-slate-300 border border-blue-900/40 font-medium">
                You
              </span>
            )}
          </div>
        </div>

        {/* User Identity info */}
        <div className="px-6 pt-3 pb-2 space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-white">
              {targetUser.username}
            </h2>
            {isCreator(targetUser.username) && <CreatorBadge size="md" />}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-[#4A7DFF] bg-[#1E2A4A] px-2 py-0.5 rounded-md border border-blue-900/40 text-[11px]">
              ID: N10-{targetUser.id.slice(0, 6)}
            </span>
            <span className="text-slate-400 text-[11px]">·</span>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  isOnline ? 'bg-emerald-500 online-glow' : 'bg-slate-500'
                }`}
              />
              <span>{isOnline ? 'Active in Class 10' : 'Offline'}</span>
            </div>
            {isBlocked && (
              <span className="text-[10px] uppercase font-bold text-red-400 bg-red-950/80 px-2 py-0.5 rounded-md border border-red-900/60">
                Blocked
              </span>
            )}
          </div>
        </div>

        {/* Tabs: Info / Mutual Friends / Mutual Servers */}
        <div className="px-6 pt-3 border-b border-blue-900/30 flex items-center gap-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'info'
                ? 'border-[#4A7DFF] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            User Info
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('mutualFriends')}
            className={`pb-2.5 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'mutualFriends'
                ? 'border-[#4A7DFF] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Mutual Friends ({mutualFriends.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('mutualServers')}
            className={`pb-2.5 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'mutualServers'
                ? 'border-[#4A7DFF] text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Mutual Servers ({mutualServers.length})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {/* 1. USER INFO TAB */}
          {activeTab === 'info' && (
            <div className="space-y-4">
              {/* Bio Box */}
              <div className="p-4 rounded-2xl bg-[#1E2A4A] border border-blue-900/40 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Bio / Student Status
                </span>
                <p className="text-xs text-slate-200 leading-relaxed font-normal">
                  {targetUser.bio || 'Class 10 verified student. Focused on STEM.'}
                </p>
              </div>

              {/* Class & Credential details */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#1E2A4A]/50 border border-blue-900/30 space-y-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Class Group
                  </span>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Shield className="w-3.5 h-3.5 text-[#4A7DFF]" />
                    <span>{targetUser.classBadge}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#1E2A4A]/50 border border-blue-900/30 space-y-1">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Member Since
                  </span>
                  <div className="text-xs font-semibold text-white">
                    {targetUser.joinedAt
                      ? new Date(targetUser.joinedAt).toLocaleDateString([], {
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Class 10 Session'}
                  </div>
                </div>
              </div>

              {/* Relationship status */}
              <div className="p-3.5 rounded-2xl bg-[#1E2A4A]/30 border border-blue-900/30 flex items-center justify-between text-xs">
                <span className="text-slate-400">Relationship</span>
                <span className="font-semibold text-white">
                  {isSelf
                    ? 'Current User'
                    : isBlocked
                    ? 'Blocked'
                    : isFriend
                    ? 'Confirmed Friend'
                    : isRequestSent
                    ? 'Friend Request Sent'
                    : 'Classmate'}
                </span>
              </div>
            </div>
          )}

          {/* 2. MUTUAL FRIENDS TAB */}
          {activeTab === 'mutualFriends' && (
            <div className="space-y-2">
              {mutualFriends.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                  <Users className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="font-semibold text-slate-400">No mutual friends yet.</p>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                    When you and {targetUser.username} both become friends with the same classmates, they will appear here.
                  </p>
                </div>
              ) : (
                mutualFriends.map((friend) => {
                  const friendOnline = isUserTrulyOnline(friend, currentUser.username);
                  return (
                    <div
                      key={friend.id}
                      className="p-3 rounded-2xl bg-[#1E2A4A] border border-blue-900/30 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white overflow-hidden shrink-0"
                            style={{ backgroundColor: friend.avatarColor || '#4A7DFF' }}
                          >
                            {friend.avatarUrl ? (
                              <img src={friend.avatarUrl} alt={friend.username} className="w-full h-full object-cover" />
                            ) : (
                              friend.username.slice(0, 1).toUpperCase()
                            )}
                          </div>
                          {friendOnline && (
                            <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 online-glow border border-[#1E2A4A]" />
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>{friend.username}</span>
                            {isCreator(friend.username) && <CreatorBadge size="sm" />}
                          </div>
                          <span className="text-[10px] text-slate-400">Mutual Class 10 Friend</span>
                        </div>
                      </div>

                      <span className="text-[11px] text-emerald-400 font-mono">Mutual</span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 3. MUTUAL SERVERS TAB */}
          {activeTab === 'mutualServers' && (
            <div className="space-y-2.5">
              {mutualServers.map((srv) => (
                <div
                  key={srv.id}
                  className="p-3.5 rounded-2xl bg-[#1E2A4A] border border-blue-900/40 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#0A0A0F] border border-blue-900/50 flex items-center justify-center text-[#4A7DFF] font-bold text-xs shrink-0 shadow-xs">
                      {srv.iconType === 'logo' ? <N10Logo size="sm" /> : <Shield className="w-5 h-5 text-[#4A7DFF]" />}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{srv.name}</div>
                      <div className="text-[10px] text-slate-400">{srv.desc}</div>
                    </div>
                  </div>

                  <span className="px-2 py-1 rounded-md text-[10px] font-semibold bg-emerald-950/70 border border-emerald-800 text-emerald-300">
                    Member
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
