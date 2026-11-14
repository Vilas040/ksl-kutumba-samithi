export const CHAT_MEDIA_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
export const CHAT_STICKER_MAX_BYTES = 100 * 1024; // 100 KB
export const CHAT_VIDEO_MAX_SECONDS = 30;
export const CHAT_BODY_MAX_LENGTH = 2000;
export const CHAT_PAGE_SIZE = 30;
export const CHAT_MESSAGES_PER_MIN = 30;
export const CHAT_MEDIA_PER_DAY = 40;
export const CHAT_MAX_CUSTOM_STICKERS = 30;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif)$/i;
const VIDEO_EXT_REGEX = /\.(mp4|webm|mov)$/i;

export function buildDirectKey(userA, userB) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b) {
    throw new Error('Both user IDs are required for a direct chat.');
  }
  if (a === b) {
    throw new Error('Cannot start a direct chat with yourself.');
  }
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function validateChatMediaFile(file) {
  if (!file) {
    throw new Error('Please choose a photo or video.');
  }

  const size = Number(file.size || 0);
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error('That file appears to be empty.');
  }
  if (size > CHAT_MEDIA_MAX_BYTES) {
    throw new Error('Media must be 8 MB or smaller.');
  }

  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '');

  const isImage =
    ALLOWED_IMAGE_MIMES.has(mime) || (!mime && IMAGE_EXT_REGEX.test(name));
  if (isImage) {
    return { mediaType: 'image' };
  }

  const isVideo =
    ALLOWED_VIDEO_MIMES.has(mime) || (!mime && VIDEO_EXT_REGEX.test(name));
  if (isVideo) {
    return { mediaType: 'video' };
  }

  throw new Error(
    'Unsupported file type. Pick a JPG, PNG, WebP, GIF image or MP4, WebM, MOV video.'
  );
}

export function validateVideoDuration(durationSeconds) {
  const sec = Number(durationSeconds);
  if (!Number.isFinite(sec) || sec <= 0) {
    throw new Error('Could not read the video length. Try an MP4 or WebM clip.');
  }
  if (sec > CHAT_VIDEO_MAX_SECONDS) {
    throw new Error('Videos must be 30 seconds or shorter.');
  }
  return Math.round(sec);
}

export function validateStickerFile(file) {
  if (!file) {
    throw new Error('Choose an image for your sticker.');
  }
  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '');
  const isImage =
    mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(name);
  if (!isImage) {
    throw new Error('Stickers must be image files (PNG, WebP, JPG, or GIF).');
  }
  const size = Number(file.size || 0);
  if (size <= 0) {
    throw new Error('That sticker file appears to be empty.');
  }
  return true;
}

export function validateChatMessagePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid message payload.');
  }

  const { kind, body, sticker_id, media_path, media_w, media_h, media_bytes } = payload;

  if (!['text', 'sticker', 'image', 'video'].includes(kind)) {
    throw new Error('Unsupported message type.');
  }

  if (kind === 'text') {
    const str = String(body ?? '');
    const trimmed = str.trim();
    if (!trimmed) {
      throw new Error('Type a message before sending.');
    }
    if (str.length > CHAT_BODY_MAX_LENGTH) {
      throw new Error(`Messages must be ${CHAT_BODY_MAX_LENGTH} characters or less.`);
    }
    if (sticker_id || media_path) {
      throw new Error('Text messages cannot include stickers or media.');
    }
    return { kind: 'text', body: trimmed };
  }

  if (kind === 'sticker') {
    if (!sticker_id) {
      throw new Error('Choose a sticker to send.');
    }
    if (body || media_path) {
      throw new Error('Sticker messages cannot include text or media.');
    }
    return { kind: 'sticker', sticker_id };
  }

  if (!media_path || String(media_path).trim() === '') {
    throw new Error('Media path is missing.');
  }

  const bytes = Number(media_bytes);
  if (!Number.isInteger(bytes) || bytes <= 0 || bytes > CHAT_MEDIA_MAX_BYTES) {
    throw new Error('Media file size must be between 1 byte and 8 MB.');
  }

  if (kind === 'image') {
    if (
      !Number.isInteger(media_w) ||
      media_w <= 0 ||
      !Number.isInteger(media_h) ||
      media_h <= 0
    ) {
      throw new Error('Photo dimensions are invalid.');
    }
  }

  return { kind, media_path, media_w, media_h, media_bytes: bytes };
}

export function readVideoDurationSeconds(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
    };

    video.onloadedmetadata = () => {
      const duration = video.duration;
      const width = video.videoWidth || null;
      const height = video.videoHeight || null;
      cleanup();
      resolve({ duration, width, height });
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Could not read video metadata. Pick an MP4, WebM, or MOV video.'));
    };

    video.src = objectUrl;
  });
}

