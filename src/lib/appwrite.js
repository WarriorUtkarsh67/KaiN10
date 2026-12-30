import { Client, Storage, ID } from 'appwrite';

const APPWRITE_ENDPOINT = 'https://sgp.cloud.appwrite.io/v1';
const APPWRITE_PROJECT_ID = '6b33bf72000580a5cae8';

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
  const result = storage.getFileView(CHAT_MEDIA_BUCKET_ID, fileId);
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
