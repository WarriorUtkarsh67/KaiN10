import React from 'react';
import { DirectConversation, UserProfile, FriendRequest, StoryItem } from '../types';
import { ChatsTab } from './ChatsTab';

interface DesktopMiddleListProps {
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
  sentRequests: string[];
  onAddFriend: (targetUsername: string) => void;
  onInspectUser?: (user: UserProfile) => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  openInboxNonce?: number;
}

export const DesktopMiddleList: React.FC<DesktopMiddleListProps> = ({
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
  sentRequests,
  onAddFriend,
  onInspectUser,
  unreadNotificationsCount,
  onOpenNotifications,
  openInboxNonce,
}) => {
  return (
    <div className="w-[290px] xl:w-[320px] shrink-0 h-full glass-panel flex flex-col overflow-hidden">
      <ChatsTab
        conversations={conversations}
        registeredUsers={registeredUsers}
        currentUser={currentUser}
        activeChatId={activeChatId}
        incomingRequests={incomingRequests}
        stories={stories}
        onSelectChat={onSelectChat}
        onStartChatWithUser={onStartChatWithUser}
        onCreateGroup={onCreateGroup}
        onReplyToStory={onReplyToStory}
        sentRequests={sentRequests}
        onAddFriend={onAddFriend}
        onInspectUser={onInspectUser}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenNotifications={onOpenNotifications}
        openInboxNonce={openInboxNonce}
      />
    </div>
  );
};
