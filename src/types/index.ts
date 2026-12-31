export type AppTab = 'chats' | 'stories' | 'me' | 'settings';

export interface UserProfile {
  id: string;
  uid?: string;
  username: string;
  avatarColor: string;
  avatarUrl?: string; // Profile picture URL or base64 data
  classBadge?: string;
  status: 'Online' | 'Offline' | 'Away' | 'In Class';
  isOnline?: boolean;
  lastSeen?: string;
  bio?: string;
  friends?: string[]; // List of confirmed friend usernames (lowercase)
  blockedUsers?: string[]; // List of blocked usernames (lowercase)
  joinedAt: string;
}

/**
 * Checks if a user is genuinely online based on their presence flag and recent heartbeat.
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

export type AttachmentType = 'image' | 'video' | 'audio' | 'file' | 'sticker';
export type MediaMessageType = 'image' | 'video' | 'audio' | 'file' | 'call';

export interface ChatAttachment {
  type?: MediaMessageType;
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  duration?: number; // seconds for voice notes / calls
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: AttachmentType;
  imageUrl?: string;
  sticker?: string;
  callKind?: 'voice' | 'video';
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  forwarded?: boolean;
  sharedPostId?: string;
  sharedPostCaption?: string;
  sharedPostAuthor?: string;
  sharedPostFileId?: string;
  sharedPostType?: 'image' | 'video' | 'text';
  storyReplyId?: string;
  storyReplyCaption?: string;
  expiresAt?: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderAvatarColor: string;
  senderAvatarUrl?: string;
  targetId: string; // direct or group chat ID
  createdAt: string; // ISO string
  type?: MediaMessageType;
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  duration?: number;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: AttachmentType;
  imageUrl?: string;
  sticker?: string;
  reactions?: Record<string, string[]>;
  readBy?: Record<string, string>; // lowercase username -> ISO timestamp
  // WhatsApp & Instagram DM extensions
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  edited?: boolean;
  editedAt?: string;
  forwarded?: boolean;
  starredBy?: string[]; // lowercase user IDs/usernames
  expiresAt?: string;
  callKind?: 'voice' | 'video';
  sharedPostId?: string;
  sharedPostCaption?: string;
  sharedPostAuthor?: string;
  sharedPostFileId?: string;
  sharedPostType?: 'image' | 'video' | 'text';
  storyReplyId?: string;
  storyReplyCaption?: string;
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
  lastMessageSortMs?: number;
  lastMessageSenderId?: string;
  lastMessageSenderName?: string;
  unreadCount: number;
  // Group chat & WhatsApp extensions
  isGroup?: boolean;
  groupName?: string;
  groupColor?: string;
  groupAdminId?: string;
  participantIds?: string[];
  participantNames?: string[];
  participantColors?: string[];
  typingBy?: Record<string, string>; // userId/username -> ISO timestamp
  pinnedMessageId?: string | null;
  pinnedMessageText?: string | null;
  pinnedMessageSender?: string | null;
  disappearingHours?: number; // 0 = off, 24 = 24h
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

export type StoryMediaType = 'image' | 'video' | 'text';

export interface StoryMusic {
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl?: string;
  audioFileId?: string;
  startTime?: number;
  duration?: number;
  source: 'itunes' | 'upload';
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorAvatarUrl?: string;
  type: StoryMediaType;
  fileId?: string;
  mimeType?: string;
  caption?: string;
  textBg?: string;
  music?: StoryMusic;
  createdAt: string;
  expiresAt: string;
  viewers?: Record<string, string>; // lowercase username -> ISO timestamp
  reactions?: Record<string, string[]>;
}

export type NotificationKind =
  | 'message'
  | 'friend_request'
  | 'moment_like'
  | 'moment_reaction'
  | 'moment_new';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  avatarColor?: string;
  avatarUrl?: string;
  createdAt: string;
  read: boolean;
  chatId?: string;
  authorId?: string;
  requestId?: string;
  metaEmoji?: string;
}

export type PostMediaType = 'image' | 'video' | 'text';

export interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorAvatarUrl?: string;
  type: PostMediaType;
  fileId?: string;
  fileName?: string;
  mimeType?: string;
  caption?: string;
  location?: string;
  textBg?: string;
  createdAt: string;
  likes?: string[]; // lowercase usernames
  savedBy?: string[]; // lowercase usernames
  commentsCount?: number;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorAvatarUrl?: string;
  text: string;
  createdAt: string;
}

/**
 * Shared gradient themes for text stories & text posts
 */
export const STORY_GRADIENTS = [
  { id: 'ocean', label: 'Ocean', value: 'linear-gradient(135deg, #0A84FF 0%, #5E5CE6 55%, #BF5AF2 100%)' },
  { id: 'sunset', label: 'Sunset', value: 'linear-gradient(135deg, #FF375F 0%, #FF9F0A 100%)' },
  { id: 'aurora', label: 'Aurora', value: 'linear-gradient(135deg, #30D158 0%, #0A84FF 60%, #5E5CE6 100%)' },
  { id: 'berry', label: 'Berry', value: 'linear-gradient(135deg, #BF5AF2 0%, #FF2D55 100%)' },
  { id: 'midnight', label: 'Midnight', value: 'linear-gradient(135deg, #1C1C2E 0%, #2C3E6E 50%, #5E5CE6 100%)' },
  { id: 'cyan', label: 'Sky', value: 'linear-gradient(135deg, #64D2FF 0%, #0A84FF 55%, #30D158 100%)' },
] as const;

export const CHAT_WALLPAPERS = [
  { id: 'default', label: 'Glass', style: '' },
  { id: 'aurora', label: 'Aurora', style: 'radial-gradient(circle at 20% 20%, rgba(100,210,255,0.16), transparent 50%), radial-gradient(circle at 80% 80%, rgba(191,90,242,0.18), transparent 55%)' },
  { id: 'sunset', label: 'Sunset', style: 'radial-gradient(circle at 15% 85%, rgba(255,55,95,0.16), transparent 50%), radial-gradient(circle at 85% 20%, rgba(255,159,10,0.14), transparent 55%)' },
  { id: 'emerald', label: 'Forest', style: 'radial-gradient(circle at 25% 25%, rgba(48,209,88,0.16), transparent 50%), radial-gradient(circle at 75% 75%, rgba(10,132,255,0.14), transparent 55%)' },
  { id: 'indigo', label: 'Deep Night', style: 'radial-gradient(circle at 50% 0%, rgba(94,92,230,0.22), transparent 60%), linear-gradient(180deg, rgba(10,10,20,0.25), rgba(5,5,12,0.4))' },
] as const;

/**
 * Returns true if the username is exactly 'warrior' (case-insensitive)
 */
export function isCreator(username?: string | null): boolean {
  if (!username) return false;
  return username.trim().toLowerCase() === 'warrior';
}

export function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatAudioDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}
