import React, { useState, useEffect } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import { X, LogOut } from 'lucide-react';
import { AppTab, UserProfile, ChatMessage, ChatAttachment, DirectConversation, FriendRequest, isUserTrulyOnline } from './types';
import { LoginScreen } from './components/LoginScreen';
import { PublicRoom } from './components/PublicRoom';
import { ChatsTab } from './components/ChatsTab';
import { DirectChatRoom } from './components/DirectChatRoom';
import { MeProfileTab } from './components/MeProfileTab';
import { DesktopSidebar } from './components/DesktopSidebar';
import { DesktopMiddleList } from './components/DesktopMiddleList';
import { MobileBottomNav } from './components/MobileBottomNav';
import { UserProfileCardModal } from './components/UserProfileCardModal';
import { LiquidBackground } from './components/LiquidBackground';
import { sound } from './utils/sound';
import {
  publishClass10Message,
  subscribeToClass10Messages,
  publishDirectMessage,
  subscribeToDirectMessages,
  subscribeToRegisteredUsers,
  subscribeToUserChats,
  subscribeToAuthState,
  subscribeToIncomingFriendRequests,
  subscribeToOutgoingFriendRequests,
  updateUserProfileInFirestore,
  createOrGetDirectChatDoc,
  logoutUser,
  sendHeartbeat,
  setUserPresence,
  removeFriend,
  toggleBlockUser,
  sendFriendRequest,
  deleteClass10Message,
  toggleClass10MessageReaction,
  deleteDirectMessage,
  toggleDirectMessageReaction,
  markClass10MessagesRead,
  markDirectMessagesRead,
} from './firebase';

