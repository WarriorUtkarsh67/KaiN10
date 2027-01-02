import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import { AppTab, UserProfile, ChatMessage, ChatAttachment, DirectConversation, FriendRequest, StoryItem, AppNotification, isUserTrulyOnline } from './types';
import { LoginScreen } from './components/LoginScreen';
import { ChatsTab } from './components/ChatsTab';
import { DirectChatRoom } from './components/DirectChatRoom';
import { MeProfileTab } from './components/MeProfileTab';
import { SettingsTab } from './components/SettingsTab';
import { StoriesTab, groupStoriesByAuthor } from './components/StoriesView';
import { DesktopSidebar } from './components/DesktopSidebar';
import { DesktopMiddleList } from './components/DesktopMiddleList';
import { MobileBottomNav } from './components/MobileBottomNav';
import { UserProfileCardModal } from './components/UserProfileCardModal';
import { LiquidBackground } from './components/LiquidBackground';
import { NotificationToast, NotificationsSheet } from './components/NotificationsCenter';
import { OfflineIndicator } from './components/PWAInstallButton';
import { sound } from './utils/sound';
import { AppPreferences, loadAppPreferences, saveAppPreferences, getHiddenChatIds } from './utils/preferences';
import {
  BrowserPermissionState,
  loadNotifications,
  saveNotifications,
  isChatMuted,
  playNotificationChime,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  registerNotificationServiceWorker,
  updateAppBadge,
} from './utils/notifications';
import { useBackHandler, useRootBackGuard } from './utils/backHistory';
import {
  publishDirectMessage,
  subscribeToDirectMessages,
  subscribeToRegisteredUsers,
  subscribeToUserChats,
  subscribeToAuthState,
  subscribeToIncomingFriendRequests,
  subscribeToOutgoingFriendRequests,
  subscribeToActiveStories,
  updateUserProfileInFirestore,
  createOrGetDirectChatDoc,
  createGroupChatDoc,
  logoutUser,
  sendHeartbeat,
  setUserPresence,
  removeFriend,
  toggleBlockUser,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  deleteDirectMessage,
  toggleDirectMessageReaction,
  markDirectMessagesRead,
  fetchUserProfileById,
} from './firebase';

const SESSION_USER_KEY = 'kai_chat_user';
const SESSION_ID_KEY = 'kai_chat_session_id';
const LEGACY_SESSION_USER_KEY = 'kai_n10_user';
const LEGACY_SESSION_ID_KEY = 'kai_n10_session_id';

