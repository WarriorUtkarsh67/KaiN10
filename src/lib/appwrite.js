import { Client, Storage, ID } from 'appwrite';

const APPWRITE_ENDPOINT = 'https://sgp.cloud.appwrite.io/v1';
const APPWRITE_PROJECT_ID = '6b3503250027f7977392';

export const CHAT_MEDIA_BUCKET_ID = 'chat-media';
export const MAX_CHAT_MEDIA_BYTES = 20 * 1024 * 1024; // 20 MB

const client = new Client()
  .setEndpoint(APPWRITE_ENDPOINT)
  .setProject(APPWRITE_PROJECT_ID);

export const storage = new Storage(client);
export { ID };

/**
 * Classifies a selected File into 'image', 'video', 'audio', or 'file'.
 * @param {File} file
 * @returns {'image' | 'video' | 'audio' | 'file'}
 */
export function detectMediaType(file) {
  const mime = (file?.type || '').toLowerCase();
  const name = (file?.name || '').toLowerCase();

  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic)$/.test(name)) {
    return 'image';
  }
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(name)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|opus|flac)$/.test(name)) {
    return 'audio';
  }
  return 'file';
}

/**
 * Formats byte count into a human-readable size string (e.g., "1.4 MB").
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${idx === 0 ? Math.round(value) : value.toFixed(value >= 10 ? 0 : 1)} ${units[idx]}`;
}

/**
 * Builds a direct viewable URL for an Appwrite Storage file.
 * Uses getFileView (never getFilePreview, which is blocked on the free tier).
 * @param {string} fileId
 * @returns {string}
 */
export function getChatMediaUrl(fileId) {
  if (!fileId) return '';
  const result = storage.getFileView({
    bucketId: CHAT_MEDIA_BUCKET_ID,
    fileId,
  });
  return typeof result === 'string' ? result : String(result);
}

/**
 * Uploads an image, video, or file to Appwrite Storage ('chat-media' bucket)
 * and reports upload progress (0–100) via the optional callback.
 * @param {File} file
 * @param {(progress: number) => void} [onProgress]
 */
export async function uploadChatMedia(file, onProgress) {
  if (!file) {
    throw new Error('No file selected.');
  }
  if (file.size > MAX_CHAT_MEDIA_BYTES) {
    throw new Error('File exceeds the 20 MB limit.');
  }

  const uploaded = await storage.createFile({
    bucketId: CHAT_MEDIA_BUCKET_ID,
    fileId: ID.unique(),
    file,
    onProgress: (progress) => {
      if (typeof onProgress === 'function') {
        const pct = Number.isFinite(progress?.progress)
          ? Math.max(0, Math.min(100, Math.round(progress.progress)))
          : 0;
        onProgress(pct);
      }
    },
  });

  return uploaded;
}

/**
 * Logs a storage/upload error cleanly without exposing the Project ID,
 * and returns a short, safe user-facing error message.
 * @param {string} context
 * @param {any} err
 * @returns {string}
 */
export function logMediaUploadError(context, err) {
  const code = err?.code;
  const type = err?.type;
  const rawMsg = typeof err?.message === 'string' ? err.message : '';
  const safeMsg = APPWRITE_PROJECT_ID
    ? rawMsg.split(APPWRITE_PROJECT_ID).join('[redacted]')
    : rawMsg;

  console.warn(`[media-upload:${context}]`, {
    code,
    type,
    message: safeMsg || 'Unknown upload error',
  });

  if (type === 'general_unknown_origin' || code === 403) {
    if (type === 'general_unknown_origin') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Upload failed — try again. (Add "${host}" under Appwrite → Platforms → Web.)`;
    }
    return 'Upload failed — try again. (Permission denied on the chat-media bucket.)';
  }
  if (type === 'storage_bucket_not_found' || code === 404) {
    return "Upload failed — try again. (Bucket ID 'chat-media' not found or missing Any Read/Create permission.)";
  }
  if (code === 401) {
    return 'Upload failed — try again. (Allow guest Create/Read access on the chat-media bucket.)';
  }
  if (rawMsg.includes('20 MB')) {
    return 'File exceeds the 20 MB limit.';
  }
  return 'Upload failed — try again.';
}