export default function App() {
  // 1. Current authenticated user state (managed with real Firebase Auth)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('kai_n10_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // 2. Navigation State
  const [currentTab, setCurrentTab] = useState<AppTab>('public');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [selectedProfileUser, setSelectedProfileUser] = useState<UserProfile | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // 3. Real Users from Firestore (NO fake dummy contacts)
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);

  // 4. Friend Requests State
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequest[]>([]);

  // 5. Real Messages from Firestore (NO fake dummy messages)
  const [publicMessages, setPublicMessages] = useState<ChatMessage[]>([]);
  const [directConversations, setDirectConversations] = useState<DirectConversation[]>([]);
  const [dmMessageMap, setDmMessageMap] = useState<Record<string, ChatMessage[]>>({});
  const [sentFriendRequests, setSentFriendRequests] = useState<string[]>(() => {
    try {
      const savedUser = localStorage.getItem('kai_n10_user');
      if (savedUser) {
        const u = JSON.parse(savedUser);
        const stored = localStorage.getItem(`kai_sent_reqs_${u.username}`);
        return stored ? JSON.parse(stored) : [];
      }
      return [];
    } catch {
      return [];
    }
  });

  // Real Firebase Auth listener
  useEffect(() => {
    const unsubscribeAuth = subscribeToAuthState((user) => {
      if (user) {
        setCurrentUser(user);
        localStorage.setItem('kai_n10_user', JSON.stringify(user));
      } else {
        // If logged out
        setCurrentUser(null);
        localStorage.removeItem('kai_n10_user');
      }
    });

    // Check if stored local session actually exists in Firestore
    if (currentUser) {
      import('./firebase').then(({ db }) => {
        import('firebase/firestore').then(({ doc, getDoc }) => {
          getDoc(doc(db, 'users', currentUser.id.toLowerCase()))
            .then((snap) => {
              if (!snap.exists()) {
                handleLogout();
              }
            })
            .catch(() => {});
        });
      });
    }

    return () => {
      unsubscribeAuth();
    };
  }, []);

  // Real-time Firestore subscription to ALL registered users
  useEffect(() => {
    const unsubscribeUsers = subscribeToRegisteredUsers((users) => {
      setRegisteredUsers(users);

      // Keep currentUser's friends array updated when database changes
      if (currentUser) {
        const freshSelf = users.find(
          (u) => u.username.toLowerCase() === currentUser.username.toLowerCase()
        );
        if (freshSelf && freshSelf.friends) {
          setCurrentUser((prev) => (prev ? { ...prev, friends: freshSelf.friends } : null));
        }
      }
    });

    return () => {
      unsubscribeUsers();
    };
  }, [currentUser?.username]);

  // Real-time Firestore subscription to incoming friend requests
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribeReqs = subscribeToIncomingFriendRequests(
      currentUser.username,
      (reqs) => {
        setIncomingFriendRequests(reqs);
      }
    );

    return () => {
      unsubscribeReqs();
    };
  }, [currentUser?.username]);

  // Real-time Firestore subscription to outgoing friend requests sent by this user
  useEffect(() => {
    if (!currentUser?.username) return;

    const unsubscribeOutgoing = subscribeToOutgoingFriendRequests(
      currentUser.username,
      (outgoing) => {
        setSentFriendRequests((prev) => {
          const merged = Array.from(new Set([...prev, ...outgoing]));
          if (currentUser?.username) {
            localStorage.setItem(`kai_sent_reqs_${currentUser.username}`, JSON.stringify(merged));
          }
          return merged;
        });
      }
    );

    return () => {
      unsubscribeOutgoing();
    };
  }, [currentUser?.username]);

  const handleAddFriendOptimistic = (targetUsername: string) => {
    const targetLower = targetUsername.toLowerCase().trim();
    setSentFriendRequests((prev) => {
      if (prev.includes(targetLower)) return prev;
      const next = [...prev, targetLower];
      if (currentUser?.username) {
        localStorage.setItem(`kai_sent_reqs_${currentUser.username}`, JSON.stringify(next));
      }
      return next;
    });
  };

  // Real-Time Firestore subscription to Class 10 public room messages
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribePublic = subscribeToClass10Messages((liveMessages) => {
      setPublicMessages(liveMessages);
    });

    return () => {
      unsubscribePublic();
    };
  }, [currentUser]);

  // Real-Time Firestore subscription to user's real direct chats
  useEffect(() => {
    if (!currentUser?.id) return;

    const unsubscribeChats = subscribeToUserChats(currentUser.id, (realChats) => {
      const uniqueChats = Array.from(
        new Map(realChats.map((c) => [c.id, c])).values()
      );
      setDirectConversations(uniqueChats);
    });

    return () => {
      unsubscribeChats();
    };
  }, [currentUser?.id]);

  // Real-time Firestore subscription to active direct chat messages
  const subscribedDmChatId = activeChatId || directConversations[0]?.id || null;
  useEffect(() => {
    if (!currentUser?.id || !subscribedDmChatId) return;

    const unsubscribeDm = subscribeToDirectMessages(subscribedDmChatId, (liveDmMessages) => {
      setDmMessageMap((prevMap) => ({
        ...prevMap,
        [subscribedDmChatId]: liveDmMessages,
      }));
    });

    return () => {
      unsubscribeDm();
    };
  }, [currentUser?.id, subscribedDmChatId]);

  // Login handler
  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    localStorage.setItem('kai_n10_user', JSON.stringify(user));
    sendHeartbeat(user.username);
    sound.playSend();
  };

  // Real Presence: keep heartbeat active while logged in, handle tab visibility and beforeunload
  useEffect(() => {
    if (!currentUser?.username) return;

    const username = currentUser.username;
    // Initial heartbeat
    sendHeartbeat(username);

    // Heartbeat every 25 seconds
    const interval = setInterval(() => {
      sendHeartbeat(username);
    }, 25000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat(username);
      }
    };

    const handleBeforeUnload = () => {
      setUserPresence(username, false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [currentUser?.username]);

  // Shared session cleanup for logout and account deletion
  const performLogout = async (skipPresence: boolean) => {
    const userToSignOut = skipPresence ? undefined : currentUser?.id;
    try {
      await logoutUser(userToSignOut);
    } catch (err) {
      console.warn('Logout error:', err);
    }
    setCurrentUser(null);
    setCurrentTab('public');
    setActiveChatId(null);
    setDirectConversations([]);
    setDmMessageMap({});
    setIncomingFriendRequests([]);
    setSentFriendRequests([]);
    setSelectedProfileUser(null);
    localStorage.removeItem('kai_n10_user');
  };

  // Logout handler (Real Firebase signOut and set offline)
  const handleLogout = async () => {
    await performLogout(false);
  };

  // Account deleted handler (skips presence write on deleted Firestore document)
  const handleAccountDeleted = async () => {
    await performLogout(true);
  };

  // Send message in Public Class 10 room (Real Firestore only)
  const handleSendPublicMessage = async (text: string, attachment?: ChatAttachment) => {
    if (!currentUser) return;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      text,
      senderId: currentUser.id,
      senderName: currentUser.username,
      senderAvatarColor: currentUser.avatarColor,
      senderAvatarUrl: currentUser.avatarUrl,
      targetId: 'class-10',
      createdAt: new Date().toISOString(),
      ...attachment,
    };

    // Optimistic local update
    setPublicMessages((prev) => [...prev, newMsg]);
    sound.playSend();

    // Publish to real Firestore collection
    publishClass10Message(newMsg).catch((err) => {
      console.warn('Firestore publish notice:', err);
    });
  };

  // Send message in Direct Chat (Real Firestore only)
  const handleSendDirectMessage = async (chatId: string, text: string, attachment?: ChatAttachment) => {
    if (!currentUser) return;

    const newMsg: ChatMessage = {
      id: `msg-dm-${Date.now()}`,
      text,
      senderId: currentUser.id,
      senderName: currentUser.username,
      senderAvatarColor: currentUser.avatarColor,
      senderAvatarUrl: currentUser.avatarUrl,
      targetId: chatId,
      createdAt: new Date().toISOString(),
      ...attachment,
    };

    setDmMessageMap((prev) => ({
      ...prev,
      [chatId]: [...(prev[chatId] || []), newMsg],
    }));

    sound.playSend();

    // Publish to real Firestore collection
    publishDirectMessage(chatId, newMsg).catch((err) => {
      console.warn('Firestore DM publish notice:', err);
    });
  };

  // Helper to immutably toggle a user's emoji reaction inside a message list
  const applyLocalReactionToggle = (
    list: ChatMessage[],
    messageId: string,
    emoji: string,
    username: string
  ): ChatMessage[] => {
    const userKey = username.trim().toLowerCase();
    return list.map((m) => {
      if (m.id !== messageId) return m;
      const nextReactions: Record<string, string[]> = { ...(m.reactions || {}) };
      const existing = Array.isArray(nextReactions[emoji])
        ? nextReactions[emoji].map((u) => String(u).toLowerCase())
        : [];
      const updated = existing.includes(userKey)
        ? existing.filter((u) => u !== userKey)
        : [...existing, userKey];
      if (updated.length === 0) {
        delete nextReactions[emoji];
      } else {
        nextReactions[emoji] = updated;
      }
      return { ...m, reactions: nextReactions };
    });
  };

  const handleDeletePublicMessage = async (messageId: string) => {
    if (!currentUser) return;
    setPublicMessages((prev) => prev.filter((m) => m.id !== messageId));
    try {
      await deleteClass10Message(messageId);
    } catch (err) {
      console.warn('Delete public message notice:', err);
    }
  };

  const handleTogglePublicReaction = async (messageId: string, emoji: string) => {
    if (!currentUser) return;
    setPublicMessages((prev) =>
      applyLocalReactionToggle(prev, messageId, emoji, currentUser.username)
    );
    try {
      await toggleClass10MessageReaction(messageId, emoji, currentUser.username);
    } catch (err) {
      console.warn('Toggle public reaction notice:', err);
    }
  };

  const handleDeleteDirectMessage = async (chatId: string, messageId: string) => {
    if (!currentUser) return;
    setDmMessageMap((prev) => ({
      ...prev,
      [chatId]: (prev[chatId] || []).filter((m) => m.id !== messageId),
    }));
    try {
      await deleteDirectMessage(chatId, messageId);
    } catch (err) {
      console.warn('Delete direct message notice:', err);
    }
  };

  const handleToggleDirectReaction = async (
    chatId: string,
    messageId: string,
    emoji: string
  ) => {
    if (!currentUser) return;
    setDmMessageMap((prev) => ({
      ...prev,
      [chatId]: applyLocalReactionToggle(
        prev[chatId] || [],
        messageId,
        emoji,
        currentUser.username
      ),
    }));
    try {
      await toggleDirectMessageReaction(chatId, messageId, emoji, currentUser.username);
    } catch (err) {
      console.warn('Toggle direct reaction notice:', err);
    }
  };

  const applyLocalMarkRead = (
    list: ChatMessage[],
    messageIds: string[],
    username: string
  ): ChatMessage[] => {
    const idSet = new Set(messageIds);
    const userKey = username.trim().toLowerCase();
    const nowIso = new Date().toISOString();
    return list.map((m) => {
      if (!idSet.has(m.id)) return m;
      const existingReadBy = m.readBy || {};
      if (existingReadBy[userKey]) return m;
      return { ...m, readBy: { ...existingReadBy, [userKey]: nowIso } };
    });
  };

  const handleMarkPublicRead = async (messageIds: string[]) => {
    if (!currentUser || messageIds.length === 0) return;
    setPublicMessages((prev) => applyLocalMarkRead(prev, messageIds, currentUser.username));
    try {
      await markClass10MessagesRead(messageIds, currentUser.username);
    } catch (err) {
      console.warn('Mark public read notice:', err);
    }
  };

  const handleMarkDirectRead = async (chatId: string, messageIds: string[]) => {
    if (!currentUser || !chatId || messageIds.length === 0) return;
    setDmMessageMap((prev) => ({
      ...prev,
      [chatId]: applyLocalMarkRead(prev[chatId] || [], messageIds, currentUser.username),
    }));
    try {
      await markDirectMessagesRead(chatId, messageIds, currentUser.username);
    } catch (err) {
      console.warn('Mark direct read notice:', err);
    }
  };

  // Update profile handler (persisted to Firestore by stable doc id)
  const handleUpdateUser = async (updated: Partial<UserProfile>) => {
    if (!currentUser) return;
    const next = { ...currentUser, ...updated };
    setCurrentUser(next);
    localStorage.setItem('kai_n10_user', JSON.stringify(next));
    try {
      await updateUserProfileInFirestore(currentUser.id, updated);
    } catch (err) {
      console.warn('Update user in firestore notice:', err);
    }
  };

  const handleOpenProfileCard = (user: UserProfile) => {
    setSelectedProfileUser(user);
  };

  const handleRemoveFriendAction = async (targetUsername: string) => {
    if (!currentUser) return;
    try {
      await removeFriend(currentUser.username, targetUsername);
      const nextFriends = (currentUser.friends || []).filter(
        (f) => f.toLowerCase() !== targetUsername.toLowerCase()
      );
      handleUpdateUser({ friends: nextFriends });
    } catch (err) {
      console.warn('removeFriend error:', err);
    }
  };

  const handleToggleBlockAction = async (targetUsername: string, isBlocked: boolean) => {
    if (!currentUser) return;
    try {
      await toggleBlockUser(currentUser.username, targetUsername, isBlocked);
      const targetLower = targetUsername.toLowerCase();
      const currentBlocked = currentUser.blockedUsers || [];
      const nextBlocked = isBlocked
        ? currentBlocked.filter((b) => b !== targetLower)
        : [...currentBlocked, targetLower];
      const nextFriends = (currentUser.friends || []).filter(
        (f) => f.toLowerCase() !== targetLower
      );
      handleUpdateUser({ blockedUsers: nextBlocked, friends: nextFriends });
    } catch (err) {
      console.warn('toggleBlockUser error:', err);
    }
  };

  const handleAddFriendFromCard = async (targetUser: UserProfile) => {
    if (!currentUser) return;
    try {
      await sendFriendRequest(currentUser, targetUser.username);
      handleAddFriendOptimistic(targetUser.username);
    } catch (err) {
      console.warn('sendFriendRequest error:', err);
    }
  };



  // Start direct chat with any registered user from Firestore
  const handleStartChatWithUser = async (targetUser: UserProfile) => {
    if (!currentUser) return;
    if (currentUser.username.toLowerCase() === targetUser.username.toLowerCase()) return;

    const chatId = await createOrGetDirectChatDoc(currentUser, targetUser);
    setActiveChatId(chatId);
    setCurrentTab('chats');
  };

  const unreadCountTotal = directConversations.reduce((sum, c) => sum + c.unreadCount, 0);

  // If not logged in: Show Login Screen over LiquidBackground
  if (!currentUser) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="relative min-h-dvh w-screen overflow-y-auto overflow-x-hidden text-[#F5F5F7]">
          <LiquidBackground />
          <div className="relative z-10 min-h-dvh flex flex-col">
            <LoginScreen onLoginSuccess={handleLoginSuccess} />
          </div>
        </div>
      </MotionConfig>
    );
  }

  const activeConversation = directConversations.find((c) => c.id === activeChatId) || directConversations[0];
  // Real online count: only count users who are actively online with a recent heartbeat
  const onlineCount = Math.max(
    1,
    registeredUsers.filter((u) => isUserTrulyOnline(u, currentUser.username)).length
  );

  const desktopTransitionKey =
    currentTab === 'chats'
      ? `chats-${activeConversation?.id || 'none'}`
      : currentTab;

  const mobileTransitionKey =
    currentTab === 'chats' && activeChatId && activeConversation
      ? `chats-${activeConversation.id}`
      : currentTab;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-dvh w-screen text-[#F5F5F7] font-sans overflow-hidden flex flex-col select-none">
        <LiquidBackground />

        {/* ======================= DESKTOP (lg+) & TABLET (md..lg) GLASS SHELL ======================= */}
        <div className="relative z-10 hidden md:flex flex-col flex-1 min-h-0 w-full max-w-[1160px] mx-auto px-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:p-5 gap-3 lg:gap-4 overflow-hidden">
          <div className="flex flex-1 min-h-0 w-full gap-3 lg:gap-4 overflow-hidden">
            {/* Left Sidebar: Desktop (lg+) only; Tablet uses centered floating bottom dock + drawer */}
            <div className="hidden lg:flex h-full shrink-0">
              <DesktopSidebar
                currentTab={currentTab}
                onSelectTab={setCurrentTab}
                currentUser={currentUser}
                unreadCountTotal={unreadCountTotal + incomingFriendRequests.length}
                onLogout={handleLogout}
              />
            </div>

            {/* Middle Column: Real Registered Members Roster or Real Chats List (hidden on tablet Profile tab for extra space) */}
            <div className={`${currentTab === 'me' ? 'hidden lg:flex' : 'flex'} h-full shrink-0`}>
              <DesktopMiddleList
                currentTab={currentTab}
                conversations={directConversations}
                registeredUsers={registeredUsers}
                currentUser={currentUser}
                activeChatId={activeChatId}
                incomingRequests={incomingFriendRequests}
                onSelectChat={(id) => {
                  setActiveChatId(id);
                }}
                onStartChatWithUser={handleStartChatWithUser}
                onlineCount={onlineCount}
                sentRequests={sentFriendRequests}
                onAddFriend={handleAddFriendOptimistic}
                onInspectUser={handleOpenProfileCard}
              />
            </div>

            {/* Right Column: Main Glass Chat / Profile Panel */}
            <div className="flex-1 min-w-0 h-full glass-panel overflow-hidden flex flex-col">
              <AnimatePresence mode="wait">
                <motion.div
                  key={desktopTransitionKey}
                  initial={{ opacity: 0, scale: 0.98, y: 8, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, scale: 0.985, y: -4, filter: 'blur(6px)' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.85 }}
                  className="flex-1 h-full w-full flex flex-col overflow-hidden"
                >
                  {currentTab === 'public' && (
                    <PublicRoom
                      currentUser={currentUser}
                      messages={publicMessages}
                      onSendMessage={handleSendPublicMessage}
                      onDeleteMessage={handleDeletePublicMessage}
                      onToggleReaction={handleTogglePublicReaction}
                      onMarkRead={handleMarkPublicRead}
                      onlineCount={onlineCount}
                      registeredUsers={registeredUsers}
                      onInspectUser={handleOpenProfileCard}
                    />
                  )}

                  {currentTab === 'chats' && (
                    activeConversation ? (
                      <DirectChatRoom
                        conversation={activeConversation}
                        currentUser={currentUser}
                        messages={dmMessageMap[activeConversation.id] || []}
                        onSendMessage={(text, attachment) => handleSendDirectMessage(activeConversation.id, text, attachment)}
                        onDeleteMessage={(msgId) => handleDeleteDirectMessage(activeConversation.id, msgId)}
                        onToggleReaction={(msgId, emoji) => handleToggleDirectReaction(activeConversation.id, msgId, emoji)}
                        onMarkRead={(ids) => handleMarkDirectRead(activeConversation.id, ids)}
                        registeredUsers={registeredUsers}
                        onInspectUser={handleOpenProfileCard}
                        isParticipantOnline={isUserTrulyOnline(
                          registeredUsers.find(
                            (u) =>
                              u.id.toLowerCase() === activeConversation.participantId.toLowerCase() ||
                              u.username.toLowerCase() === activeConversation.participantName.toLowerCase()
                          ),
                          currentUser.username
                        )}
                      />
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-xs text-[#F5F5F7]/60 p-6 space-y-2">
                        <p className="text-sm font-semibold text-[#F5F5F7]">No active direct chat selected.</p>
                        <p className="text-[#F5F5F7]/55 max-w-xs text-center leading-relaxed">
                          Select a confirmed friend from the list or send a friend request to start an encrypted direct conversation.
                        </p>
                      </div>
                    )
                  )}

                  {currentTab === 'me' && (
                    <MeProfileTab
                      currentUser={currentUser}
                      onUpdateUser={handleUpdateUser}
                      onLogout={handleLogout}
                      onAccountDeleted={handleAccountDeleted}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Floating Bottom Nav on Tablet (md..lg) */}
          <MobileBottomNav
            currentTab={currentTab}
            onSelectTab={(tab) => {
              setCurrentTab(tab);
            }}
            unreadCountTotal={unreadCountTotal + incomingFriendRequests.length}
          />
        </div>

        {/* ======================= MOBILE VIEW (Phones < md) ======================= */}
        <div className="relative z-10 flex md:hidden flex-col flex-1 min-h-0 h-full w-full px-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] sm:px-2.5 gap-1.5 overflow-hidden">
          {/* Active Tab Glass Panel */}
          <div className="flex-1 min-h-0 glass-panel overflow-hidden relative flex flex-col">
            <AnimatePresence mode="wait">
              <motion.div
                key={mobileTransitionKey}
                initial={{ opacity: 0, scale: 0.975, y: 10, filter: 'blur(6px)' }}
                animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.985, y: -6, filter: 'blur(6px)' }}
                transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.82 }}
                className="flex-1 h-full w-full flex flex-col overflow-hidden"
              >
                {currentTab === 'public' && (
                  <PublicRoom
                    currentUser={currentUser}
                    messages={publicMessages}
                    onSendMessage={handleSendPublicMessage}
                    onDeleteMessage={handleDeletePublicMessage}
                    onToggleReaction={handleTogglePublicReaction}
                    onMarkRead={handleMarkPublicRead}
                    onlineCount={onlineCount}
                    registeredUsers={registeredUsers}
                    onInspectUser={handleOpenProfileCard}
                    onOpenDrawer={() => setMobileDrawerOpen(true)}
                  />
                )}

                {currentTab === 'chats' && (
                  activeChatId && activeConversation ? (
                    <DirectChatRoom
                      conversation={activeConversation}
                      currentUser={currentUser}
                      messages={dmMessageMap[activeConversation.id] || []}
                      onSendMessage={(text, attachment) => handleSendDirectMessage(activeConversation.id, text, attachment)}
                      onDeleteMessage={(msgId) => handleDeleteDirectMessage(activeConversation.id, msgId)}
                      onToggleReaction={(msgId, emoji) => handleToggleDirectReaction(activeConversation.id, msgId, emoji)}
                      onMarkRead={(ids) => handleMarkDirectRead(activeConversation.id, ids)}
                      onBack={() => setActiveChatId(null)}
                      registeredUsers={registeredUsers}
                      onInspectUser={handleOpenProfileCard}
                      isParticipantOnline={isUserTrulyOnline(
                        registeredUsers.find(
                          (u) =>
                            u.id.toLowerCase() === activeConversation.participantId.toLowerCase() ||
                            u.username.toLowerCase() === activeConversation.participantName.toLowerCase()
                        ),
                        currentUser.username
                      )}
                    />
                  ) : (
                    <ChatsTab
                      conversations={directConversations}
                      registeredUsers={registeredUsers}
                      currentUser={currentUser}
                      activeChatId={activeChatId}
                      incomingRequests={incomingFriendRequests}
                      onSelectChat={(id) => {
                        setActiveChatId(id);
                      }}
                      onStartChatWithUser={handleStartChatWithUser}
                      sentRequests={sentFriendRequests}
                      onAddFriend={handleAddFriendOptimistic}
                      onInspectUser={handleOpenProfileCard}
                    />
                  )
                )}

                {currentTab === 'me' && (
                  <MeProfileTab
                    currentUser={currentUser}
                    onUpdateUser={handleUpdateUser}
                    onLogout={handleLogout}
                    onAccountDeleted={handleAccountDeleted}
                    onOpenDrawer={() => setMobileDrawerOpen(true)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Floating Mobile Bottom Navigation Dock (Hidden inside active mobile DM for keyboard room) */}
          {!(currentTab === 'chats' && activeChatId && activeConversation) && (
            <MobileBottomNav
              currentTab={currentTab}
              onSelectTab={(tab) => {
                setCurrentTab(tab);
                if (tab === 'chats') {
                  setActiveChatId(null);
                }
              }}
              unreadCountTotal={unreadCountTotal + incomingFriendRequests.length}
            />
          )}
        </div>

        {/* Mobile Slide-In Glass Drawer (Class 10 Members Roster + Quick Sign Out + Credits) */}
        <AnimatePresence>
          {mobileDrawerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 z-50 md:hidden bg-black/45 backdrop-blur-[8px] flex"
            >
              <motion.div
                initial={{ x: '-100%', opacity: 0.6 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '-100%', opacity: 0.5 }}
                transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
                onClick={(e) => e.stopPropagation()}
                className="w-[min(86vw,320px)] h-full glass-modal rounded-l-none rounded-r-[24px] flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/12 shrink-0">
                  <span className="text-sm font-semibold text-[#F5F5F7]">Class 10 Menu</span>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="w-8 h-8 rounded-full glass-btn-ghost flex items-center justify-center cursor-pointer"
                    aria-label="Close drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-hidden">
                  <DesktopMiddleList
                    className="w-full h-full flex flex-col overflow-hidden"
                    currentTab="public"
                    conversations={directConversations}
                    registeredUsers={registeredUsers}
                    currentUser={currentUser}
                    activeChatId={activeChatId}
                    incomingRequests={incomingFriendRequests}
                    onSelectChat={(id) => {
                      setActiveChatId(id);
                      setCurrentTab('chats');
                      setMobileDrawerOpen(false);
                    }}
                    onStartChatWithUser={async (user) => {
                      await handleStartChatWithUser(user);
                      setMobileDrawerOpen(false);
                    }}
                    onlineCount={onlineCount}
                    sentRequests={sentFriendRequests}
                    onAddFriend={handleAddFriendOptimistic}
                    onInspectUser={(u) => {
                      setMobileDrawerOpen(false);
                      handleOpenProfileCard(u);
                    }}
                  />
                </div>

                <div className="p-3.5 border-t border-white/12 bg-black/20 space-y-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      handleLogout();
                    }}
                    className="w-full h-10 px-4 rounded-full text-[13px] font-medium text-[#FF6961] bg-[#FF453A]/12 hover:bg-[#FF453A]/20 border border-[#FF453A]/25 flex items-center justify-center gap-2 transition-all active:scale-96 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log out</span>
                  </button>
                  <p className="text-[10px] text-center text-[#F5F5F7]/50">
                    Created by <span className="text-[#F5F5F7]/80 font-medium">Utkarsh Singh (warrior)</span>
                  </p>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* User Profile Card Modal */}
        <AnimatePresence>
          {selectedProfileUser && (
            <UserProfileCardModal
              targetUser={selectedProfileUser}
              currentUser={currentUser}
              allUsers={registeredUsers}
              onClose={() => setSelectedProfileUser(null)}
              onAddFriend={handleAddFriendFromCard}
              onRemoveFriend={handleRemoveFriendAction}
              onToggleBlock={handleToggleBlockAction}
              onStartChat={handleStartChatWithUser}
              sentRequests={sentFriendRequests}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