export function formatChatMessageTime(isoString) {
  if (!isoString) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString));
  } catch {
    return '';
  }
}

export function getISTDateKey(isoString) {
  if (!isoString) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return '';
  }
}

export function formatChatDateDivider(isoString) {
  const key = getISTDateKey(isoString);
  if (!key) return '';

  const nowKey = getISTDateKey(new Date().toISOString());
  const yesterdayKey = getISTDateKey(
    new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  );

  if (key === nowKey) return 'Today';
  if (key === yesterdayKey) return 'Yesterday';

  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoString));
  } catch {
    return key;
  }
}

export function formatChatListTime(isoString) {
  if (!isoString) return '';
  const key = getISTDateKey(isoString);
  const nowKey = getISTDateKey(new Date().toISOString());
  if (key && key === nowKey) {
    return formatChatMessageTime(isoString);
  }
  const yesterdayKey = getISTDateKey(
    new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  );
  if (key && key === yesterdayKey) {
    return 'Yesterday';
  }
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
    }).format(new Date(isoString));
  } catch {
    return '';
  }
}

export function isNearBottom(container, thresholdPx = 120) {
  if (!container) return true;
  const distanceFromBottom =
    container.scrollHeight - container.scrollTop - container.clientHeight;
  return distanceFromBottom <= thresholdPx;
}

export function formatChatError(err, fallback = 'Something went wrong.') {
  const rawMessage = String(err?.message || '');
  const code = err?.code ? String(err.code) : '';

  if (/slow down|30 messages per minute/i.test(rawMessage)) {
    return {
      message: 'Slow down a bit: max 30 messages per minute.',
      code: code || 'RATE_MIN',
    };
  }
  if (/daily media limit|40 photos\/videos/i.test(rawMessage)) {
    return {
      message: 'Daily media limit reached (40 photos/videos per day).',
      code: code || 'RATE_DAY',
    };
  }
  if (/30 custom stickers/i.test(rawMessage)) {
    return {
      message: 'You reached the limit of 30 custom stickers. Delete one to add another.',
      code: code || 'STICKER_CAP',
    };
  }
  if (/row-level security|not a member|members only/i.test(rawMessage) || code === '42501') {
    return {
      message: 'You do not have access to this conversation.',
      code: code || '42501',
    };
  }
  if (/direct chats are only allowed/i.test(rawMessage)) {
    return {
      message: 'You can only start 1:1 chats with active KSL members.',
      code: code || 'CHAT_MEMBER',
    };
  }
  if (/failed to fetch|network|offline/i.test(rawMessage)) {
    return {
      message: 'No connection right now. Check your internet and try again.',
      code: code || 'NET',
    };
  }
  if (/payload too large|exceeded the maximum allowed size|413|8 mb/i.test(rawMessage)) {
    return {
      message: 'Photo is too large (max 8 MB). Please select a smaller photo.',
      code: code || '413',
    };
  }
  if (/chat-media|bucket|storage/i.test(rawMessage)) {
    return {
      message: 'Media upload error. Check your connection or retry in a moment.',
      code: code || 'STORAGE_ERR',
    };
  }
  if (/timeout|aborted/i.test(rawMessage)) {
    return {
      message: 'Upload timed out. Check your internet connection and try again.',
      code: code || 'TIMEOUT',
    };
  }
  if (/jwt expired|invalid token|not authenticated/i.test(rawMessage)) {
    return {
      message: 'Your session has expired. Please sign in again.',
      code: code || 'AUTH_EXP',
    };
  }

  return {
    message:
      rawMessage && rawMessage.length <= 160 && !/\b(select|insert|update|delete|table|column)\b/i.test(rawMessage)
        ? rawMessage
        : fallback,
    code: code || undefined,
  };
}

/**
 * Sorts conversation items descending by most recent activity:
 * 1. `last_message_at` (latest message sent or received)
 * 2. fallback to `created_at` (newly created group or conversation)
 * 3. 0 if neither exists
 */
export function sortConversationsByRecent(conversations) {
  if (!Array.isArray(conversations)) return [];
  return [...conversations].sort((a, b) => {
    const timeA = a?.last_message_at
      ? new Date(a.last_message_at).getTime()
      : (a?.created_at ? new Date(a.created_at).getTime() : 0);
    const timeB = b?.last_message_at
      ? new Date(b.last_message_at).getTime()
      : (b?.created_at ? new Date(b.created_at).getTime() : 0);
    return timeB - timeA;
  });
}


