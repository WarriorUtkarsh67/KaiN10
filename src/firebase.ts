import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  deleteUser,
  updatePassword,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import {
  initializeFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  deleteDoc,
  getDocs,
  writeBatch,
  increment,
  deleteField,
  enableNetwork,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import {
  ChatMessage,
  UserProfile,
  DirectConversation,
  FriendRequest,
  StoryItem,
  StoryMusic,
  FeedPost,
  PostComment,
} from './types';

// Initialize Firebase App
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// CRITICAL: Initialize Firestore with ignoreUndefinedProperties, auto long-polling fallback
// (prevents WebChannel [code=unavailable] failures behind strict proxies/iframes), and custom databaseId
export const db = initializeFirestore(
  app,
  {
    ignoreUndefinedProperties: true,
    experimentalAutoDetectLongPolling: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Trigger immediate Firestore reconnection when the browser regains connectivity
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    enableNetwork(db).catch(() => {});
  });
}

// Explicitly persist Firebase Auth across browser/tab closes
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore if browser storage persistence is restricted (e.g. strict private mode)
});

/**
 * Converts a username or identifier into a Firestore-rule-safe document ID
 * matching ^[a-zA-Z0-9_-]+$ (max 64 chars).
 */
export function toSafeDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return (cleaned || `u_${Date.now().toString(36)}`).slice(0, 64);
}

/**
 * Resolves a user document reference + snapshot by exact doc ID, safe ID, or usernameLower alias.
 */
async function resolveUserDoc(idOrUsername: string) {
  const rawLower = idOrUsername.trim().toLowerCase();
  const safeId = toSafeDocId(idOrUsername);

  const candidates = Array.from(new Set([rawLower, safeId])).filter((id) =>
    /^[a-zA-Z0-9_-]{1,128}$/.test(id)
  );

  for (const id of candidates) {
    const ref = doc(db, 'users', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { ref, snap, id: snap.id };
    }
  }

  const aliasSnap = await getDocs(
    query(collection(db, 'users'), where('usernameLower', '==', rawLower), limit(1))
  );
  if (!aliasSnap.empty) {
    const first = aliasSnap.docs[0];
    return { ref: first.ref, snap: first, id: first.id };
  }

  return null;
}

/**
 * Fetches a full UserProfile from Firestore for session hydration on page load.
 * Distinguishes between confirmed non-existence and offline cache misses.
 */
export async function fetchUserProfileById(
  idOrUsername: string
): Promise<{ status: 'found'; user: UserProfile } | { status: 'missing' } | { status: 'offline' }> {
  if (!idOrUsername || !idOrUsername.trim()) return { status: 'missing' };

  try {
    const rawLower = idOrUsername.trim().toLowerCase();
    const safeId = toSafeDocId(idOrUsername);
    const isSafeRaw = /^[a-zA-Z0-9_-]{1,128}$/.test(rawLower);
    const primaryId = isSafeRaw ? rawLower : safeId;

    const primaryRef = doc(db, 'users', primaryId);
    const primarySnap = await getDoc(primaryRef);

    let snap = primarySnap.exists() ? primarySnap : null;
    if (!snap) {
      const aliasSnap = await getDocs(
        query(collection(db, 'users'), where('usernameLower', '==', rawLower), limit(1))
      );
      if (!aliasSnap.empty) {
        snap = aliasSnap.docs[0];
      }
    }

    if (!snap) {
      // Never log out a user based on an offline/cache miss
      if (primarySnap.metadata.fromCache) {
        return { status: 'offline' };
      }
      return { status: 'missing' };
    }

    const data = snap.data();
    return {
      status: 'found',
      user: {
        id: snap.id,
        uid: data.uid || `u_${snap.id}`,
        username: data.username || snap.id,
        avatarColor: data.avatarColor || '#4A7DFF',
        avatarUrl: data.avatarUrl || undefined,
        classBadge: data.classBadge || 'Member',
        status: 'Online',
        isOnline: true,
        lastSeen: data.lastSeen || new Date().toISOString(),
        bio: data.bio || '',
        friends: Array.isArray(data.friends) ? data.friends : [],
        blockedUsers: Array.isArray(data.blockedUsers) ? data.blockedUsers : [],
        joinedAt: data.createdAt || new Date().toISOString(),
      },
    };
  } catch (err) {
    console.warn('Session hydration notice:', err);
    return { status: 'offline' };
  }
}

/**
 * Removes undefined properties from objects recursively before writing to Firestore
 */
function cleanForFirestore(obj: any): any {
  if (Array.isArray(obj)) return obj.map(cleanForFirestore);
  if (obj && typeof obj === 'object' && !(obj instanceof Date)) {
    const out: any = {};
    for (const k in obj) {
      if (obj[k] !== undefined) {
        out[k] = cleanForFirestore(obj[k]);
      }
    }
    return out;
  }
  return obj;
}

/**
 * Maps clean username to internal Firebase Auth email
 */
function usernameToInternalEmail(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return `${clean}@kain10.internal`;
}

export const SECURITY_QUESTIONS: string[] = [
  'What was the name of your first school?',
  'What is your favorite subject?',
  'What is your pet\'s name?',
  'What city were you born in?',
  'What is your favorite teacher\'s name?',
];

/**
 * Generates a cryptographically random one-time recovery code (e.g., KAI-A7K2-M9P4)
 */
