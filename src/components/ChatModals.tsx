import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Users,
  Check,
  Forward,
  Star,
  Image as ImageIcon,
  Film,
  FileText,
  Mic,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  MicOff,
  UserPlus,
  LogOut,
  Trash2,
} from 'lucide-react';
import {
  UserProfile,
  DirectConversation,
  ChatMessage,
  formatAudioDuration,
} from '../types';
import { getChatMediaUrl, formatFileSize } from '../lib/appwrite';

const GROUP_COLORS = ['#5E5CE6', '#0A84FF', '#BF5AF2', '#FF375F', '#30D158', '#FF9F0A'];

// -------------------- CREATE GROUP MODAL --------------------
interface CreateGroupModalProps {
  open: boolean;
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onClose: () => void;
  onCreateGroup: (name: string, color: string, members: UserProfile[]) => Promise<void>;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  open,
  currentUser,
  registeredUsers,
  onClose,
  onCreateGroup,
}) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState(GROUP_COLORS[0]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = registeredUsers.filter(
    (u) =>
      u.id.toLowerCase() !== currentUser.id.toLowerCase() &&
      u.username.toLowerCase() !== currentUser.username.toLowerCase()
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a group name.');
      return;
    }
    const members = candidates.filter((u) => selectedIds.includes(u.id));
    if (members.length === 0) {
      setError('Select at least 1 friend.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreateGroup(name.trim(), color, members);
      setName('');
      setSelectedIds([]);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not create group.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#64D2FF]" />
                <h3 className="text-[15px] font-semibold text-white">New Group Chat</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                  Group Name
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Weekend Crew, Family, etc."
                  className="w-full px-4 py-2.5 rounded-full glass-field text-sm placeholder:text-white/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                  Group Color
                </label>
                <div className="flex items-center gap-2">
                  {GROUP_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                        color === c ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                  Add Members ({selectedIds.length} selected)
                </label>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {candidates.length === 0 ? (
                    <p className="text-xs text-white/50 py-4 text-center">No other users found yet.</p>
                  ) : (
                    candidates.map((u) => {
                      const active = selectedIds.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => toggle(u.id)}
                          className={`w-full px-3 py-2 rounded-[14px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0A84FF]/22 border border-[#64D2FF]/45'
                              : 'bg-white/6 hover:bg-white/10 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0"
                              style={{ backgroundColor: u.avatarColor || '#0A84FF' }}
                            >
                              {u.avatarUrl ? (
                                <img src={u.avatarUrl} alt={u.username} className="w-full h-full object-cover" />
                              ) : (
                                u.username.slice(0, 1).toUpperCase()
                              )}
                            </div>
                            <span className="text-sm font-medium text-white truncate">{u.username}</span>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#64D2FF] shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-[12px] bg-[#FF453A]/18 border border-[#FF453A]/40 text-xs text-[#FFD2CF]">
                  {error}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/12 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium glass-btn-ghost cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold glass-btn-primary cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create Group'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- GROUP INFO MODAL --------------------
interface GroupInfoModalProps {
  open: boolean;
  conversation: DirectConversation;
  currentUser: UserProfile;
  registeredUsers: UserProfile[];
  onClose: () => void;
  onRenameGroup: (newName: string) => Promise<void>;
  onAddMember: (member: UserProfile) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onLeaveGroup: () => Promise<void>;
}

export const GroupInfoModal: React.FC<GroupInfoModalProps> = ({
  open,
  conversation,
  currentUser,
  registeredUsers,
  onClose,
  onRenameGroup,
  onAddMember,
  onRemoveMember,
  onLeaveGroup,
}) => {
  const [groupName, setGroupName] = useState(conversation.groupName || conversation.participantName);
  const [showAddPicker, setShowAddPicker] = useState(false);

  useEffect(() => {
    setGroupName(conversation.groupName || conversation.participantName);
  }, [conversation]);

  const memberIds = conversation.participantIds || [];
  const memberNames = conversation.participantNames || [];
  const isAdmin =
    !conversation.groupAdminId ||
    conversation.groupAdminId.toLowerCase() === currentUser.id.toLowerCase();

  const nonMembers = registeredUsers.filter(
    (u) => !memberIds.map((m) => m.toLowerCase()).includes(u.id.toLowerCase())
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#64D2FF]" />
                <h3 className="text-[15px] font-semibold text-white">Group Info</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={groupName}
                  maxLength={50}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="flex-1 px-4 py-2 rounded-full glass-field text-sm"
                />
                <button
                  type="button"
                  onClick={() => onRenameGroup(groupName)}
                  className="px-4 py-2 text-xs font-semibold glass-btn-primary cursor-pointer"
                >
                  Save
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                    Members ({memberIds.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddPicker((p) => !p)}
                    className="text-xs font-semibold text-[#64D2FF] flex items-center gap-1 cursor-pointer hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{showAddPicker ? 'Done' : 'Add'}</span>
                  </button>
                </div>

                {showAddPicker && nonMembers.length > 0 && (
                  <div className="p-2 rounded-[14px] bg-black/25 border border-white/12 space-y-1 max-h-36 overflow-y-auto">
                    {nonMembers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => onAddMember(u)}
                        className="w-full px-2.5 py-1.5 rounded-[10px] hover:bg-white/10 flex items-center justify-between text-xs text-white cursor-pointer"
                      >
                        <span className="truncate">{u.username}</span>
                        <span className="text-[#64D2FF] font-semibold">+ Add</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  {memberIds.map((id, i) => {
                    const name = memberNames[i] || id;
                    const profile = registeredUsers.find((u) => u.id.toLowerCase() === id.toLowerCase());
                    const isSelf = id.toLowerCase() === currentUser.id.toLowerCase();
                    const isGroupAdmin = conversation.groupAdminId?.toLowerCase() === id.toLowerCase();
                    return (
                      <div
                        key={id}
                        className="px-3 py-2 rounded-[14px] bg-white/6 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0"
                            style={{ backgroundColor: profile?.avatarColor || '#0A84FF' }}
                          >
                            {profile?.avatarUrl ? (
                              <img src={profile.avatarUrl} alt={name} className="w-full h-full object-cover" />
                            ) : (
                              name.slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="text-sm font-medium text-white truncate block">
                              {name} {isSelf && '(You)'}
                            </span>
                            {isGroupAdmin && (
                              <span className="text-[10px] text-[#30D158] font-semibold">Admin</span>
                            )}
                          </div>
                        </div>
                        {isAdmin && !isSelf && (
                          <button
                            type="button"
                            onClick={() => onRemoveMember(id)}
                            title="Remove member"
                            className="p-1.5 rounded-full text-[#FF6961]/80 hover:bg-[#FF453A]/18 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-white/12 flex justify-between">
              <button
                type="button"
                onClick={async () => {
                  await onLeaveGroup();
                  onClose();
                }}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#FF453A]/18 hover:bg-[#FF453A]/28 border border-[#FF453A]/35 text-[#FFD2CF] flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave Group</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium glass-btn-secondary cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- FORWARD MESSAGE MODAL --------------------
interface ForwardMessageModalProps {
  message: ChatMessage | null;
  conversations: DirectConversation[];
  onClose: () => void;
  onForwardToChat: (targetChatId: string) => void;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  message,
  conversations,
  onClose,
  onForwardToChat,
}) => (
  <AnimatePresence>
    {message && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 8 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="glass-modal w-full max-w-sm max-h-[80dvh] flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3.5 border-b border-white/12 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Forward className="w-4 h-4 text-[#64D2FF]" />
              <h3 className="text-[15px] font-semibold text-white">Forward Message</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onForwardToChat(c.id);
                  onClose();
                }}
                className="w-full px-3 py-2.5 rounded-[14px] hover:bg-white/10 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                    style={{ backgroundColor: c.avatarColor || '#0A84FF' }}
                  >
                    {c.isGroup ? <Users className="w-4 h-4" /> : c.participantName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-white truncate block">
                      {c.participantName}
                    </span>
                    <span className="text-[11px] text-white/55">
                      {c.isGroup ? `${c.participantIds?.length || 0} members` : 'Direct Chat'}
                    </span>
                  </div>
                </div>
                <Forward className="w-4 h-4 text-[#64D2FF] shrink-0" />
              </button>
            ))}
          </div>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

// -------------------- CHAT MEDIA GALLERY MODAL --------------------
interface ChatMediaGalleryModalProps {
  open: boolean;
  messages: ChatMessage[];
  onClose: () => void;
}

export const ChatMediaGalleryModal: React.FC<ChatMediaGalleryModalProps> = ({
  open,
  messages,
  onClose,
}) => {
  const [filter, setFilter] = useState<'media' | 'audio' | 'files'>('media');
  const items = messages.filter((m) => Boolean(m.fileId || m.imageUrl || m.attachmentUrl));
  const filtered = items.filter((m) => {
    const t = m.type || m.attachmentType || 'image';
    if (filter === 'media') return t === 'image' || t === 'video';
    if (filter === 'audio') return t === 'audio';
    return t === 'file';
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-lg max-h-[86dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#64D2FF]" />
                <h3 className="text-[15px] font-semibold text-white">Shared Media</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 flex gap-1.5">
              {(['media', 'audio', 'files'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilter(t)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer transition-all ${
                    filter === t ? 'glass-btn-primary' : 'glass-btn-ghost'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {filtered.length === 0 ? (
                <p className="py-12 text-center text-xs text-white/55">
                  No shared {filter} yet.
                </p>
              ) : filter === 'media' ? (
                <div className="grid grid-cols-3 gap-2">
                  {filtered.map((m) => {
                    const url = m.fileId ? getChatMediaUrl(m.fileId) : m.imageUrl || m.attachmentUrl || '';
                    const isVideo = (m.type || m.attachmentType) === 'video';
                    return (
                      <a
                        key={m.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="aspect-square rounded-[12px] overflow-hidden bg-black/40 border border-white/14 relative block group"
                      >
                        {isVideo ? (
                          <>
                            <video src={url} className="w-full h-full object-cover" muted preload="metadata" />
                            <Film className="w-4 h-4 text-white absolute bottom-1.5 right-1.5 drop-shadow" />
                          </>
                        ) : (
                          <img src={url} alt={m.fileName || 'Photo'} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        )}
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {filtered.map((m) => {
                    const url = m.fileId ? getChatMediaUrl(m.fileId) : m.attachmentUrl || '';
                    return (
                      <a
                        key={m.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2.5 rounded-[14px] bg-white/8 hover:bg-white/12 border border-white/14 flex items-center gap-3 text-white"
                      >
                        {filter === 'audio' ? (
                          <Mic className="w-4 h-4 text-[#BF5AF2] shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#64D2FF] shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate">{m.fileName || m.attachmentName || 'Attachment'}</p>
                          <p className="text-[10px] text-white/55">
                            {m.senderName} · {m.fileSize ? formatFileSize(m.fileSize) : formatAudioDuration(m.duration)}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- STARRED MESSAGES MODAL --------------------
interface StarredMessagesModalProps {
  open: boolean;
  messages: ChatMessage[];
  currentUsername: string;
  onClose: () => void;
  onJumpToMessage: (messageId: string) => void;
}

export const StarredMessagesModal: React.FC<StarredMessagesModalProps> = ({
  open,
  messages,
  currentUsername,
  onClose,
  onJumpToMessage,
}) => {
  const userKey = currentUsername.trim().toLowerCase();
  const starred = messages.filter((m) =>
    Array.isArray(m.starredBy) && m.starredBy.map((u) => u.toLowerCase()).includes(userKey)
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-md max-h-[80dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-[#FFD60A] fill-current" />
                <h3 className="text-[15px] font-semibold text-white">Starred Messages</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {starred.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/55">
                  Long-press any message and tap Star to save it here.
                </p>
              ) : (
                starred.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onJumpToMessage(m.id);
                      onClose();
                    }}
                    className="w-full p-3 rounded-[14px] bg-white/8 hover:bg-white/12 border border-white/12 text-left cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-white/60">
                      <span className="font-semibold text-[#64D2FF]">{m.senderName}</span>
                      <span>{new Date(m.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-xs text-white/90 line-clamp-2">
                      {m.text || m.sticker || m.fileName || 'Media attachment'}
                    </p>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// -------------------- VOICE / VIDEO CALL OVERLAY --------------------
interface CallOverlayModalProps {
  open: boolean;
  kind: 'voice' | 'video';
  peerName: string;
  peerAvatarUrl?: string;
  peerColor: string;
  onEndCall: (durationSec: number) => void;
}

export const CallOverlayModal: React.FC<CallOverlayModalProps> = ({
  open,
  kind,
  peerName,
  peerAvatarUrl,
  peerColor,
  onEndCall,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(kind === 'voice');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!open) return;
    setElapsed(0);
    setMicMuted(false);
    setCamOff(kind === 'voice');
    const timer = window.setInterval(() => setElapsed((p) => p + 1), 1000);

    if (kind === 'video' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: true })
        .then((stream) => {
          streamRef.current = stream;
          if (videoRef.current) videoRef.current.srcObject = stream;
        })
        .catch(() => {
          setCamOff(true);
        });
    }

    return () => {
      window.clearInterval(timer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open, kind]);

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-[#0A0A0F]/95 backdrop-blur-2xl flex flex-col items-center justify-between p-8"
        >
          {kind === 'video' && !camOff && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
            />
          )}

          <div className="relative z-10 text-center space-y-1 pt-8">
            <p className="text-xs uppercase tracking-[0.2em] text-[#64D2FF] font-semibold">
              {kind === 'video' ? 'Video Call' : 'Voice Call'}
            </p>
            <h2 className="text-2xl font-bold text-white">{peerName}</h2>
            <p className="text-sm text-white/75 tabular-nums">
              {elapsed < 2 ? 'Calling...' : formatAudioDuration(elapsed)}
            </p>
          </div>

          <div className="relative z-10">
            <div
              className="w-28 h-28 rounded-full flex items-center justify-center text-4xl font-bold text-white glass-avatar-ring overflow-hidden shadow-[0_0_60px_rgba(10,132,255,0.45)]"
              style={{ backgroundColor: peerColor }}
            >
              {peerAvatarUrl ? (
                <img src={peerAvatarUrl} alt={peerName} className="w-full h-full object-cover" />
              ) : (
                peerName.slice(0, 1).toUpperCase()
              )}
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-4 pb-6">
            <button
              type="button"
              onClick={toggleMic}
              className={`w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                micMuted
                  ? 'bg-white text-[#0A0A0F]'
                  : 'glass-btn-secondary text-white'
              }`}
              aria-label="Toggle microphone"
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {kind === 'video' && (
              <button
                type="button"
                onClick={toggleCam}
                className={`w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                  camOff
                    ? 'bg-white text-[#0A0A0F]'
                    : 'glass-btn-secondary text-white'
                }`}
                aria-label="Toggle camera"
              >
                {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onEndCall(elapsed)}
              className="w-16 h-14 rounded-full bg-[#FF453A] hover:bg-[#FF5B52] text-white flex items-center justify-center cursor-pointer shadow-[0_10px_28px_rgba(255,69,58,0.45)] active:scale-95 transition-all"
              aria-label="End call"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
