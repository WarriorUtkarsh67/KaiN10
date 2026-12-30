import React from 'react';
import { DirectConversation, UserProfile, FriendRequest } from '../types';
import { ChatsTab } from './ChatsTab';

interface DesktopMiddleListProps {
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
  className?: string;
}

export const DesktopMiddleList: React.FC<DesktopMiddleListProps> = ({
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
  className,
}) => {
  return (
    <div className={className || 'w-[258px] xl:w-[280px] shrink-0 h-full glass-panel overflow-hidden'}>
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
};