export function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `KAI-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

/**
 * Computes SHA-256 hash for recovery answers or codes (normalized uppercase/lowercase safe)
 */
export async function hashRecoveryValue(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  return hashPassword(`recovery_${normalized}`);
}

/**
 * Computes SHA-256 password hash securely using Web Crypto API
 */
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + '_kain10_salt');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 2. REAL FIREBASE AUTH (Username & Password):
 * Uses firebase/auth and stores user credentials securely in Firestore users collection.
 * When a user logs in, checks if username exists in Firestore users collection.
 * If new and registering: creates user (using username as identifier, no email) and saves to users collection.
 * If exists: verifies password.
 * Throws an error if account does not exist or password is wrong.
 */
export async function authenticateWithUsernameAndPassword(
  username: string,
  password: string,
  isRegistering: boolean,
  recoverySetup?: { securityQuestion?: string; securityAnswer?: string }
): Promise<{ success: boolean; user?: UserProfile; recoveryCode?: string; error?: string }> {
  const trimmedUser = username.trim();
  const usernameLower = trimmedUser.toLowerCase();
  const internalEmail = usernameToInternalEmail(trimmedUser);

  try {
    const safeId = toSafeDocId(trimmedUser);
    let userDocRef = doc(db, 'users', safeId);
    const existing = await resolveUserDoc(trimmedUser);
    let userSnapshot = existing ? existing.snap : await getDoc(userDocRef);
    let resolvedId = existing ? existing.id : safeId;
    if (existing) {
      userDocRef = existing.ref;
    }

    if (userSnapshot.exists()) {
      // User account exists in Firestore
      if (isRegistering) {
        return { success: false, error: 'Username is already taken.' };
      }

      const data = userSnapshot.data();
      const inputHash = await hashPassword(password);

      // Verify the password
      if (data.passwordHash && data.passwordHash !== inputHash) {
        return { success: false, error: 'Invalid password.' };
      }

      // Update real online status and lastSeen
      try {
        await updateDoc(userDocRef, {
          isOnline: true,
          lastSeen: new Date().toISOString(),
        });
      } catch (e) {
        console.warn('Notice updating presence on login:', e);
      }

      // Also invoke firebase/auth using original doc id email
      try {
        await signInWithEmailAndPassword(auth, usernameToInternalEmail(resolvedId), password);
      } catch {
        // Firebase Auth email provider may be restricted on some GCP projects, Firestore validation is primary
      }

      const userProfile: UserProfile = {
        id: resolvedId,
        uid: data.uid || `u_${resolvedId}`,
        username: data.username || trimmedUser,
        avatarColor: data.avatarColor || '#4A7DFF',
        avatarUrl: data.avatarUrl || undefined,
        classBadge: data.classBadge || 'Member',
        status: 'Online',
        isOnline: true,
        lastSeen: new Date().toISOString(),
        bio: data.bio || "Hey there! I'm on Kai Chat.",
        friends: data.friends || [],
        blockedUsers: data.blockedUsers || [],
        joinedAt: data.createdAt || new Date().toISOString(),
      };

      return { success: true, user: userProfile };
    } else {
      // User does NOT exist in Firestore
      if (!isRegistering) {
        return {
          success: false,
          error: 'Account does not exist.',
        };
      }

      if (password.length < 4) {
        return { success: false, error: 'Password must be at least 4 characters.' };
      }

      // Attempt firebase/auth creation
      let authUid = `u_${resolvedId}`;
      try {
        const cred = await createUserWithEmailAndPassword(auth, internalEmail, password);
        authUid = cred.user.uid;
      } catch {
        // Fallback UID when Auth email provider is disabled
      }

      const avatarColors = ['#4A7DFF', '#3B82F6', '#8B5CF6', '#06B6D4', '#10B981', '#EC4899'];
      const randomColor = avatarColors[Math.floor(Math.random() * avatarColors.length)];
      const passwordHash = await hashPassword(password);
      const recoveryCode = generateRecoveryCode();
      const recoveryCodeHash = await hashRecoveryValue(recoveryCode);
      const nowIso = new Date().toISOString();

      const hasQuestion =
        Boolean(recoverySetup?.securityQuestion?.trim()) &&
        Boolean(recoverySetup?.securityAnswer?.trim());

      const newUserData = cleanForFirestore({
        uid: authUid,
        username: trimmedUser,
        usernameLower,
        passwordHash,
        avatarColor: randomColor,
        classBadge: 'Member',
        status: 'Online',
        isOnline: true,
        lastSeen: nowIso,
        bio: "Hey there! I'm on Kai Chat.",
        friends: [],
        createdAt: nowIso,
        recoveryCodeHash,
        securityQuestion: hasQuestion ? recoverySetup?.securityQuestion?.trim() : undefined,
        securityAnswerHash: hasQuestion
          ? await hashRecoveryValue(recoverySetup?.securityAnswer || '')
          : undefined,
      });

      await setDoc(userDocRef, newUserData);

      const userProfile: UserProfile = {
        id: resolvedId,
        uid: authUid,
        username: trimmedUser,
        avatarColor: randomColor,
        classBadge: 'Member',
        status: 'Online',
        isOnline: true,
        lastSeen: nowIso,
        bio: "Hey there! I'm on Kai Chat.",
        friends: [],
        joinedAt: newUserData.createdAt,
      };

      return { success: true, user: userProfile, recoveryCode };
    }
  } catch (error: any) {
    console.error('Firebase Auth error:', error);
    return { success: false, error: error.message || 'Authentication error occurred.' };
  }
}

/**
 * Real Presence: Sets user presence in Firestore
 */
export async function setUserPresence(userIdOrUsername: string, isOnline: boolean): Promise<void> {
  if (!userIdOrUsername) return;
  try {
    const resolved = await resolveUserDoc(userIdOrUsername);
    if (!resolved) return;
    await updateDoc(resolved.ref, {
      isOnline,
      lastSeen: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Presence update error:', err);
  }
}

/**
 * Real Presence: Sends a heartbeat while user is actively connected
 */
export async function sendHeartbeat(userIdOrUsername: string): Promise<void> {
  if (!userIdOrUsername) return;
  try {
    const resolved = await resolveUserDoc(userIdOrUsername);
    if (!resolved) return;
    await updateDoc(resolved.ref, {
      isOnline: true,
      lastSeen: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Presence heartbeat error:', err);
  }
}

/**
 * Sign out from real Firebase Auth and set presence to offline
 */
export async function logoutUser(username?: string): Promise<void> {
  if (username) {
    await setUserPresence(username, false);
  }
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('SignOut notice:', err);
  }
}

/**
 * Subscribe to real Firebase Auth state changes
 */
export function subscribeToAuthState(
  onUserChanged: (user: UserProfile | null) => void
): () => void {
  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (firebaseUser && firebaseUser.email) {
      const usernameLower = firebaseUser.email.replace('@kain10.internal', '');
      try {
        let resolved = await resolveUserDoc(usernameLower);
        if (!resolved) {
          const uidSnap = await getDocs(
            query(collection(db, 'users'), where('uid', '==', firebaseUser.uid), limit(1))
          );
          if (!uidSnap.empty) {
            const first = uidSnap.docs[0];
            resolved = { ref: first.ref, snap: first, id: first.id };
          }
        }
        if (resolved && resolved.snap.exists()) {
          const data = resolved.snap.data();
          onUserChanged({
            id: resolved.id,
            uid: firebaseUser.uid,
            username: data.username || resolved.id,
            avatarColor: data.avatarColor || '#4A7DFF',
            avatarUrl: data.avatarUrl || undefined,
            classBadge: data.classBadge || 'Member',
            status: 'Online',
            isOnline: true,
            lastSeen: new Date().toISOString(),
            bio: data.bio || '',
            friends: Array.isArray(data.friends) ? data.friends : [],
            blockedUsers: Array.isArray(data.blockedUsers) ? data.blockedUsers : [],
            joinedAt: data.createdAt || new Date().toISOString(),
          });
          return;
        }
      } catch (err) {
        console.warn('Error reading user profile on auth change:', err);
      }
    }
  });
}

/**
 * 3. REAL FIRESTORE DATABASE:
 * Real-time subscription to Class 10 public room messages in Firestore (rooms/class-10/messages)
 */
export function subscribeToClass10Messages(
  onUpdate: (messages: ChatMessage[]) => void
): () => void {
  try {
    const messagesCollection = collection(db, 'rooms', 'class-10', 'messages');
    const q = query(messagesCollection, orderBy('createdAt', 'asc'), limit(200));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ChatMessage[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        onUpdate(list);
      },
      (error) => {
        console.warn('Class 10 Firestore Snapshot notice:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('Failed to attach Class 10 message listener:', err);
    return () => {};
  }
}

/**
 * 3. REAL FIRESTORE DATABASE:
 * Publish message to Class 10 public room in Firestore (rooms/class-10/messages)
 */
export async function publishClass10Message(message: Omit<ChatMessage, 'id'>): Promise<string> {
  const messagesCollection = collection(db, 'rooms', 'class-10', 'messages');
  const docRef = await addDoc(messagesCollection, cleanForFirestore({
    text: message.text || '',
    senderId: message.senderId,
    senderName: message.senderName,
    senderAvatarColor: message.senderAvatarColor,
    senderAvatarUrl: message.senderAvatarUrl,
    targetId: 'class-10',
    createdAt: message.createdAt || new Date().toISOString(),
    imageUrl: message.imageUrl,
    attachmentUrl: message.attachmentUrl,
    attachmentName: message.attachmentName,
    attachmentType: message.attachmentType,
    sticker: message.sticker,
    type: message.type,
    fileId: message.fileId,
    fileName: message.fileName,
    fileSize: message.fileSize,
    mimeType: message.mimeType,
  }));
  return docRef.id;
}

/**
 * Shared helper to toggle an emoji reaction for a user on any message document
 */
async function toggleMessageReactionAtRef(
  msgRef: ReturnType<typeof doc>,
  emoji: string,
  username: string
): Promise<void> {
  const userKey = username.trim().toLowerCase();
  if (!userKey || !emoji) return;

  const snap = await getDoc(msgRef);
  if (!snap.exists()) return;

  const raw = snap.data().reactions;
  const current: Record<string, string[]> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};

  const existingList = Array.isArray(current[emoji])
    ? current[emoji].map((u: string) => String(u).toLowerCase())
    : [];

  const hasReacted = existingList.includes(userKey);
  const nextList = hasReacted
    ? existingList.filter((u) => u !== userKey)
    : Array.from(new Set([...existingList, userKey]));

  if (nextList.length === 0) {
    delete current[emoji];
  } else {
    current[emoji] = nextList;
  }

  // Enforce rules limit (max 20 distinct emoji keys)
  const keys = Object.keys(current);
  if (keys.length > 20) {
    return;
  }

  await updateDoc(msgRef, { reactions: current });
}

/**
 * Delete a message from the Class 10 public room
 */
export async function deleteClass10Message(messageId: string): Promise<void> {
  if (!messageId || messageId.startsWith('msg-')) return;
  await deleteDoc(doc(db, 'rooms', 'class-10', 'messages', messageId));
}

/**
 * Toggle an emoji reaction on a Class 10 public room message
 */
export async function toggleClass10MessageReaction(
  messageId: string,
  emoji: string,
  username: string
): Promise<void> {
  if (!messageId || messageId.startsWith('msg-')) return;
  await toggleMessageReactionAtRef(
    doc(db, 'rooms', 'class-10', 'messages', messageId),
    emoji,
    username
  );
}

/**
 * Shared helper to mark multiple messages as read in one atomic batch
 * using merge writes so keys with hyphens/underscores are safe and never overwrite others
 */
async function markMessagesReadBatch(
  refs: ReturnType<typeof doc>[],
  username: string
): Promise<void> {
  const userKey = username.trim().toLowerCase();
  if (!userKey || refs.length === 0) return;

  const nowIso = new Date().toISOString();
  // Commit in chunks of 400 to stay safely under Firestore's 500-op batch limit
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    const slice = refs.slice(i, i + 400);
    for (const ref of slice) {
      batch.set(ref, { readBy: { [userKey]: nowIso } }, { merge: true });
    }
    await batch.commit();
  }
}

/**
 * Mark Class 10 public room messages as read by username
 */
export async function markClass10MessagesRead(
  messageIds: string[],
  username: string
): Promise<void> {
  const validIds = messageIds.filter((id) => Boolean(id) && !id.startsWith('msg-'));
  if (validIds.length === 0) return;
  const refs = validIds.map((id) => doc(db, 'rooms', 'class-10', 'messages', id));
  await markMessagesReadBatch(refs, username);
}

/**
 * Real-time subscription to ALL real users registered in Firestore users collection
 */
export function subscribeToRegisteredUsers(
  onUpdate: (users: UserProfile[]) => void
): () => void {
  try {
    const usersCollection = collection(db, 'users');
    const unsubscribe = onSnapshot(
      usersCollection,
      (snapshot) => {
        const userList: UserProfile[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: data.uid || `u_${d.id}`,
            username: data.username || d.id,
            avatarColor: data.avatarColor || '#4A7DFF',
            avatarUrl: data.avatarUrl || undefined,
            classBadge: data.classBadge || 'Member',
            status: (data.status as 'Online' | 'Offline' | 'Away' | 'In Class') || 'Online',
            isOnline: data.isOnline === true,
            lastSeen: data.lastSeen || data.createdAt || null,
            bio: data.bio || '',
            friends: data.friends || [],
            blockedUsers: data.blockedUsers || [],
            joinedAt: data.createdAt || new Date().toISOString(),
          };
        });
        onUpdate(userList);
      },
      (error) => {
        console.warn('Users collection listener notice:', error);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('Failed to attach registered users listener:', err);
    return () => {};
  }
}

/**
 * Real-time subscription to Direct Chat messages in Firestore
 */
export function subscribeToDirectMessages(
  chatId: string,
  onUpdate: (messages: ChatMessage[]) => void
): () => void {
  try {
    const messagesCollection = collection(db, 'chats', chatId, 'messages');
    const q = query(messagesCollection, orderBy('createdAt', 'asc'), limit(200));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ChatMessage[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        onUpdate(list);
      },
      (error) => {
        console.warn('Direct Chat Firestore Snapshot notice:', error);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('Failed to attach DM message listener:', err);
    return () => {};
  }
}

/**
 * Publish message to Direct Chat in Firestore and update chat metadata
 */
export async function publishDirectMessage(
  chatId: string,
  message: Omit<ChatMessage, 'id'>
): Promise<string> {
  const messagesCollection = collection(db, 'chats', chatId, 'messages');
  const docRef = await addDoc(messagesCollection, cleanForFirestore({
    text: message.text || '',
    senderId: message.senderId,
    senderName: message.senderName,
    senderAvatarColor: message.senderAvatarColor,
    senderAvatarUrl: message.senderAvatarUrl,
    targetId: chatId,
    createdAt: message.createdAt || new Date().toISOString(),
    imageUrl: message.imageUrl,
    attachmentUrl: message.attachmentUrl,
    attachmentName: message.attachmentName,
    attachmentType: message.attachmentType,
    sticker: message.sticker,
    type: message.type,
    fileId: message.fileId,
    fileName: message.fileName,
    fileSize: message.fileSize,
    mimeType: message.mimeType,
    duration: message.duration,
    replyToId: message.replyToId,
    replyToSender: message.replyToSender,
    replyToText: message.replyToText ? message.replyToText.slice(0, 500) : undefined,
    forwarded: message.forwarded,
    expiresAt: message.expiresAt,
    callKind: message.callKind,
    sharedPostId: message.sharedPostId,
    sharedPostCaption: message.sharedPostCaption ? message.sharedPostCaption.slice(0, 500) : undefined,
    sharedPostAuthor: message.sharedPostAuthor,
    sharedPostFileId: message.sharedPostFileId,
    sharedPostType: message.sharedPostType,
    storyReplyId: message.storyReplyId,
    storyReplyCaption: message.storyReplyCaption ? message.storyReplyCaption.slice(0, 500) : undefined,
  }));

  let previewText = message.text;
  if (!previewText) {
    if (message.sticker) {
      previewText = `${message.sticker} Sticker`;
    } else if (message.type === 'audio' || message.attachmentType === 'audio') {
      previewText = '🎤 Voice note';
    } else if (message.type === 'call') {
      previewText = message.callKind === 'video' ? '📹 Video call' : '📞 Voice call';
    } else if (message.sharedPostId) {
      previewText = `Shared a post by ${message.sharedPostAuthor || 'friend'}`;
    } else if (message.type === 'video' || message.attachmentType === 'video') {
      previewText = 'Sent a video';
    } else if (message.type === 'file' || message.attachmentType === 'file') {
      previewText = message.fileName ? `Sent ${message.fileName}` : 'Sent a file';
    } else if (message.type === 'image' || message.attachmentType === 'image' || message.imageUrl) {
      previewText = 'Sent an image';
    }
  }

  // Update parent chat doc
  const chatDocRef = doc(db, 'chats', chatId);
  await setDoc(
    chatDocRef,
    cleanForFirestore({
      lastMessageText: (previewText || 'Message').slice(0, 500),
      lastMessageTime: new Date().toISOString(),
      lastMessageSenderId: message.senderId,
      lastMessageSenderName: (message.senderName || 'Friend').slice(0, 64),
    }),
    { merge: true }
  );

  return docRef.id;
}

/**
 * Delete a message from a direct/group chat and refresh parent chat preview if needed
 */
export async function deleteDirectMessage(
  chatId: string,
  messageId: string
): Promise<void> {
  if (!chatId || !messageId || messageId.startsWith('msg-dm-')) return;
  await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));

  try {
    const latestSnap = await getDocs(
      query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(1)
      )
    );
    const chatDocRef = doc(db, 'chats', chatId);
    if (latestSnap.empty) {
      await updateDoc(chatDocRef, {
        lastMessageText: 'Message deleted',
        lastMessageTime: new Date().toISOString(),
      });
    } else {
      const latest = latestSnap.docs[0].data();
      let previewText = latest.text || '';
      if (!previewText) {
        if (latest.sticker) {
          previewText = `${latest.sticker} Sticker`;
        } else if (latest.type === 'audio' || latest.attachmentType === 'audio') {
          previewText = '🎤 Voice note';
        } else if (latest.type === 'call') {
          previewText = latest.callKind === 'video' ? '📹 Video call' : '📞 Voice call';
        } else if (latest.sharedPostId) {
          previewText = 'Shared a post';
        } else if (latest.type === 'video' || latest.attachmentType === 'video') {
          previewText = 'Sent a video';
        } else if (latest.type === 'file' || latest.attachmentType === 'file') {
          previewText = latest.fileName ? `Sent ${latest.fileName}` : 'Sent a file';
        } else if (latest.type === 'image' || latest.attachmentType === 'image' || latest.imageUrl) {
          previewText = 'Sent an image';
        }
      }
      await updateDoc(chatDocRef, cleanForFirestore({
        lastMessageText: (previewText || 'Message').slice(0, 500),
        lastMessageTime: latest.createdAt || new Date().toISOString(),
        lastMessageSenderId: latest.senderId || undefined,
        lastMessageSenderName: latest.senderName ? String(latest.senderName).slice(0, 64) : undefined,
      }));
    }
  } catch {
    // Best-effort preview refresh
  }
}

/**
 * Toggle an emoji reaction on a direct chat message
 */
export async function toggleDirectMessageReaction(
  chatId: string,
  messageId: string,
  emoji: string,
  username: string
): Promise<void> {
  if (!chatId || !messageId || messageId.startsWith('msg-dm-')) return;
  await toggleMessageReactionAtRef(
    doc(db, 'chats', chatId, 'messages', messageId),
    emoji,
    username
  );
}

/**
 * Mark direct chat messages as read by username
 */
export async function markDirectMessagesRead(
  chatId: string,
  messageIds: string[],
  username: string
): Promise<void> {
  if (!chatId) return;
  const validIds = messageIds.filter((id) => Boolean(id) && !id.startsWith('msg-dm-'));
  if (validIds.length === 0) return;
  const refs = validIds.map((id) => doc(db, 'chats', chatId, 'messages', id));
  await markMessagesReadBatch(refs, username);
}

/**
 * Real-time subscription to user's direct chat threads in Firestore
 */
export function subscribeToUserChats(
  currentUserId: string,
  onUpdate: (chats: DirectConversation[]) => void
): () => void {
  try {
    const chatsCollection = collection(db, 'chats');
    const unsubscribe = onSnapshot(
      chatsCollection,
      (snapshot) => {
        const rawChats: { sortMs: number; chat: DirectConversation }[] = [];
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const isGroup = data.isGroup === true;
          const pIds: string[] = Array.isArray(data.participantIds) ? data.participantIds : [];
          const pNames: string[] = Array.isArray(data.participantNames) ? data.participantNames : [];
          const pColors: string[] = Array.isArray(data.participantColors) ? data.participantColors : [];
          const currentLower = currentUserId.toLowerCase();
          if (pIds.map((p) => String(p).toLowerCase()).includes(currentLower)) {
            const otherIndex = pIds.findIndex((id) => String(id).toLowerCase() !== currentLower);
            const otherName = isGroup
              ? data.groupName || 'Group Chat'
              : (otherIndex >= 0 && pNames[otherIndex]) || 'Friend';
            const otherId = isGroup
              ? d.id
              : (otherIndex >= 0 && pIds[otherIndex]) || '';
            const otherColor = isGroup
              ? data.groupColor || '#5E5CE6'
              : (otherIndex >= 0 && pColors[otherIndex]) || '#4A7DFF';
            const otherAvatarUrl = isGroup
              ? undefined
              : (otherIndex >= 0 && data.participantAvatarUrls && data.participantAvatarUrls[otherIndex]) || undefined;

            const rawTime = data.lastMessageTime ? new Date(data.lastMessageTime) : null;
            const isValidTime = rawTime && !isNaN(rawTime.getTime());

            rawChats.push({
              sortMs: isValidTime ? rawTime.getTime() : 0,
              chat: {
                id: d.id,
                participantId: otherId,
                participantName: otherName,
                avatarColor: otherColor,
                avatarUrl: otherAvatarUrl,
                status: 'Online',
                lastMessageText: data.lastMessageText || (isGroup ? 'Group created.' : 'Direct line established.'),
                lastMessageTime: isValidTime
                  ? rawTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : 'Just now',
                lastMessageSortMs: isValidTime ? rawTime.getTime() : 0,
                lastMessageSenderId:
                  typeof data.lastMessageSenderId === 'string' ? data.lastMessageSenderId : undefined,
                lastMessageSenderName:
                  typeof data.lastMessageSenderName === 'string' ? data.lastMessageSenderName : undefined,
                unreadCount: 0,
                isGroup,
                groupName: data.groupName || undefined,
                groupColor: data.groupColor || undefined,
                groupAdminId: data.groupAdminId || undefined,
                participantIds: pIds,
                participantNames: pNames,
                participantColors: pColors,
                typingBy: data.typingBy && typeof data.typingBy === 'object' ? data.typingBy : undefined,
                pinnedMessageId: data.pinnedMessageId || null,
                pinnedMessageText: data.pinnedMessageText || null,
                pinnedMessageSender: data.pinnedMessageSender || null,
                disappearingHours: typeof data.disappearingHours === 'number' ? data.disappearingHours : 0,
              },
            });
          }
        });
        rawChats.sort((a, b) => b.sortMs - a.sortMs);
        onUpdate(rawChats.map((entry) => entry.chat));
      },
      (error) => {
        console.warn('Chats list listener notice:', error);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('Failed to attach user chats listener:', err);
    return () => {};
  }
}

/**
 * 4. FRIEND REQUESTS (NEW FEATURE):
 * Send a friend request to another user
 */
export async function sendFriendRequest(
  fromUser: UserProfile,
  toUsername: string
): Promise<{ success: boolean; message: string }> {
  const fromClean = fromUser.username.trim().toLowerCase();
  const toClean = toUsername.trim().toLowerCase();

  if (fromClean === toClean) {
    return { success: false, message: 'You cannot add yourself as a friend.' };
  }

  // Check if target user exists in Firestore (supports renamed users / spaces)
  const targetResolved = await resolveUserDoc(toUsername);
  if (!targetResolved) {
    return { success: false, message: 'User not found.' };
  }

  // Check if already friends
  if (fromUser.friends && fromUser.friends.map((f) => f.toLowerCase()).includes(toClean)) {
    return { success: false, message: 'You are already friends with this user.' };
  }

  const requestId = `${toSafeDocId(fromUser.id || fromClean)}_to_${toSafeDocId(targetResolved.id || toClean)}`;
  const requestRef = doc(db, 'friend_requests', requestId);
  const existingReq = await getDoc(requestRef);

  if (existingReq.exists() && existingReq.data().status === 'pending') {
    return { success: false, message: 'Friend request already sent.' };
  }

  await setDoc(requestRef, {
    id: requestId,
    fromUsername: fromUser.username,
    fromUsernameLower: fromClean,
    fromAvatarColor: fromUser.avatarColor,
    fromAvatarUrl: fromUser.avatarUrl || null,
    toUsername: targetResolved.snap.data().username || toUsername,
    toUsernameLower: toClean,
    status: 'pending',
    createdAt: new Date().toISOString(),
  });

  return { success: true, message: 'Friend request sent successfully.' };
}

/**
 * Real-time subscription to outgoing friend requests sent by this user
 */
export function subscribeToOutgoingFriendRequests(
  username: string,
  onUpdate: (outgoingUsernames: string[]) => void
): () => void {
  try {
    const reqsCollection = collection(db, 'friend_requests');
    const q = query(
      reqsCollection,
      where('fromUsernameLower', '==', username.toLowerCase()),
      where('status', '==', 'pending')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => (d.data().toUsernameLower || d.data().toUsername || '').toLowerCase());
        onUpdate(list);
      },
      (err) => {
        console.warn('Outgoing friend requests subscription notice:', err);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('Failed to listen to outgoing friend requests:', err);
    return () => {};
  }
}

/**
 * Update user profile attributes in Firestore (avatarUrl, bio, etc.)
 */
export async function updateUserProfileInFirestore(
  userIdOrUsername: string,
  updates: Partial<UserProfile>
): Promise<void> {
  const resolved = await resolveUserDoc(userIdOrUsername);
  if (!resolved) return;

  // Strip non-writable fields blocked by firestore.rules hasOnly(...)
  const {
    id: _id,
    uid: _uid,
    joinedAt: _joinedAt,
    ...allowed
  } = updates;

  const payload = cleanForFirestore(allowed);
  if (Object.keys(payload).length === 0) return;

  await updateDoc(resolved.ref, payload);
}

/**
 * Change user display name (and optionally class badge) with uniqueness check and chat sync
 */
export async function changeUserDisplayName(
  userId: string,
  newName: string,
  newClassBadge?: string
): Promise<{ success: boolean; username?: string; classBadge?: string; error?: string }> {
  const trimmedName = newName.trim();
  if (trimmedName.length < 2) {
    return { success: false, error: 'Name must be at least 2 characters.' };
  }
  if (trimmedName.length > 24) {
    return { success: false, error: 'Name must be 24 characters or fewer.' };
  }

  const normalizedId = userId.toLowerCase().trim();
  const newLower = trimmedName.toLowerCase();

  try {
    // Ensure no other user already owns this name
    const existingById = await getDoc(doc(db, 'users', newLower));
    if (existingById.exists() && existingById.id !== normalizedId) {
      return { success: false, error: 'That name is already taken.' };
    }

    const existingByAlias = await getDocs(
      query(collection(db, 'users'), where('usernameLower', '==', newLower), limit(5))
    );
    const conflict = existingByAlias.docs.find((d) => d.id !== normalizedId);
    if (conflict) {
      return { success: false, error: 'That name is already taken.' };
    }

    const updates: Record<string, string> = {
      username: trimmedName,
      usernameLower: newLower,
    };
    if (newClassBadge && newClassBadge.trim()) {
      updates.classBadge = newClassBadge.trim();
    }

    await updateDoc(doc(db, 'users', normalizedId), updates);

    // Sync updated display name in direct chat metadata
    try {
      const chatsSnap = await getDocs(
        query(collection(db, 'chats'), where('participantIds', 'array-contains', normalizedId), limit(100))
      );
      for (const chatDoc of chatsSnap.docs) {
        const data = chatDoc.data();
        const pIds: string[] = Array.isArray(data.participantIds) ? data.participantIds : [];
        const pNames: string[] = Array.isArray(data.participantNames) ? [...data.participantNames] : [];
        const idx = pIds.findIndex((id) => id.toLowerCase() === normalizedId);
        if (idx >= 0) {
          pNames[idx] = trimmedName;
          await updateDoc(chatDoc.ref, { participantNames: pNames });
        }
      }
    } catch (syncErr) {
      console.warn('Chat name sync notice:', syncErr);
    }

    return {
      success: true,
      username: trimmedName,
      classBadge: updates.classBadge,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update name.' };
  }
}

/**
 * Change user password (verifies current password hash and updates Firestore + Firebase Auth)
 */
export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!currentPassword) {
    return { success: false, error: 'Please enter your current password.' };
  }
  if (newPassword.length < 4) {
    return { success: false, error: 'New password must be at least 4 characters.' };
  }

  const normalizedId = userId.toLowerCase().trim();

  try {
    const userRef = doc(db, 'users', normalizedId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      return { success: false, error: 'Account record not found.' };
    }

    const data = snap.data();
    const currentHash = await hashPassword(currentPassword);
    if (data.passwordHash && data.passwordHash !== currentHash) {
      return { success: false, error: 'Current password is incorrect.' };
    }

    const newHash = await hashPassword(newPassword);
    await updateDoc(userRef, {
      passwordHash: newHash,
    });

    // Best-effort update in Firebase Auth if signed in via Auth
    try {
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
      }
    } catch (authErr) {
      console.warn('Firebase Auth password sync notice:', authErr);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to change password.' };
  }
}

/**
 * Look up available password recovery methods for a username (no sensitive hashes returned)
 */
export async function getRecoveryOptions(username: string): Promise<{
  success: boolean;
  userId?: string;
  username?: string;
  securityQuestion?: string | null;
  hasRecoveryCode?: boolean;
  error?: string;
}> {
  const usernameLower = username.trim().toLowerCase();
  if (!usernameLower) {
    return { success: false, error: 'Please enter your username.' };
  }

  try {
    let snap = await getDoc(doc(db, 'users', usernameLower));
    let resolvedId = usernameLower;

    if (!snap.exists()) {
      const aliasSnap = await getDocs(
        query(collection(db, 'users'), where('usernameLower', '==', usernameLower), limit(1))
      );
      if (!aliasSnap.empty) {
        snap = aliasSnap.docs[0];
        resolvedId = aliasSnap.docs[0].id;
      }
    }

    if (!snap.exists()) {
      return { success: false, error: 'No account found with that username.' };
    }

    const data = snap.data();
    return {
      success: true,
      userId: resolvedId,
      username: data.username || username.trim(),
      securityQuestion: data.securityQuestion || null,
      hasRecoveryCode: Boolean(data.recoveryCodeHash),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to look up account.' };
  }
}

/**
 * Reset password using verified security answer or one-time recovery code.
 * Rotates the recovery code when a recovery code is consumed.
 */
export async function resetPasswordWithRecovery(
  username: string,
  method: 'question' | 'code',
  proof: string,
  newPassword: string
): Promise<{ success: boolean; newRecoveryCode?: string; error?: string }> {
  const trimmedProof = proof.trim();
  if (!trimmedProof) {
    return {
      success: false,
      error: method === 'question' ? 'Please answer your security question.' : 'Please enter your recovery code.',
    };
  }
  if (newPassword.length < 4) {
    return { success: false, error: 'New password must be at least 4 characters.' };
  }

  try {
    const options = await getRecoveryOptions(username);
    if (!options.success || !options.userId) {
      return { success: false, error: options.error || 'Account not found.' };
    }

    const userRef = doc(db, 'users', options.userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      return { success: false, error: 'Account not found.' };
    }

    const data = snap.data();
    const proofHash = await hashRecoveryValue(trimmedProof);

    if (method === 'question') {
      if (!data.securityAnswerHash) {
        return { success: false, error: 'No security question is configured on this account.' };
      }
      if (data.securityAnswerHash !== proofHash) {
        return { success: false, error: 'Security answer does not match.' };
      }
    } else {
      if (!data.recoveryCodeHash) {
        return { success: false, error: 'No recovery code is configured on this account.' };
      }
      if (data.recoveryCodeHash !== proofHash) {
        return { success: false, error: 'Invalid recovery code.' };
      }
    }

    const newPasswordHash = await hashPassword(newPassword);
    const updates: Record<string, string> = {
      passwordHash: newPasswordHash,
    };

    let newRecoveryCode: string | undefined = undefined;
    if (method === 'code') {
      newRecoveryCode = generateRecoveryCode();
      updates.recoveryCodeHash = await hashRecoveryValue(newRecoveryCode);
    }

    await updateDoc(userRef, updates);
    return { success: true, newRecoveryCode };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to reset password.' };
  }
}

/**
 * Configure or update security question/answer and/or regenerate recovery code from Profile
 */
export async function updateAccountRecovery(
  userId: string,
  options: { securityQuestion?: string; securityAnswer?: string; regenerateCode?: boolean }
): Promise<{ success: boolean; recoveryCode?: string; securityQuestion?: string; error?: string }> {
  const normalizedId = userId.toLowerCase().trim();
  const updates: Record<string, string> = {};
  let recoveryCode: string | undefined = undefined;

  try {
    if (options.securityQuestion && options.securityAnswer) {
      const q = options.securityQuestion.trim();
      const a = options.securityAnswer.trim();
      if (a.length < 2) {
        return { success: false, error: 'Security answer must be at least 2 characters.' };
      }
      updates.securityQuestion = q;
      updates.securityAnswerHash = await hashRecoveryValue(a);
    }

    if (options.regenerateCode) {
      recoveryCode = generateRecoveryCode();
      updates.recoveryCodeHash = await hashRecoveryValue(recoveryCode);
    }

    if (Object.keys(updates).length === 0) {
      return { success: false, error: 'No recovery changes provided.' };
    }

    await updateDoc(doc(db, 'users', normalizedId), updates);
    return {
      success: true,
      recoveryCode,
      securityQuestion: updates.securityQuestion,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save recovery settings.' };
  }
}

/**
 * 4. FRIEND REQUESTS:
 * Listen for incoming friend requests addressed to the user
 */
export function subscribeToIncomingFriendRequests(
  username: string,
  onUpdate: (requests: FriendRequest[]) => void
): () => void {
  try {
    const reqsCollection = collection(db, 'friend_requests');
    const q = query(
      reqsCollection,
      where('toUsernameLower', '==', username.toLowerCase()),
      where('status', '==', 'pending')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: FriendRequest[] = snapshot.docs.map((d) => ({
          id: d.id,
          fromUsername: d.data().fromUsername,
          fromAvatarColor: d.data().fromAvatarColor || '#4A7DFF',
          toUsername: d.data().toUsername,
          status: d.data().status,
          createdAt: d.data().createdAt,
        }));
        onUpdate(list);
      },
      (err) => {
        console.warn('Friend requests subscription notice:', err);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('Failed to listen to friend requests:', err);
    return () => {};
  }
}

/**
 * 4. FRIEND REQUESTS:
 * Accept incoming friend request and link both users as friends
 */
export async function acceptFriendRequest(
  request: FriendRequest,
  currentUsername: string
): Promise<void> {
  const reqDocRef = doc(db, 'friend_requests', request.id);
  await updateDoc(reqDocRef, {
    status: 'accepted',
  });

  const fromLower = request.fromUsername.toLowerCase();
  const toLower = currentUsername.toLowerCase();

  const [fromResolved, toResolved] = await Promise.all([
    resolveUserDoc(request.fromUsername),
    resolveUserDoc(currentUsername),
  ]);

  if (fromResolved) {
    await updateDoc(fromResolved.ref, {
      friends: arrayUnion(toLower),
    });
  }

  if (toResolved) {
    await updateDoc(toResolved.ref, {
      friends: arrayUnion(fromLower),
    });
  }
}

/**
 * 4. FRIEND REQUESTS:
 * Decline friend request
 */
export async function declineFriendRequest(requestId: string): Promise<void> {
  const reqDocRef = doc(db, 'friend_requests', requestId);
  await updateDoc(reqDocRef, {
    status: 'declined',
  });
}

/**
 * Remove a friend (Unfriend) from both users' friends list in Firestore
 */
export async function removeFriend(
  currentUsernameOrId: string,
  targetUsername: string
): Promise<void> {
  const currentLower = currentUsernameOrId.toLowerCase().trim();
  const targetLower = targetUsername.toLowerCase().trim();

  try {
    const [currentResolved, targetResolved] = await Promise.all([
      resolveUserDoc(currentUsernameOrId),
      resolveUserDoc(targetUsername),
    ]);

    if (currentResolved) {
      const currentNameLower = String(currentResolved.snap.data().usernameLower || currentLower);
      await updateDoc(currentResolved.ref, {
        friends: arrayRemove(targetLower),
      });
      if (targetResolved) {
        await updateDoc(targetResolved.ref, {
          friends: arrayRemove(currentNameLower),
        });
      }
    }
  } catch (err) {
    console.warn('removeFriend notice:', err);
  }
}

/**
 * Block or Unblock a user
 */
export async function toggleBlockUser(
  currentUsernameOrId: string,
  targetUsername: string,
  currentlyBlocked: boolean
): Promise<void> {
  const currentLower = currentUsernameOrId.toLowerCase().trim();
  const targetLower = targetUsername.toLowerCase().trim();

  try {
    const currentResolved = await resolveUserDoc(currentUsernameOrId);
    if (!currentResolved) return;

    if (currentlyBlocked) {
      await updateDoc(currentResolved.ref, {
        blockedUsers: arrayRemove(targetLower),
      });
    } else {
      const currentNameLower = String(currentResolved.snap.data().usernameLower || currentLower);
      await updateDoc(currentResolved.ref, {
        blockedUsers: arrayUnion(targetLower),
        friends: arrayRemove(targetLower),
      });

      try {
        const targetResolved = await resolveUserDoc(targetUsername);
        if (targetResolved) {
          await updateDoc(targetResolved.ref, {
            friends: arrayRemove(currentNameLower),
          });
        }
      } catch {
        // Target doc update best effort
      }
    }
  } catch (err) {
    console.warn('toggleBlockUser notice:', err);
  }
}

/**
 * Create or get direct chat thread document in Firestore (ONLY IF FRIENDS)
 */
export async function createOrGetDirectChatDoc(
  userA: UserProfile,
  userB: UserProfile
): Promise<string> {
  const users = [
    { id: toSafeDocId(userA.id || userA.username), name: userA.username, color: userA.avatarColor || '#4A7DFF', url: userA.avatarUrl || null },
    { id: toSafeDocId(userB.id || userB.username), name: userB.username, color: userB.avatarColor || '#4A7DFF', url: userB.avatarUrl || null },
  ].sort((a, b) => a.id.localeCompare(b.id));

  const sortedIds = users.map((u) => u.id);
  const sortedNames = users.map((u) => u.name);
  const sortedColors = users.map((u) => u.color);
  // IMPORTANT: use null instead of undefined inside Firestore arrays
  const sortedAvatarUrls = users.map((u) => u.url ?? null);

  const chatId = `dm-${sortedIds[0]}_${sortedIds[1]}`;

  try {
    const chatDocRef = doc(db, 'chats', chatId);
    const existing = await getDoc(chatDocRef);
    if (!existing.exists()) {
      await setDoc(chatDocRef, cleanForFirestore({
        id: chatId,
        participantIds: sortedIds,
        participantNames: sortedNames,
        participantColors: sortedColors,
        participantAvatarUrls: sortedAvatarUrls,
        createdAt: new Date().toISOString(),
        lastMessageText: 'Direct line established.',
        lastMessageTime: new Date().toISOString(),
      }));
    }
  } catch (err) {
    console.warn('createOrGetDirectChatDoc error:', err);
  }

  return chatId;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_INLINE_FALLBACK_BYTES = 650 * 1024; // Safe under Firestore 1 MB limit

/**
 * Upload chat image to Firebase Storage with safe base64 fallback for small images.
 * Only image files are allowed.
 */
export async function uploadChatImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are allowed.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image is too large. Maximum size is 10 MB.');
  }

  try {
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `chat_images/${Date.now()}_${cleanFileName}`;
    const fileRef = ref(storage, storagePath);

    const snapshot = await uploadBytes(fileRef, file, {
      contentType: file.type || 'image/jpeg',
    });

    const downloadUrl = await getDownloadURL(snapshot.ref);
    return downloadUrl;
  } catch (storageError) {
    console.warn('Firebase Storage upload notice:', storageError);
    if (file.size <= MAX_INLINE_FALLBACK_BYTES) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (e) => reject(e);
        reader.readAsDataURL(file);
      });
    }
    throw new Error(
      'Upload failed: Firebase Storage is unavailable for images over 650 KB right now.'
    );
  }
}

/**
 * Delete user account from Firestore and Auth securely
 */
export async function deleteUserAccountFromFirestore(
  userId: string,
  username?: string
): Promise<void> {
  const idsToDelete = Array.from(
    new Set(
      [userId, username]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map((v) => v.toLowerCase().trim())
    )
  );

  if (idsToDelete.length === 0) {
    throw new Error('Missing account identifier.');
  }

  // 1. Delete primary user document(s) in Firestore
  let deletedPrimary = false;
  let primaryError: unknown = null;

  for (const id of idsToDelete) {
    try {
      const userRef = doc(db, 'users', id);
      await deleteDoc(userRef);
      deletedPrimary = true;
    } catch (err) {
      if (!primaryError) primaryError = err;
      console.warn(`Delete Firestore user doc (${id}) notice:`, err);
    }
  }

  // Also remove any doc matching usernameLower in case the doc ID differs
  try {
    for (const id of idsToDelete) {
      const matchedUsers = await getDocs(
        query(collection(db, 'users'), where('usernameLower', '==', id), limit(10))
      );
      for (const d of matchedUsers.docs) {
        await deleteDoc(d.ref);
        deletedPrimary = true;
      }
    }
  } catch (err) {
    console.warn('Cleanup matching usernameLower docs notice:', err);
  }

  if (!deletedPrimary && primaryError) {
    throw primaryError;
  }

  // 2. Clean up friend/block references on other users
  try {
    for (const id of idsToDelete) {
      const friendSnap = await getDocs(
        query(collection(db, 'users'), where('friends', 'array-contains', id), limit(100))
      );
      for (const d of friendSnap.docs) {
        await updateDoc(d.ref, { friends: arrayRemove(id) });
      }
    }
  } catch (err) {
    console.warn('Cleanup friends references notice:', err);
  }

  // 3. Clean up friend requests sent or received by this account
  try {
    for (const id of idsToDelete) {
      const sentSnap = await getDocs(
        query(collection(db, 'friend_requests'), where('fromUsernameLower', '==', id), limit(100))
      );
      for (const d of sentSnap.docs) {
        await deleteDoc(d.ref);
      }
      const receivedSnap = await getDocs(
        query(collection(db, 'friend_requests'), where('toUsernameLower', '==', id), limit(100))
      );
      for (const d of receivedSnap.docs) {
        await deleteDoc(d.ref);
      }
    }
  } catch (err) {
    console.warn('Cleanup friend requests notice:', err);
  }

  // 4. Clean up direct chat threads involving this account
  try {
    for (const id of idsToDelete) {
      const chatsSnap = await getDocs(
        query(collection(db, 'chats'), where('participantIds', 'array-contains', id), limit(100))
      );
      for (const chatDoc of chatsSnap.docs) {
        const msgsSnap = await getDocs(
          query(collection(db, 'chats', chatDoc.id, 'messages'), limit(200))
        );
        for (const msgDoc of msgsSnap.docs) {
          await deleteDoc(msgDoc.ref);
        }
        await deleteDoc(chatDoc.ref);
      }
    }
  } catch (err) {
    console.warn('Cleanup direct chats notice:', err);
  }

  // 5. Delete Firebase Auth user (if signed in via Auth)
  try {
    if (auth.currentUser) {
      await deleteUser(auth.currentUser);
    }
  } catch (err) {
    console.warn('Delete Auth user notice:', err);
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut notice if already signed out
    }
  }
}

/**
 * Delete every account and trial data made in this trial (users, chats, requests, messages)
 */
export async function deleteAllTrialAccountsAndChats(): Promise<void> {
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    for (const d of usersSnap.docs) {
      await deleteDoc(d.ref);
    }

    const chatsSnap = await getDocs(collection(db, 'chats'));
    for (const d of chatsSnap.docs) {
      await deleteDoc(d.ref);
    }

    const reqsSnap = await getDocs(collection(db, 'friend_requests'));
    for (const d of reqsSnap.docs) {
      await deleteDoc(d.ref);
    }

    const roomsSnap = await getDocs(collection(db, 'rooms', 'class-10', 'messages'));
    for (const d of roomsSnap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (err) {
    console.warn('Delete all trial accounts notice:', err);
  }
}

// =====================================================================
// WHATSAPP & INSTAGRAM EXTENSIONS
// Group Chats, Message Edit/Star/Pin/Forward, Typing, Disappearing,
// 24h Stories/Status, Feed Posts, Reels, Likes, Saves, Comments
// =====================================================================

/**
 * Edit an existing message's text content
 */
export async function editDirectMessage(
  chatId: string,
  messageId: string,
  newText: string
): Promise<void> {
  if (!chatId || !messageId || messageId.startsWith('msg-dm-')) return;
  const trimmed = newText.trim().slice(0, 2000);
  if (!trimmed) return;
  await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
    text: trimmed,
    edited: true,
    editedAt: new Date().toISOString(),
  });
}

/**
 * Star or unstar a message for the current user
 */
export async function toggleStarDirectMessage(
  chatId: string,
  messageId: string,
  username: string,
  currentlyStarred: boolean
): Promise<void> {
  if (!chatId || !messageId || messageId.startsWith('msg-dm-')) return;
  const key = username.trim().toLowerCase();
  if (!key) return;
  await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
    starredBy: currentlyStarred ? arrayRemove(key) : arrayUnion(key),
  });
}

/**
 * Pin or unpin a message at the top of a chat
 */
export async function setChatPinnedMessage(
  chatId: string,
  message: { id: string; text: string; senderName: string } | null
): Promise<void> {
  if (!chatId) return;
  const ref = doc(db, 'chats', chatId);
  if (!message) {
    await updateDoc(ref, {
      pinnedMessageId: null,
      pinnedMessageText: null,
      pinnedMessageSender: null,
    });
  } else {
    await updateDoc(ref, {
      pinnedMessageId: message.id,
      pinnedMessageText: (message.text || 'Attachment').slice(0, 500),
      pinnedMessageSender: message.senderName.slice(0, 64),
    });
  }
}

/**
 * Toggle disappearing messages (0 = off, 24 = 24 hours)
 */
export async function setChatDisappearingMode(
  chatId: string,
  hours: number
): Promise<void> {
  if (!chatId) return;
  await updateDoc(doc(db, 'chats', chatId), {
    disappearingHours: Math.max(0, Math.min(168, hours)),
  });
}

/**
 * Update live typing indicator for a user inside a chat
 */
export async function setChatTypingStatus(
  chatId: string,
  username: string,
  isTyping: boolean
): Promise<void> {
  if (!chatId || !username) return;
  const key = toSafeDocId(username);
  try {
    const ref = doc(db, 'chats', chatId);
    if (isTyping) {
      await updateDoc(ref, {
        [`typingBy.${key}`]: new Date().toISOString(),
      });
    } else {
      await updateDoc(ref, {
        [`typingBy.${key}`]: deleteField(),
      });
    }
  } catch {
    // Non-fatal presence signal
  }
}

/**
 * Create a new WhatsApp-style Group Chat
 */
export async function createGroupChatDoc(
  creator: UserProfile,
  members: UserProfile[],
  groupName: string,
  groupColor = '#5E5CE6'
): Promise<string> {
  const uniqueMap = new Map<string, UserProfile>();
  uniqueMap.set(toSafeDocId(creator.id || creator.username), creator);
  for (const m of members) {
    uniqueMap.set(toSafeDocId(m.id || m.username), m);
  }
  const all = Array.from(uniqueMap.values()).slice(0, 50);
  if (all.length < 2) {
    throw new Error('Select at least 1 other member to create a group.');
  }

  const chatId = `grp-${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const safeName = groupName.trim().slice(0, 64) || 'New Group';

  await setDoc(doc(db, 'chats', chatId), cleanForFirestore({
    id: chatId,
    isGroup: true,
    groupName: safeName,
    groupColor,
    groupAdminId: toSafeDocId(creator.id || creator.username),
    participantIds: all.map((u) => toSafeDocId(u.id || u.username)),
    participantNames: all.map((u) => u.username),
    participantColors: all.map((u) => u.avatarColor || '#0A84FF'),
    participantAvatarUrls: all.map((u) => u.avatarUrl || null),
    createdAt: nowIso,
    lastMessageText: `${creator.username} created "${safeName}"`,
    lastMessageTime: nowIso,
    disappearingHours: 0,
  }));

  return chatId;
}