function loadSavedUser(): UserProfile | null {
  try {
    const saved =
      localStorage.getItem(SESSION_USER_KEY) ??
      localStorage.getItem(LEGACY_SESSION_USER_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object' || !parsed.username) return null;
    return {
      ...parsed,
      id: parsed.id || String(parsed.username).trim().toLowerCase(),
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      blockedUsers: Array.isArray(parsed.blockedUsers) ? parsed.blockedUsers : [],
    } as UserProfile;
  } catch {
    return null;
  }
}

function loadSavedSessionId(): string | null {
  try {
    const id =
      localStorage.getItem(SESSION_ID_KEY) ??
      localStorage.getItem(LEGACY_SESSION_ID_KEY);
    return id && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

function saveUserSession(user: UserProfile): void {
  try {
    localStorage.setItem(SESSION_ID_KEY, user.id);
    localStorage.removeItem(LEGACY_SESSION_ID_KEY);
  } catch {
    // Ignore restricted storage errors
  }
  try {
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    localStorage.removeItem(LEGACY_SESSION_USER_KEY);
  } catch {
    // Quota fallback: keep session alive by stripping large inline base64 avatar
    try {
      const slim: UserProfile = {
        ...user,
        avatarUrl:
          user.avatarUrl && user.avatarUrl.startsWith('data:') && user.avatarUrl.length > 20000
            ? undefined
            : user.avatarUrl,
      };
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(slim));
      localStorage.removeItem(LEGACY_SESSION_USER_KEY);
    } catch {
      // Ignore if localStorage is completely blocked
    }
  }
}

function clearUserSession(username?: string, userId?: string): void {
  try {
    localStorage.removeItem(SESSION_USER_KEY);
    localStorage.removeItem(SESSION_ID_KEY);
    localStorage.removeItem(LEGACY_SESSION_USER_KEY);
    localStorage.removeItem(LEGACY_SESSION_ID_KEY);
    if (username) localStorage.removeItem(`kai_sent_reqs_${username}`);
    if (userId) localStorage.removeItem(`kai_sent_reqs_${userId}`);
  } catch {
    // Ignore restricted storage errors
  }
}

export default function App() {
  // 1. Current authenticated user state (persisted locally + hydrated from Firestore)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => loadSavedUser());
  const [isHydratingSession, setIsHydratingSession] = useState<boolean>(
    () => !loadSavedUser() && Boolean(loadSavedSessionId())
  );

  // 2. Navigation State
  const [currentTab, setCurrentTab] = useState<AppTab>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [selectedProfileUser, setSelectedProfileUser] = useState<UserProfile | null>(null);
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(() => loadAppPreferences());
  const [showExitHint, setShowExitHint] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    const saved = loadSavedUser();
    return saved?.id ? loadNotifications(saved.id) : [];
  });
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  const [notifCenterOpen, setNotifCenterOpen] = useState(false);
  const [openInboxNonce, setOpenInboxNonce] = useState(0);
  const [browserPermission, setBrowserPermission] = useState<BrowserPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const exitHintTimerRef = useRef<number | null>(null);
  const tabHistoryRef = useRef<AppTab[]>([]);

  // Live refs for snapshot notification diffing (avoids stale closures)
  const prefsRef = useRef(appPrefs);
  const currentTabRef = useRef(currentTab);
  const activeChatIdRef = useRef(activeChatId);
  const currentUserRef = useRef(currentUser);
  const registeredUsersRef = useRef<UserProfile[]>([]);
  const lastSelfSentAtRef = useRef<Map<string, number>>(new Map());
  const chatsReadyRef = useRef(false);
  const prevChatMsRef = useRef<Map<string, number>>(new Map());
  const reqsReadyRef = useRef(false);
  const prevReqIdsRef = useRef<Set<string>>(new Set());
  const storiesReadyRef = useRef(false);
  const prevStoryIdsRef = useRef<Set<string>>(new Set());
  const prevStoryReactionsRef = useRef<Map<string, Record<string, string[]>>>(new Map());

  useEffect(() => {
    prefsRef.current = appPrefs;
  }, [appPrefs]);
  useEffect(() => {
    currentTabRef.current = currentTab;
  }, [currentTab]);
  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Reload per-user notification history whenever the logged-in user changes
  useEffect(() => {
    chatsReadyRef.current = false;
    prevChatMsRef.current.clear();
    reqsReadyRef.current = false;
    prevReqIdsRef.current.clear();
    storiesReadyRef.current = false;
    prevStoryIdsRef.current.clear();
    prevStoryReactionsRef.current.clear();
    setActiveToast(null);
    setNotifCenterOpen(false);
    if (currentUser?.id) {
      setNotifications(loadNotifications(currentUser.id));
    } else {
      setNotifications([]);
    }
  }, [currentUser?.id]);

  // Sync browser notification permission when window regains focus
  useEffect(() => {
    const syncPerm = () => setBrowserPermission(getBrowserNotificationPermission());
    window.addEventListener('focus', syncPerm);
    registerNotificationServiceWorker();
    return () => window.removeEventListener('focus', syncPerm);
  }, []);

  // Deep-link when user clicks an OS notification handled by /sw.js
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'KAI_NOTIF_CLICK' && event.data?.payload) {
        handleOpenNotificationRef.current(event.data.payload as AppNotification);
      } else if (event.data?.type === 'KAI_NOTIF_MARK_READ' && event.data?.payload?.id) {
        handleMarkNotificationRead(String(event.data.payload.id));
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  const handleOpenNotificationRef = useRef<(n: AppNotification) => void>(() => {});

  const emitNotification = useCallback(
    (
      notif: AppNotification,
      options?: { suppressBanner?: boolean; forceBanner?: boolean }
    ) => {
      const user = currentUserRef.current;
      if (!user?.id) return;
      const prefs = prefsRef.current;

      setNotifications((prev) => {
        if (prev.some((p) => p.id === notif.id)) return prev;
        const next = [notif, ...prev].slice(0, 60);
        saveNotifications(user.id, next);
        return next;
      });

      const showPopup =
        options?.forceBanner || (!options?.suppressBanner && prefs.notificationsEnabled);

      if (showPopup) {
        setActiveToast(notif);
        playNotificationChime();
      }

      if (
        (options?.forceBanner || (!options?.suppressBanner && prefs.browserNotifications)) &&
        getBrowserNotificationPermission() === 'granted' &&
        (options?.forceBanner || document.visibilityState !== 'visible' || !options?.suppressBanner)
      ) {
        showBrowserNotification({
          title: notif.title,
          body: notif.body,
          tag: notif.id,
          data: {
            id: notif.id,
            kind: notif.kind,
            chatId: notif.chatId,
            authorId: notif.authorId,
            requestId: notif.requestId,
          },
          onClick: () => handleOpenNotificationRef.current(notif),
        });
      }
    },
    []
  );

  const handleMarkNotificationRead = useCallback((id: string) => {
    const user = currentUserRef.current;
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      if (user?.id) saveNotifications(user.id, next);
      return next;
    });
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    const user = currentUserRef.current;
    setNotifications((prev) => {
      const next = prev.map((n) => (n.kind === 'message' ? n : { ...n, read: true }));
      if (user?.id) saveNotifications(user.id, next);
      return next;
    });
  }, []);

  const handleRemoveNotification = useCallback((id: string) => {
    const user = currentUserRef.current;
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      if (user?.id) saveNotifications(user.id, next);
      return next;
    });
  }, []);

  const handleClearNotifications = useCallback(() => {
    const user = currentUserRef.current;
    setNotifications((prev) => {
      const next = prev.filter((n) => n.kind === 'message');
      if (user?.id) saveNotifications(user.id, next);
      return next;
    });
  }, []);

  const handleEnableBrowserAlerts = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm === 'granted') {
      const nextPrefs = saveAppPreferences({ browserNotifications: true });
      setAppPrefs(nextPrefs);
    }
  }, []);

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      if (tab === currentTab) return;
      if (tab === 'chats') {
        tabHistoryRef.current = [];
      } else {
        tabHistoryRef.current = [...tabHistoryRef.current.filter((t) => t !== currentTab), currentTab].slice(-6);
      }
      setCurrentTab(tab);
    },
    [currentTab]
  );

  // Guard the root screen against accidental single-tap phone Back exits
  useRootBackGuard(() => {
    setShowExitHint(true);
    if (exitHintTimerRef.current) window.clearTimeout(exitHintTimerRef.current);
    exitHintTimerRef.current = window.setTimeout(() => setShowExitHint(false), 2400);
  });

  useEffect(() => {
    return () => {
      if (exitHintTimerRef.current) window.clearTimeout(exitHintTimerRef.current);
    };
  }, []);

  // Phone / browser Back button navigates inside Kai Chat instead of closing the browser
  useBackHandler(
    Boolean(currentUser) && currentTab !== 'chats',
    () => {
      const prevTab = tabHistoryRef.current.pop();
      setCurrentTab(prevTab || 'chats');
    },
    currentTab === 'stories' ? 'moments' : currentTab
  );
  useBackHandler(
    Boolean(currentUser) && currentTab === 'chats' && Boolean(activeChatId),
    () => {
      setActiveChatId(null);
    },
    'chat'
  );
  useBackHandler(
    Boolean(selectedProfileUser),
    () => {
      setSelectedProfileUser(null);
    },
    'user'
  );

  // 3. Real Users from Firestore (NO fake dummy contacts)
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);

  // 4. Friend Requests State
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequest[]>([]);

  // 5. Real Direct Chat Messages & Stories from Firestore
  const [directConversations, setDirectConversations] = useState<DirectConversation[]>([]);
  const [dmMessageMap, setDmMessageMap] = useState<Record<string, ChatMessage[]>>({});
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [sentFriendRequests, setSentFriendRequests] = useState<string[]>(() => {
    try {
      const savedUser = loadSavedUser();
      if (savedUser) {
        const stored = localStorage.getItem(`kai_sent_reqs_${savedUser.username}`);
        return stored ? JSON.parse(stored) : [];
      }
      return [];
    } catch {
      return [];
    }
  });

  // Real Firebase Auth listener + safe Firestore session hydration on startup
  useEffect(() => {
    let active = true;

    const unsubscribeAuth = subscribeToAuthState((user) => {
      if (!active || !user) return;
      setCurrentUser(user);
      saveUserSession(user);
      setIsHydratingSession(false);
    });

    const savedUser = loadSavedUser();
    const sessionKey = savedUser?.id || savedUser?.username || loadSavedSessionId();

    if (sessionKey) {
      fetchUserProfileById(sessionKey).then((result) => {
        if (!active) return;
        if (result.status === 'found') {
          setCurrentUser(result.user);
          saveUserSession(result.user);
        } else if (result.status === 'missing') {
          // Account confirmed deleted on server (never triggered on offline/cache misses)
          clearUserSession(savedUser?.username, savedUser?.id);
          setCurrentUser(null);
        }
        setIsHydratingSession(false);
      });
    } else {
      setIsHydratingSession(false);
    }

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  // Real-time Firestore subscription to ALL registered users (and keep currentUser fully synced)
  useEffect(() => {
    const unsubscribeUsers = subscribeToRegisteredUsers((users) => {
      registeredUsersRef.current = users;
      setRegisteredUsers(users);

      setCurrentUser((prev) => {
        if (!prev) return null;
        const freshSelf = users.find(
          (u) =>
            u.id.toLowerCase() === prev.id.toLowerCase() ||
            u.username.toLowerCase() === prev.username.toLowerCase()
        );
        if (!freshSelf) return prev;

        const nextFriends = Array.isArray(freshSelf.friends) ? freshSelf.friends : [];
        const nextBlocked = Array.isArray(freshSelf.blockedUsers) ? freshSelf.blockedUsers : [];
        const changed =
          freshSelf.username !== prev.username ||
          freshSelf.classBadge !== prev.classBadge ||
          freshSelf.bio !== prev.bio ||
          freshSelf.avatarUrl !== prev.avatarUrl ||
          freshSelf.avatarColor !== prev.avatarColor ||
          JSON.stringify(nextFriends) !== JSON.stringify(prev.friends || []) ||
          JSON.stringify(nextBlocked) !== JSON.stringify(prev.blockedUsers || []);

        if (!changed) return prev;

        const merged: UserProfile = {
          ...prev,
          id: freshSelf.id,
          username: freshSelf.username,
          classBadge: freshSelf.classBadge,
          bio: freshSelf.bio,
          avatarUrl: freshSelf.avatarUrl,
          avatarColor: freshSelf.avatarColor,
          friends: nextFriends,
          blockedUsers: nextBlocked,
        };
        saveUserSession(merged);
        return merged;
      });
    });

    return () => {
      unsubscribeUsers();
    };
  }, []);

  // Real-time Firestore subscription to incoming friend requests
  useEffect(() => {
    if (!currentUser?.username) return;

    const unsubscribeReqs = subscribeToIncomingFriendRequests(
      currentUser.username,
      (reqs) => {
        if (!reqsReadyRef.current) {
          reqsReadyRef.current = true;
          prevReqIdsRef.current = new Set(reqs.map((r) => r.id));
        } else if (prefsRef.current.notifyFriendRequests) {
          for (const req of reqs) {
            if (!prevReqIdsRef.current.has(req.id)) {
              emitNotification({
                id: `req-${req.id}`,
                kind: 'friend_request',
                title: req.fromUsername,
                body: 'Sent you a friend request',
                avatarColor: req.fromAvatarColor || '#30D158',
                avatarUrl: req.fromAvatarUrl,
                createdAt: req.createdAt || new Date().toISOString(),
                read: false,
                requestId: req.id,
              });
            }
          }
        }
        prevReqIdsRef.current = new Set(reqs.map((r) => r.id));
        setIncomingFriendRequests(reqs);
      }
    );

    return () => {
      unsubscribeReqs();
    };
  }, [currentUser?.username, emitNotification]);

  // Real-time Firestore subscription to outgoing friend requests sent by this user
  useEffect(() => {
    if (!currentUser?.username) return;

    const username = currentUser.username;
    const unsubscribeOutgoing = subscribeToOutgoingFriendRequests(
      username,
      (outgoing) => {
        const cleanOutgoing = Array.from(new Set(outgoing.map((u) => u.toLowerCase())));
        setSentFriendRequests(cleanOutgoing);
        try {
          localStorage.setItem(`kai_sent_reqs_${username}`, JSON.stringify(cleanOutgoing));
        } catch {
          // Ignore restricted storage errors
        }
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
        try {
          localStorage.setItem(`kai_sent_reqs_${currentUser.username}`, JSON.stringify(next));
        } catch {
          // Ignore restricted storage errors
        }
      }
      return next;
    });
  };

  // Real-Time Firestore subscription to user's real direct chats
  useEffect(() => {
    if (!currentUser?.id) return;

    const unsubscribeChats = subscribeToUserChats(currentUser.id, (realChats) => {
      const uniqueChats = Array.from(
        new Map(realChats.map((c) => [c.id, c])).values()
      );

      if (!chatsReadyRef.current) {
        chatsReadyRef.current = true;
        const seed = new Map<string, number>();
        for (const c of uniqueChats) {
          seed.set(c.id, c.lastMessageSortMs || 0);
        }
        prevChatMsRef.current = seed;
      } else {
        const self = currentUserRef.current;
        const selfIdLower = (self?.id || '').toLowerCase();
        const selfNameLower = (self?.username || '').toLowerCase();

        for (const c of uniqueChats) {
          const prevMs = prevChatMsRef.current.get(c.id) ?? 0;
          const nextMs = c.lastMessageSortMs || 0;
          if (nextMs > prevMs && c.lastMessageText && c.lastMessageText !== 'Message deleted') {
            const senderIdLower = (c.lastMessageSenderId || '').toLowerCase();
            const senderNameLower = (c.lastMessageSenderName || '').toLowerCase();
            const lastSelfSent = lastSelfSentAtRef.current.get(c.id) || 0;
            const sentByMe =
              (senderIdLower && senderIdLower === selfIdLower) ||
              (senderNameLower && senderNameLower === selfNameLower) ||
              (!senderIdLower && Date.now() - lastSelfSent < 8000);

            if (!sentByMe && prefsRef.current.notifyMessages && !isChatMuted(c.id)) {
              const isViewingThisChat =
                document.visibilityState === 'visible' &&
                currentTabRef.current === 'chats' &&
                activeChatIdRef.current === c.id;
              const title = c.isGroup
                ? c.groupName || c.participantName
                : c.lastMessageSenderName || c.participantName;
              const body = c.isGroup && c.lastMessageSenderName
                ? `${c.lastMessageSenderName}: ${c.lastMessageText}`
                : c.lastMessageText;

              emitNotification(
                {
                  id: `msg-${c.id}-${nextMs}`,
                  kind: 'message',
                  title,
                  body,
                  avatarColor: c.avatarColor || '#0A84FF',
                  avatarUrl: c.avatarUrl,
                  createdAt: new Date(nextMs).toISOString(),
                  read: isViewingThisChat,
                  chatId: c.id,
                },
                { suppressBanner: isViewingThisChat }
              );
            }
          }
          prevChatMsRef.current.set(c.id, nextMs);
        }
      }

      setDirectConversations(uniqueChats);
    });

    return () => {
      unsubscribeChats();
    };
  }, [currentUser?.id, emitNotification]);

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

  // Real-time Firestore subscription for active Stories (24h)
  useEffect(() => {
    if (!currentUser?.id) return;
    const unsubStories = subscribeToActiveStories((liveStories) => {
      const self = currentUserRef.current;
      const selfIdLower = (self?.id || '').toLowerCase();
      const selfNameLower = (self?.username || '').toLowerCase();

      if (!storiesReadyRef.current) {
        storiesReadyRef.current = true;
        prevStoryIdsRef.current = new Set(liveStories.map((s) => s.id));
        const reactMap = new Map<string, Record<string, string[]>>();
        for (const s of liveStories) {
          reactMap.set(s.id, s.reactions || {});
        }
        prevStoryReactionsRef.current = reactMap;
      } else {
        if (prefsRef.current.notifyMoments) {
          for (const s of liveStories) {
            const isOwnStory =
              s.authorId.toLowerCase() === selfIdLower ||
              s.authorName.toLowerCase() === selfNameLower;

            // New Moment posted by someone else
            if (!isOwnStory && !prevStoryIdsRef.current.has(s.id)) {
              emitNotification({
                id: `moment-new-${s.id}`,
                kind: 'moment_new',
                title: s.authorName,
                body: s.music
                  ? `Posted a Moment with "${s.music.title}"`
                  : 'Posted a new Moment',
                avatarColor: s.authorAvatarColor || '#BF5AF2',
                avatarUrl: s.authorAvatarUrl,
                createdAt: s.createdAt || new Date().toISOString(),
                read: false,
                authorId: s.authorId,
              });
            }

            // New likes / emoji reactions on YOUR Moment
            if (isOwnStory) {
              const prevReactions = prevStoryReactionsRef.current.get(s.id) || {};
              const nextReactions = s.reactions || {};
              for (const [emoji, users] of Object.entries(nextReactions)) {
                if (!Array.isArray(users)) continue;
                const prevSet = new Set(
                  (Array.isArray(prevReactions[emoji]) ? prevReactions[emoji] : []).map((u) =>
                    String(u).toLowerCase()
                  )
                );
                for (const rawReactor of users) {
                  const reactorLower = String(rawReactor).toLowerCase();
                  if (!reactorLower || reactorLower === selfNameLower || prevSet.has(reactorLower)) {
                    continue;
                  }
                  const profile = registeredUsersRef.current.find(
                    (u) => u.username.toLowerCase() === reactorLower
                  );
                  const displayName = profile?.username || String(rawReactor);
                  const isLike = emoji === '❤️';
                  emitNotification({
                    id: `moment-react-${s.id}-${emoji}-${reactorLower}`,
                    kind: isLike ? 'moment_like' : 'moment_reaction',
                    title: displayName,
                    body: isLike ? 'Liked your Moment' : `Reacted ${emoji} to your Moment`,
                    avatarColor: profile?.avatarColor || (isLike ? '#FF375F' : '#BF5AF2'),
                    avatarUrl: profile?.avatarUrl,
                    createdAt: new Date().toISOString(),
                    read: false,
                    authorId: s.authorId,
                    metaEmoji: isLike ? undefined : emoji,
                  });
                }
              }
            }
          }
        }
        prevStoryIdsRef.current = new Set(liveStories.map((s) => s.id));
        const nextMap = new Map<string, Record<string, string[]>>();
        for (const s of liveStories) {
          nextMap.set(s.id, s.reactions || {});
        }
        prevStoryReactionsRef.current = nextMap;
      }

      setStories(liveStories);
    });
    return () => {
      unsubStories();
    };
  }, [currentUser?.id, emitNotification]);

  // Login handler
  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    saveUserSession(user);
    setIsHydratingSession(false);
    sendHeartbeat(user.id);
    sound.playSend();
  };

  // Real Presence: keep heartbeat active while logged in and online status is enabled
  useEffect(() => {
    if (!currentUser?.id) return;

    const userId = currentUser.id;
    if (!appPrefs.showOnlineStatus) {
      setUserPresence(userId, false);
      return;
    }

    sendHeartbeat(userId);

    const interval = setInterval(() => {
      sendHeartbeat(userId);
    }, 25000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat(userId);
      }
    };

    const handleBeforeUnload = () => {
      setUserPresence(userId, false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [currentUser?.id, appPrefs.showOnlineStatus]);

  // Shared session cleanup for logout and account deletion
  const performLogout = async (skipPresence: boolean) => {
    const prevUsername = currentUser?.username;
    const prevId = currentUser?.id;
    const userToSignOut = skipPresence ? undefined : prevId;
    try {
      await logoutUser(userToSignOut);
    } catch (err) {
      console.warn('Logout error:', err);
    }
    setCurrentUser(null);
    setCurrentTab('chats');
    setActiveChatId(null);
    setDirectConversations([]);
    setDmMessageMap({});
    setStories([]);
    setIncomingFriendRequests([]);
    setSentFriendRequests([]);
    setSelectedProfileUser(null);
    setNotifications([]);
    setActiveToast(null);
    setNotifCenterOpen(false);
    clearUserSession(prevUsername, prevId);
  };

  // Logout handler (Real Firebase signOut and set offline)
  const handleLogout = async () => {
    await performLogout(false);
  };

  // Account deleted handler (skips presence write on deleted Firestore document)
  const handleAccountDeleted = async () => {
    await performLogout(true);
  };

  // Send message in Direct Chat (Real Firestore only)
  const handleSendDirectMessage = async (chatId: string, text: string, attachment?: ChatAttachment) => {
    if (!currentUser) return;
    lastSelfSentAtRef.current.set(chatId, Date.now());

    const tempId = `msg-dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newMsg: ChatMessage = {
      id: tempId,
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
      setDmMessageMap((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] || []).filter((m) => m.id !== tempId),
      }));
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
    saveUserSession(next);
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
      await removeFriend(currentUser.id, targetUsername);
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
      await toggleBlockUser(currentUser.id, targetUsername, isBlocked);
      const targetLower = targetUsername.toLowerCase();
      const currentBlocked = currentUser.blockedUsers || [];
      const nextBlocked = isBlocked
        ? currentBlocked.filter((b) => b !== targetLower)
        : Array.from(new Set([...currentBlocked, targetLower]));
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

  // Create a new WhatsApp-style group chat
  const handleCreateGroup = async (name: string, color: string, members: UserProfile[]) => {
    if (!currentUser) return;
    const groupId = await createGroupChatDoc(currentUser, members, name, color);
    setActiveChatId(groupId);
    setCurrentTab('chats');
    sound.playSend();
  };

  // Forward a message into another direct or group chat
  const handleForwardMessage = (targetChatId: string, msg: ChatMessage) => {
    const attachment: ChatAttachment = {
      forwarded: true,
      ...(msg.type ? { type: msg.type } : {}),
      ...(msg.fileId ? { fileId: msg.fileId } : {}),
      ...(msg.fileName ? { fileName: msg.fileName } : {}),
      ...(msg.fileSize !== undefined ? { fileSize: msg.fileSize } : {}),
      ...(msg.mimeType ? { mimeType: msg.mimeType } : {}),
      ...(msg.duration !== undefined ? { duration: msg.duration } : {}),
      ...(msg.sticker ? { sticker: msg.sticker } : {}),
      ...(msg.sharedPostId ? { sharedPostId: msg.sharedPostId } : {}),
      ...(msg.sharedPostCaption ? { sharedPostCaption: msg.sharedPostCaption } : {}),
      ...(msg.sharedPostAuthor ? { sharedPostAuthor: msg.sharedPostAuthor } : {}),
      ...(msg.sharedPostFileId ? { sharedPostFileId: msg.sharedPostFileId } : {}),
      ...(msg.sharedPostType ? { sharedPostType: msg.sharedPostType } : {}),
    };
    handleSendDirectMessage(targetChatId, msg.text || '', attachment);
  };

  // Reply to a story directly in DMs with quoted story preview
  const handleReplyToStory = async (story: StoryItem, text: string) => {
    if (!currentUser || !text.trim()) return;
    const targetUser: UserProfile = registeredUsers.find(
      (u) =>
        u.id.toLowerCase() === story.authorId.toLowerCase() ||
        u.username.toLowerCase() === story.authorName.toLowerCase()
    ) || {
      id: story.authorId,
      username: story.authorName,
      avatarColor: story.authorAvatarColor || '#0A84FF',
      avatarUrl: story.authorAvatarUrl,
      classBadge: 'Member',
      status: 'Offline',
      joinedAt: new Date().toISOString(),
    };
    if (targetUser.id.toLowerCase() === currentUser.id.toLowerCase()) return;
    const chatId = await createOrGetDirectChatDoc(currentUser, targetUser);
    handleSendDirectMessage(chatId, text.trim(), {
      storyReplyId: story.id,
      storyReplyCaption: story.caption || (story.type === 'video' ? 'Video moment' : 'Photo moment'),
    });
    setActiveChatId(chatId);
    setCurrentTab('chats');
  };

  const handleOpenNotification = useCallback(
    (notif: AppNotification) => {
      handleMarkNotificationRead(notif.id);
      setActiveToast((curr) => (curr?.id === notif.id ? null : curr));
      setNotifCenterOpen(false);
      if (notif.kind === 'message' && notif.chatId) {
        setCurrentTab('chats');
        setActiveChatId(notif.chatId);
      } else if (notif.kind === 'friend_request') {
        setCurrentTab('chats');
        setActiveChatId(null);
        setOpenInboxNonce((n) => n + 1);
      } else if (
        notif.kind === 'moment_like' ||
        notif.kind === 'moment_reaction' ||
        notif.kind === 'moment_new'
      ) {
        setCurrentTab('stories');
      }
    },
    [handleMarkNotificationRead]
  );

  useEffect(() => {
    handleOpenNotificationRef.current = handleOpenNotification;
  }, [handleOpenNotification]);

  const handleSendTestNotification = useCallback(() => {
    if (!currentUser) return;
    emitNotification(
      {
        id: `test-${Date.now()}`,
        kind: 'message',
        title: 'Kai Chat',
        body: 'Notifications are working! You will get alerts for messages, requests & Moments.',
        avatarColor: '#0A84FF',
        createdAt: new Date().toISOString(),
        read: false,
      },
      { forceBanner: true }
    );
  }, [currentUser, emitNotification]);

  const unreadByChat = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notifications) {
      if (!n.read && n.kind === 'message' && n.chatId) {
        map.set(n.chatId, (map.get(n.chatId) || 0) + 1);
      }
    }
    return map;
  }, [notifications]);

  const conversationsWithUnread = React.useMemo(
    () =>
      directConversations.map((c) => {
        const extra = unreadByChat.get(c.id) || 0;
        return extra > 0 ? { ...c, unreadCount: Math.max(c.unreadCount, extra) } : c;
      }),
    [directConversations, unreadByChat]
  );

  // Auto-mark message notifications read when user views that chat
  useEffect(() => {
    if (!currentUser?.id || currentTab !== 'chats' || !activeChatId) return;
    if (document.visibilityState !== 'visible') return;
    setNotifications((prev) => {
      const hasUnreadForChat = prev.some(
        (n) => !n.read && n.kind === 'message' && n.chatId === activeChatId
      );
      if (!hasUnreadForChat) return prev;
      const next = prev.map((n) =>
        !n.read && n.kind === 'message' && n.chatId === activeChatId
          ? { ...n, read: true }
          : n
      );
      saveNotifications(currentUser.id, next);
      return next;
    });
  }, [currentUser?.id, currentTab, activeChatId]);

  const bellNotifications = React.useMemo(
    () => notifications.filter((n) => n.kind !== 'message'),
    [notifications]
  );

  const unreadCountTotal = conversationsWithUnread.reduce((sum, c) => sum + c.unreadCount, 0);
  const unreadNotificationsCount = bellNotifications.filter((n) => !n.read).length;
  const totalAppUnread = unreadCountTotal + unreadNotificationsCount;

  // Mirror unread count onto browser tab title and installed app icon badge
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = totalAppUnread > 0 ? `(${totalAppUnread}) Kai Chat` : 'Kai Chat';
    updateAppBadge(totalAppUnread);
  }, [totalAppUnread]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.title = 'Kai Chat';
      updateAppBadge(0);
    };
  }, []);
  const unseenStoriesCount = groupStoriesByAuthor(stories, currentUser?.username || '').filter(
    (g) => g.authorName.toLowerCase() !== (currentUser?.username || '').toLowerCase() && g.hasUnseen
  ).length;

  // Brief glass loading state while rehydrating an existing saved session ID
  if (!currentUser && isHydratingSession) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="relative min-h-dvh w-screen overflow-hidden text-[#F5F5F7] flex items-center justify-center">
          <LiquidBackground />
          <div className="relative z-10 px-6 py-4 glass-panel flex items-center gap-3 text-sm font-medium text-[#F5F5F7]/85">
            <span className="w-4 h-4 rounded-full border-2 border-[#64D2FF] border-t-transparent animate-spin" />
            <span>Restoring your Kai Chat session...</span>
          </div>
        </div>
      </MotionConfig>
    );
  }

  // If not logged in: Show Login Screen over LiquidBackground
  if (!currentUser) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="relative min-h-dvh w-screen overflow-y-auto overflow-x-hidden text-[#F5F5F7]">
          <LiquidBackground />
          <OfflineIndicator />
          <div className="relative z-10 min-h-dvh flex flex-col">
            <LoginScreen onLoginSuccess={handleLoginSuccess} />
          </div>
        </div>
      </MotionConfig>
    );
  }

  const hiddenChatSet = new Set(getHiddenChatIds());
  const activeConversation =
    directConversations.find((c) => c.id === activeChatId) ||
    directConversations.find((c) => !hiddenChatSet.has(c.id));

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
        <OfflineIndicator />

        {/* ======================= DESKTOP (lg+) & TABLET (md..lg) GLASS SHELL ======================= */}
        <div className="relative z-10 hidden md:flex flex-col flex-1 min-h-0 w-full max-w-[1160px] mx-auto px-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:p-5 gap-3 lg:gap-4 overflow-hidden">
          <div className="flex flex-1 min-h-0 w-full gap-3 lg:gap-4 overflow-hidden">
            {/* Left Sidebar: Desktop (lg+) only; Tablet uses centered floating bottom dock */}
            <div className="hidden lg:flex h-full shrink-0">
              <DesktopSidebar
                currentTab={currentTab}
                onSelectTab={handleSelectTab}
                currentUser={currentUser}
                unreadCountTotal={unreadCountTotal + incomingFriendRequests.length}
                unseenStoriesCount={unseenStoriesCount}
                unreadNotificationsCount={unreadNotificationsCount}
                onOpenNotifications={() => setNotifCenterOpen(true)}
                onLogout={handleLogout}
              />
            </div>

            {/* Middle Column: Real Chats List & Directory (only on Chats tab for spacious Feed/Stories/Profile) */}
            {currentTab === 'chats' && (
              <div className="flex h-full shrink-0">
                <DesktopMiddleList
                  conversations={conversationsWithUnread}
                  registeredUsers={registeredUsers}
                  currentUser={currentUser}
                  activeChatId={activeChatId}
                  incomingRequests={incomingFriendRequests}
                  stories={stories}
                  onSelectChat={(id) => {
                    setActiveChatId(id);
                  }}
                  onStartChatWithUser={handleStartChatWithUser}
                  onCreateGroup={handleCreateGroup}
                  onReplyToStory={handleReplyToStory}
                  sentRequests={sentFriendRequests}
                  onAddFriend={handleAddFriendOptimistic}
                  onInspectUser={handleOpenProfileCard}
                  unreadNotificationsCount={unreadNotificationsCount}
                  onOpenNotifications={() => setNotifCenterOpen(true)}
                  openInboxNonce={openInboxNonce}
                />
              </div>
            )}

            {/* Right Column: Main Glass Chat / Feed / Stories / Profile Panel */}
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
                  {currentTab === 'chats' && (
                    activeConversation ? (
                      <DirectChatRoom
                        conversation={activeConversation}
                        allConversations={directConversations}
                        currentUser={currentUser}
                        messages={dmMessageMap[activeConversation.id] || []}
                        onSendMessage={(text, attachment) => handleSendDirectMessage(activeConversation.id, text, attachment)}
                        onForwardMessage={handleForwardMessage}
                        onDeleteMessage={(msgId) => handleDeleteDirectMessage(activeConversation.id, msgId)}
                        onToggleReaction={(msgId, emoji) => handleToggleDirectReaction(activeConversation.id, msgId, emoji)}
                        onMarkRead={(ids) => handleMarkDirectRead(activeConversation.id, ids)}
                        onHideChat={(chatId, hidden) => {
                          if (hidden && activeChatId === chatId) {
                            setActiveChatId(null);
                          }
                        }}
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
                        <p className="text-sm font-semibold text-[#F5F5F7]">No chat selected yet.</p>
                        <p className="text-[#F5F5F7]/55 max-w-xs text-center leading-relaxed">
                          Pick a friend from the list or find someone new to start chatting on Kai Chat.
                        </p>
                      </div>
                    )
                  )}

                  {currentTab === 'stories' && (
                    <StoriesTab
                      stories={stories}
                      currentUser={currentUser}
                      registeredUsers={registeredUsers}
                      onReplyToStory={handleReplyToStory}
                      unreadNotificationsCount={unreadNotificationsCount}
                      onOpenNotifications={() => setNotifCenterOpen(true)}
                    />
                  )}

                  {currentTab === 'me' && (
                    <MeProfileTab
                      currentUser={currentUser}
                      onUpdateUser={handleUpdateUser}
                      onLogout={handleLogout}
                      onAccountDeleted={handleAccountDeleted}
                    />
                  )}

                  {currentTab === 'settings' && (
                    <SettingsTab
                      currentUser={currentUser}
                      onOpenProfile={() => handleSelectTab('me')}
                      onLogout={handleLogout}
                      onPreferencesChange={setAppPrefs}
                      onSendTestNotification={handleSendTestNotification}
                      onBrowserPermissionChange={setBrowserPermission}
                      unreadNotificationsCount={unreadNotificationsCount}
                      onOpenNotifications={() => setNotifCenterOpen(true)}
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
              handleSelectTab(tab);
            }}
            unreadCountTotal={unreadCountTotal + incomingFriendRequests.length}
            unseenStoriesCount={unseenStoriesCount}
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
                {currentTab === 'chats' && (
                  activeChatId && activeConversation ? (
                    <DirectChatRoom
                      conversation={activeConversation}
                      allConversations={directConversations}
                      currentUser={currentUser}
                      messages={dmMessageMap[activeConversation.id] || []}
                      onSendMessage={(text, attachment) => handleSendDirectMessage(activeConversation.id, text, attachment)}
                      onForwardMessage={handleForwardMessage}
                      onDeleteMessage={(msgId) => handleDeleteDirectMessage(activeConversation.id, msgId)}
                      onToggleReaction={(msgId, emoji) => handleToggleDirectReaction(activeConversation.id, msgId, emoji)}
                      onMarkRead={(ids) => handleMarkDirectRead(activeConversation.id, ids)}
                      onHideChat={(chatId, hidden) => {
                        if (hidden && activeChatId === chatId) {
                          setActiveChatId(null);
                        }
                      }}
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
                      conversations={conversationsWithUnread}
                      registeredUsers={registeredUsers}
                      currentUser={currentUser}
                      activeChatId={activeChatId}
                      incomingRequests={incomingFriendRequests}
                      stories={stories}
                      onSelectChat={(id) => {
                        setActiveChatId(id);
                      }}
                      onStartChatWithUser={handleStartChatWithUser}
                      onCreateGroup={handleCreateGroup}
                      onReplyToStory={handleReplyToStory}
                      sentRequests={sentFriendRequests}
                      onAddFriend={handleAddFriendOptimistic}
                      onInspectUser={handleOpenProfileCard}
                      unreadNotificationsCount={unreadNotificationsCount}
                      onOpenNotifications={() => setNotifCenterOpen(true)}
                      openInboxNonce={openInboxNonce}
                    />
                  )
                )}

                {currentTab === 'stories' && (
                  <StoriesTab
                    stories={stories}
                    currentUser={currentUser}
                    registeredUsers={registeredUsers}
                    onReplyToStory={handleReplyToStory}
                    unreadNotificationsCount={unreadNotificationsCount}
                    onOpenNotifications={() => setNotifCenterOpen(true)}
                  />
                )}

                {currentTab === 'me' && (
                  <MeProfileTab
                    currentUser={currentUser}
                    onUpdateUser={handleUpdateUser}
                    onLogout={handleLogout}
                    onAccountDeleted={handleAccountDeleted}
                  />
                )}

                {currentTab === 'settings' && (
                  <SettingsTab
                    currentUser={currentUser}
                    onOpenProfile={() => handleSelectTab('me')}
                    onLogout={handleLogout}
                    onPreferencesChange={setAppPrefs}
                    onSendTestNotification={handleSendTestNotification}
                    onBrowserPermissionChange={setBrowserPermission}
                    unreadNotificationsCount={unreadNotificationsCount}
                    onOpenNotifications={() => setNotifCenterOpen(true)}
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
                handleSelectTab(tab);
                if (tab === 'chats') {
                  setActiveChatId(null);
                }
              }}
              unreadCountTotal={unreadCountTotal + incomingFriendRequests.length}
              unseenStoriesCount={unseenStoriesCount}
            />
          )}
        </div>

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

        {/* Full-width WhatsApp-style Top Heads-Up Notification Banner */}
        <NotificationToast
          notification={activeToast}
          onDismiss={() => setActiveToast(null)}
          onOpen={handleOpenNotification}
          onMarkRead={handleMarkNotificationRead}
          onQuickReply={async (chatId, text, notifId) => {
            handleMarkNotificationRead(notifId);
            await handleSendDirectMessage(chatId, text);
          }}
          onAcceptRequest={async (requestId, notifId) => {
            handleMarkNotificationRead(notifId);
            if (!currentUser) return;
            const req = incomingFriendRequests.find((r) => r.id === requestId);
            if (!req) return;
            try {
              await acceptFriendRequest(req, currentUser.username);
              sound.playSend();
            } catch (err) {
              console.warn('acceptFriendRequest banner error:', err);
            }
          }}
          onDeclineRequest={async (requestId, notifId) => {
            handleMarkNotificationRead(notifId);
            try {
              await declineFriendRequest(requestId);
            } catch (err) {
              console.warn('declineFriendRequest banner error:', err);
            }
          }}
        />

        {/* Notification Center Drawer/Sheet */}
        <NotificationsSheet
          open={notifCenterOpen}
          notifications={bellNotifications}
          browserPermission={browserPermission}
          browserAlertsEnabled={appPrefs.browserNotifications}
          onClose={() => setNotifCenterOpen(false)}
          onOpenNotification={handleOpenNotification}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onClearAll={handleClearNotifications}
          onRemoveOne={handleRemoveNotification}
          onEnableBrowserAlerts={handleEnableBrowserAlerts}
        />

        {/* Double-back exit hint (phone Back button guard on home screen) */}
        <AnimatePresence>
          {showExitHint && (
            <motion.div
              key="exit-back-hint"
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              role="status"
              aria-live="polite"
              className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[10000] pointer-events-none px-4 py-2 rounded-full bg-[#14141F]/92 backdrop-blur-xl border border-white/20 shadow-[0_12px_36px_rgba(0,0,0,0.6)] text-xs font-medium text-white whitespace-nowrap"
            >
              Press back again to exit
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
