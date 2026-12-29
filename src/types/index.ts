export type AppTab = 'public' | 'chats' | 'me';

export interface UserProfile {
  id: string;
  uid?: string;
  username: string;
  avatarColor: string;
  avatarUrl?: string; // Profile picture URL or base64 data
  classBadge: string;
  status: 'Online' | 'Offline' | 'Away' | 'In Class';
  isOnline?: boolean;
  lastSeen?: string;
  bio?: string;
  friends?: string[]; // List of confirmed friend usernames (lowercase)
  blockedUsers?: string[]; // List of blocked usernames (lowercase)
  joinedAt: string;
}

/**
 * Checks if a user is genuinely online based on their presence flag and recent heartbeat
 * Activity within the last 90 seconds (or being the active viewer) is required.
 */
export function isUserTrulyOnline(user?: UserProfile | null, currentUsername?: string): boolean {
  if (!user) return false;
  if (currentUsername && user.username.toLowerCase() === currentUsername.toLowerCase()) {
    return true;
  }
  if (!user.isOnline) return false;
  if (!user.lastSeen) return false;
  const lastActiveTime = new Date(user.lastSeen).getTime();
  if (isNaN(lastActiveTime)) return false;
  const diffMs = Date.now() - lastActiveTime;
  return diffMs >= 0 && diffMs <= 90000;
}

export type AttachmentType = 'image' | 'video' | 'file' | 'sticker';
export type MediaMessageType = 'image' | 'video' | 'file';

export interface ChatAttachment {
  type?: MediaMessageType;
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: AttachmentType;
  imageUrl?: string;
  sticker?: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderAvatarColor: string;
  senderAvatarUrl?: string;
  targetId: string; // 'class-10' or dm chatId
  createdAt: string; // ISO string
  type?: MediaMessageType;
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: AttachmentType;
  imageUrl?: string;
  sticker?: string;
  reactions?: Record<string, string[]>;
  readBy?: Record<string, string>; // lowercase username -> ISO timestamp
}

export interface DirectConversation {
  id: string;
  participantName: string;
  participantId: string;
  avatarColor: string;
  avatarUrl?: string;
  status: 'Online' | 'Offline';
  lastMessageText: string;
  lastMessageTime: string;
  unreadCount: number;
}

export interface FriendRequest {
  id: string;
  fromUsername: string;
  fromAvatarColor: string;
  fromAvatarUrl?: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

/**
 * Returns true if the username is exactly 'warrior' (case-insensitive)
 */
export function isCreator(username?: string | null): boolean {
  if (!username) return false;
  return username.trim().toLowerCase() === 'warrior';
}