/**
 * Rename or recolor a group chat
 */
export async function updateGroupChatDetails(
  chatId: string,
  groupName: string,
  groupColor?: string
): Promise<void> {
  if (!chatId) return;
  const payload: Record<string, string> = {
    groupName: groupName.trim().slice(0, 64),
  };
  if (groupColor) payload.groupColor = groupColor;
  await updateDoc(doc(db, 'chats', chatId), payload);
}

/**
 * Add a member to an existing group chat
 */
export async function addGroupMember(chatId: string, member: UserProfile): Promise<void> {
  const ref = doc(db, 'chats', chatId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const pIds: string[] = Array.isArray(data.participantIds) ? [...data.participantIds] : [];
  const pNames: string[] = Array.isArray(data.participantNames) ? [...data.participantNames] : [];
  const pColors: string[] = Array.isArray(data.participantColors) ? [...data.participantColors] : [];
  const pUrls: (string | null)[] = Array.isArray(data.participantAvatarUrls) ? [...data.participantAvatarUrls] : [];

  const memberId = toSafeDocId(member.id || member.username);
  if (pIds.map((p) => p.toLowerCase()).includes(memberId.toLowerCase())) return;
  if (pIds.length >= 50) return;

  pIds.push(memberId);
  pNames.push(member.username);
  pColors.push(member.avatarColor || '#0A84FF');
  pUrls.push(member.avatarUrl || null);

  await updateDoc(ref, {
    participantIds: pIds,
    participantNames: pNames,
    participantColors: pColors,
    participantAvatarUrls: pUrls,
  });
}

/**
 * Remove a member (or leave) from a group chat
 */
export async function removeGroupMember(chatId: string, memberId: string): Promise<void> {
  const ref = doc(db, 'chats', chatId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const pIds: string[] = Array.isArray(data.participantIds) ? [...data.participantIds] : [];
  const pNames: string[] = Array.isArray(data.participantNames) ? [...data.participantNames] : [];
  const pColors: string[] = Array.isArray(data.participantColors) ? [...data.participantColors] : [];
  const pUrls: (string | null)[] = Array.isArray(data.participantAvatarUrls) ? [...data.participantAvatarUrls] : [];

  const idx = pIds.findIndex((id) => id.toLowerCase() === memberId.toLowerCase());
  if (idx < 0) return;

  pIds.splice(idx, 1);
  if (idx < pNames.length) pNames.splice(idx, 1);
  if (idx < pColors.length) pColors.splice(idx, 1);
  if (idx < pUrls.length) pUrls.splice(idx, 1);

  await updateDoc(ref, {
    participantIds: pIds,
    participantNames: pNames,
    participantColors: pColors,
    participantAvatarUrls: pUrls,
  });
}

// ---------- STORIES / WHATSAPP STATUS ----------

export function subscribeToActiveStories(
  onUpdate: (stories: StoryItem[]) => void
): () => void {
  try {
    const q = query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(80));
    return onSnapshot(
      q,
      (snapshot) => {
        const nowMs = Date.now();
        const items: StoryItem[] = [];
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const expMs = data.expiresAt ? new Date(data.expiresAt).getTime() : 0;
          if (expMs > nowMs) {
            items.push({
              id: d.id,
              ...(data as Omit<StoryItem, 'id'>),
            });
          }
        });
        onUpdate(items);
      },
      (err) => {
        console.warn('Stories listener notice:', err);
      }
    );
  } catch (err) {
    console.warn('Failed to attach stories listener:', err);
    return () => {};
  }
}

function sanitizeHttpsUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return undefined;
  return trimmed.slice(0, 500);
}

export async function publishStory(
  user: UserProfile,
  payload: {
    type: 'image' | 'video' | 'text';
    fileId?: string;
    mimeType?: string;
    caption?: string;
    textBg?: string;
    music?: StoryMusic;
  }
): Promise<string> {
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const safeMusic: StoryMusic | undefined = payload.music
    ? {
        title: (payload.music.title || 'Untitled').trim().slice(0, 120) || 'Untitled',
        artist: (payload.music.artist || 'Unknown artist').trim().slice(0, 120) || 'Unknown artist',
        artworkUrl: sanitizeHttpsUrl(payload.music.artworkUrl),
        previewUrl: sanitizeHttpsUrl(payload.music.previewUrl),
        audioFileId: payload.music.audioFileId ? payload.music.audioFileId.slice(0, 128) : undefined,
        startTime:
          typeof payload.music.startTime === 'number' && Number.isFinite(payload.music.startTime)
            ? Math.max(0, Math.min(3600, Math.round(payload.music.startTime)))
            : undefined,
        duration:
          typeof payload.music.duration === 'number' && Number.isFinite(payload.music.duration)
            ? Math.max(1, Math.min(60, Math.round(payload.music.duration)))
            : undefined,
        source: payload.music.source === 'upload' ? 'upload' : 'itunes',
      }
    : undefined;

  const docRef = await addDoc(
    collection(db, 'stories'),
    cleanForFirestore({
      authorId: user.id,
      authorName: user.username.slice(0, 32),
      authorAvatarColor: user.avatarColor || '#0A84FF',
      authorAvatarUrl: user.avatarUrl,
      type: payload.type,
      fileId: payload.fileId,
      mimeType: payload.mimeType,
      caption: payload.caption ? payload.caption.trim().slice(0, 500) : undefined,
      textBg: payload.textBg,
      music: safeMusic,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      viewers: {},
      reactions: {},
    })
  );
  return docRef.id;
}

