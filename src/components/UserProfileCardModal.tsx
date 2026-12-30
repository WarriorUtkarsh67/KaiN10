import React from 'react';
import { motion } from 'motion/react';
import { X, UserPlus, UserMinus, ShieldAlert, ShieldCheck, MessageSquare, Check } from 'lucide-react';
import { UserProfile, isCreator, isUserTrulyOnline } from '../types';
import { CreatorBadge } from './CreatorBadge';
import { sound } from '../utils/sound';

interface UserProfileCardModalProps {
  targetUser: UserProfile;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  onClose: () => void;
  onAddFriend: (targetUser: UserProfile) => void;
  onRemoveFriend: (targetUsername: string) => void;
  onToggleBlock: (targetUsername: string, isBlocked: boolean) => void;
  onStartChat: (targetUser: UserProfile) => void;
  sentRequests?: string[];
}

export const UserProfileCardModal: React.FC<UserProfileCardModalProps> = ({
  targetUser,
  currentUser,
  allUsers,
  onClose,
  onAddFriend,
  onRemoveFriend,
  onToggleBlock,
  onStartChat,
  sentRequests = [],
}) => {
  const isSelf = currentUser.username.toLowerCase() === targetUser.username.toLowerCase();

  const isFriend = (currentUser.friends || [])
    .map((f) => f.toLowerCase())
    .includes(targetUser.username.toLowerCase());

  const isBlocked = (currentUser.blockedUsers || [])
    .map((b) => b.toLowerCase())
    .includes(targetUser.username.toLowerCase());

  const hasSentRequest = sentRequests
    .map((r) => r.toLowerCase())
    .includes(targetUser.username.toLowerCase());

  const targetIsOnline = isUserTrulyOnline(targetUser, currentUser.username);

  // Calculate mutual friends
  const myFriends = (currentUser.friends || []).map((f) => f.toLowerCase());
  const theirFriends = (targetUser.friends || []).map((f) => f.toLowerCase());
  const mutualFriendUsernames = myFriends.filter((f) => theirFriends.includes(f) && f !== currentUser.username.toLowerCase() && f !== targetUser.username.toLowerCase());

  const mutualFriendProfiles = allUsers.filter((u) =>
    mutualFriendUsernames.includes(u.username.toLowerCase())
  );



  const initials = targetUser.username
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAdd = () => {
    sound.playSend();
    onAddFriend(targetUser);
  };

  const handleRemove = () => {
    sound.playSend();
    onRemoveFriend(targetUser.username);
  };

  const handleBlockToggle = () => {
    sound.playSend();
    onToggleBlock(targetUser.username, isBlocked);
  };

  const handleMessage = () => {
    sound.playSend();
    onStartChat(targetUser);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[8px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto glass-modal relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner header with translucent gradient */}
        <div
          className="h-28 w-full relative p-4 flex justify-between items-start"
          style={{
            background: `linear-gradient(135deg, ${targetUser.avatarColor || '#0A84FF'}88, rgba(94,92,230,0.45), rgba(10,10,15,0.2))`,
          }}
        >
          <div className="absolute top-3 right-3">
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full glass-pill flex items-center justify-center text-[#F5F5F7]/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              aria-label="Close profile card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Avatar & Core Info */}
        <div className="px-6 pb-6 relative -mt-12 flex flex-col gap-4">
          <div className="flex items-end justify-between">
            <div className="relative">
              <div
                className="w-24 h-24 rounded-full glass-avatar-ring flex items-center justify-center overflow-hidden font-bold text-2xl text-white border-[3px] border-[#1c1c2a]"
                style={{ backgroundColor: targetUser.avatarColor || '#0A84FF' }}
              >
                {targetUser.avatarUrl ? (
                  <img src={targetUser.avatarUrl} alt={targetUser.username} className="w-full h-full object-cover" />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div
                className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-[3px] border-[#1c1c2a] ${
                  targetIsOnline ? 'online-glow' : 'bg-white/40'
                }`}
              />
            </div>

            {/* Action buttons */}
            {!isSelf && (
              <div className="flex items-center gap-2 mb-1">
                {isFriend ? (
                  <>
                    <button
                      onClick={handleMessage}
                      className="px-4 py-2 text-xs font-semibold glass-btn-primary flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message
                    </button>
                    <button
                      onClick={handleRemove}
                      title="Remove Friend"
                      className="w-9 h-9 rounded-full glass-btn-secondary hover:bg-[#FF453A]/20 hover:text-[#FF6961] hover:border-[#FF453A]/35 flex items-center justify-center cursor-pointer"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </>
                ) : hasSentRequest ? (
                  <button
                    disabled
                    className="px-4 py-2 bg-[#30D158]/20 text-[#30D158] border border-[#30D158]/35 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-default"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Added
                  </button>
                ) : (
                  <button
                    onClick={handleAdd}
                    className="px-4 py-2 text-xs font-semibold glass-btn-primary flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add Friend
                  </button>
                )}

                <button
                  onClick={handleBlockToggle}
                  title={isBlocked ? 'Unblock user' : 'Block user'}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                    isBlocked
                      ? 'bg-[#FFD60A]/20 text-[#FFD60A] border-[#FFD60A]/35 hover:bg-[#FFD60A]/30'
                      : 'glass-btn-secondary hover:text-[#FF6961] hover:bg-[#FF453A]/20 hover:border-[#FF453A]/35'
                  }`}
                >
                  {isBlocked ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>

          {/* Name & Badge */}
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold text-[#F5F5F7] tracking-[-0.02em]">
                {targetUser.username}
              </h2>
              {isCreator(targetUser.username) && <CreatorBadge size="sm" />}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-[#64D2FF] font-medium">{targetUser.classBadge || 'Class 10'}</span>
              <span className="text-[#F5F5F7]/35">•</span>
              <span className="text-xs text-[#F5F5F7]/65">{targetIsOnline ? 'Online' : 'Offline'}</span>
            </div>
          </div>

          {/* Bio section */}
          <div className="bg-white/6 border border-white/12 rounded-[16px] p-3.5">
            <p className="text-[10px] font-semibold text-[#F5F5F7]/55 uppercase tracking-wider mb-1">
              About Me / Bio
            </p>
            <p className="text-[13px] text-[#F5F5F7]/85 leading-relaxed">
              {targetUser.bio || 'Class 10 active student. Focused on STEM and collaborative learning.'}
            </p>
          </div>

          {/* Mutual Friends */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-[#F5F5F7]/55 uppercase tracking-wider">
                Mutual Friends ({mutualFriendProfiles.length})
              </span>
            </div>
            {mutualFriendProfiles.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {mutualFriendProfiles.map((mf) => (
                  <div
                    key={mf.username}
                    className="flex items-center gap-2 bg-white/8 pl-1.5 pr-3 py-1 rounded-full border border-white/14"
                  >
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white overflow-hidden glass-avatar-ring"
                      style={{ backgroundColor: mf.avatarColor || '#0A84FF' }}
                    >
                      {mf.avatarUrl ? (
                        <img src={mf.avatarUrl} alt={mf.username} className="w-full h-full object-cover rounded-full" />
                      ) : (
                        mf.username[0].toUpperCase()
                      )}
                    </div>
                    <span className="text-xs font-medium text-[#F5F5F7]">{mf.username}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#F5F5F7]/50 italic">No mutual friends in common yet.</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-black/18 border-t border-white/12 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-medium glass-btn-secondary cursor-pointer"
          >
            Close
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