export async function markStoryViewed(storyId: string, username: string): Promise<void> {
  if (!storyId || !username) return;
  const userKey = username.trim().toLowerCase();
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      [`viewers.${userKey}`]: new Date().toISOString(),
    });
  } catch {
    // Non-fatal
  }
}

export async function toggleStoryReaction(
  storyId: string,
  emoji: string,
  username: string
): Promise<void> {
  if (!storyId || !emoji || !username) return;
  await toggleMessageReactionAtRef(doc(db, 'stories', storyId), emoji, username);
}

export async function deleteStory(storyId: string): Promise<void> {
  if (!storyId) return;
  await deleteDoc(doc(db, 'stories', storyId));
}

// ---------- INSTAGRAM FEED & REELS ----------

export function subscribeToPosts(
  onUpdate: (posts: FeedPost[]) => void
): () => void {
  try {
    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(80));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: FeedPost[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FeedPost, 'id'>),
        }));
        onUpdate(list);
      },
      (err) => {
        console.warn('Posts listener notice:', err);
      }
    );
  } catch (err) {
    console.warn('Failed to attach posts listener:', err);
    return () => {};
  }
}

export async function publishPost(
  user: UserProfile,
  payload: {
    type: 'image' | 'video' | 'text';
    fileId?: string;
    fileName?: string;
    mimeType?: string;
    caption?: string;
    location?: string;
    textBg?: string;
  }
): Promise<string> {
  const docRef = await addDoc(
    collection(db, 'posts'),
    cleanForFirestore({
      authorId: user.id,
      authorName: user.username.slice(0, 32),
      authorAvatarColor: user.avatarColor || '#0A84FF',
      authorAvatarUrl: user.avatarUrl,
      type: payload.type,
      fileId: payload.fileId,
      fileName: payload.fileName,
      mimeType: payload.mimeType,
      caption: payload.caption ? payload.caption.trim().slice(0, 2000) : '',
      location: payload.location ? payload.location.trim().slice(0, 80) : undefined,
      textBg: payload.textBg,
      createdAt: new Date().toISOString(),
      likes: [],
      savedBy: [],
      commentsCount: 0,
    })
  );
  return docRef.id;
}

export async function togglePostLike(
  postId: string,
  username: string,
  currentlyLiked: boolean
): Promise<void> {
  if (!postId || !username) return;
  const key = username.trim().toLowerCase();
  await updateDoc(doc(db, 'posts', postId), {
    likes: currentlyLiked ? arrayRemove(key) : arrayUnion(key),
  });
}

export async function togglePostSave(
  postId: string,
  username: string,
  currentlySaved: boolean
): Promise<void> {
  if (!postId || !username) return;
  const key = username.trim().toLowerCase();
  await updateDoc(doc(db, 'posts', postId), {
    savedBy: currentlySaved ? arrayRemove(key) : arrayUnion(key),
  });
}

export async function deletePost(postId: string): Promise<void> {
  if (!postId) return;
  await deleteDoc(doc(db, 'posts', postId));
}

export function subscribeToPostComments(
  postId: string,
  onUpdate: (comments: PostComment[]) => void
): () => void {
  if (!postId) return () => {};
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        onUpdate(
          snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PostComment, 'id'>),
          }))
        );
      },
      (err) => {
        console.warn('Post comments listener notice:', err);
      }
    );
  } catch (err) {
    console.warn('Failed to attach comments listener:', err);
    return () => {};
  }
}

export async function addPostComment(
  postId: string,
  user: UserProfile,
  text: string
): Promise<void> {
  const trimmed = text.trim().slice(0, 1000);
  if (!postId || !trimmed) return;
  await addDoc(
    collection(db, 'posts', postId, 'comments'),
    cleanForFirestore({
      postId,
      authorId: user.id,
      authorName: user.username.slice(0, 32),
      authorAvatarColor: user.avatarColor || '#0A84FF',
      authorAvatarUrl: user.avatarUrl,
      text: trimmed,
      createdAt: new Date().toISOString(),
    })
  );
  try {
    await updateDoc(doc(db, 'posts', postId), {
      commentsCount: increment(1),
    });
  } catch {
    // Non-fatal counter update
  }
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  if (!postId || !commentId) return;
  await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
  try {
    await updateDoc(doc(db, 'posts', postId), {
      commentsCount: increment(-1),
    });
  } catch {
    // Non-fatal
  }
}
