/**
 * Pure helpers for Phone-First Swipe-to-Reply gesture handling,
 * axis locking, edge rejection, resistance calculation, and quote formatting.
 */

export const GESTURE_CONSTANTS = {
  EDGE_REJECT_PX: 24,
  AXIS_LOCK_DISTANCE: 8,
  AXIS_LOCK_RATIO: 1.2,
  TRIGGER_THRESHOLD_PX: 50,
  MAX_DRAG_PX: 66,
  RESISTANCE_FACTOR: 0.35,
  TAP_CANCEL_PX: 8,
  SPRING_BACK_MS: 180,
};

/**
 * Checks whether the touch started within the edge-swipe exclusion zone
 * (system back gesture buffer).
 * @param {number} clientX
 * @param {number} screenWidth
 * @returns {boolean}
 */
export function isEdgeSwipe(clientX, screenWidth = typeof window !== 'undefined' ? window.innerWidth : 360) {
  if (typeof clientX !== 'number') return false;
  return clientX < GESTURE_CONSTANTS.EDGE_REJECT_PX || clientX > (screenWidth - GESTURE_CONSTANTS.EDGE_REJECT_PX);
}

/**
 * Decides whether the gesture should lock into horizontal swipe-to-reply,
 * abandon to vertical scrolling, or wait for more movement.
 *
 * Rules:
 * - Movement must exceed AXIS_LOCK_DISTANCE (~8px).
 * - For others' messages (!isMine): swipe rightward (dx > 0). Leftward drags are abandoned.
 * - For own messages (isMine): swipe leftward (dx < 0). Rightward drags are abandoned.
 * - If vertical movement dominates (|dy| > |dx|), abandon.
 * - If horizontal movement dominates (|dx| > 1.2 * |dy|), lock into 'horizontal'.
 * - Otherwise abandon.
 *
 * @param {number} dx - delta X from start
 * @param {number} dy - delta Y from start
 * @param {boolean} isMine - whether the message belongs to current user
 * @returns {'idle' | 'horizontal' | 'abandoned'}
 */
export function decideSwipeAxis(dx, dy, isMine = false) {
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const distance = Math.hypot(dx, dy);

  if (distance < GESTURE_CONSTANTS.AXIS_LOCK_DISTANCE) {
    return 'idle';
  }

  // Directional check:
  // For other's message (!isMine): swipe rightward (dx > 0)
  // For own message (isMine): swipe leftward (dx < 0)
  if (isMine) {
    if (dx >= 0) return 'abandoned';
  } else {
    if (dx <= 0) return 'abandoned';
  }

  // Vertical dominates
  if (absDy > absDx) {
    return 'abandoned';
  }

  // Horizontal dominates
  if (absDx > GESTURE_CONSTANTS.AXIS_LOCK_RATIO * absDy) {
    return 'horizontal';
  }

  return 'abandoned';
}

/**
 * Computes visual displacement with resistance after threshold, capped at MAX_DRAG_PX.
 * @param {number} dx
 * @param {boolean} isMine
 * @returns {number} displacement in px (>= 0)
 */
export function computeSwipeDisplacement(dx, isMine = false) {
  const effective = isMine ? -dx : dx;
  if (effective <= 0) return 0;
  if (effective <= GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX) {
    return effective;
  }
  const overflow = effective - GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX;
  const resisted = GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX + overflow * GESTURE_CONSTANTS.RESISTANCE_FACTOR;
  return Math.min(GESTURE_CONSTANTS.MAX_DRAG_PX, resisted);
}

/**
 * Computes icon style metrics (opacity, scale, filled) based on drag displacement.
 * @param {number} displacementPx
 * @returns {{ progress: number, opacity: number, scale: number, isFilled: boolean }}
 */
export function computeReplyIconMetrics(displacementPx) {
  const progress = Math.min(1, Math.max(0, displacementPx / GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX));
  const isFilled = displacementPx >= GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX;
  return {
    progress,
    opacity: progress,
    scale: 0.5 + 0.5 * progress,
    isFilled,
  };
}

/**
 * Evaluates whether a message is eligible for swipe-to-reply.
 * System messages, deleted messages, and optimistic/failed messages cannot be replied to.
 * @param {object} message
 * @param {boolean} isOverlayOpen
 * @returns {boolean}
 */
export function canSwipeToReply(message, isOverlayOpen = false) {
  if (!message || isOverlayOpen) return false;
  if (message.deleted_at || message.reply_deleted) return false;
  if (message.kind === 'system' || message.kind === 'saala_card') return false;
  if (message._status === 'pending' || message._status === 'failed') return false;
  return true;
}

/**
 * Builds a clean, normalized quote representation from a message row
 * for use in both the composer's ReplyBar and the bubble's QuoteBlock.
 *
 * @param {object} message
 * @param {string} currentUserId
 * @param {Record<string, string>} nicknames
 * @returns {object} quote preview data
 */
export function buildReplyQuotePreview(message, currentUserId = null, nicknames = {}) {
  if (!message) {
    return {
      id: null,
      senderName: 'Original message deleted',
      previewText: 'Original message deleted',
      isDeleted: true,
      kind: 'text',
      mediaPath: null,
      thumbnailUrl: null,
    };
  }

  // Nested reply object (from Supabase client foreign table join)
  const orig = message.reply || null;
  const replyId = message.reply_to_message_id || message.id;

  // Handle deleted original
  if (
    message.reply_deleted ||
    (orig && orig.deleted_at) ||
    (message.reply_to_message_id && !orig && !message.reply_sender_name && !message.reply_body && !message.reply_kind) ||
    (!message.reply_to_message_id && message.deleted_at)
  ) {
    return {
      id: replyId,
      senderName: 'Original message deleted',
      previewText: 'Original message deleted',
      isDeleted: true,
      kind: 'text',
      mediaPath: null,
      thumbnailUrl: null,
    };
  }

  const senderId =
    (orig ? orig.sender_id : null) ||
    message.reply_sender_id ||
    message.sender_id ||
    null;

  const isMe = currentUserId && senderId === currentUserId;
  let senderName = isMe ? 'You' : 'KSL Member';

  if (!isMe) {
    const nick = senderId ? nicknames[senderId] : null;
    if (nick) {
      senderName = nick;
    } else if (orig?.sender?.display_name) {
      senderName = orig.sender.display_name;
    } else if (message.reply_sender_name) {
      senderName = message.reply_sender_name;
    } else if (message.sender?.display_name) {
      senderName = message.sender.display_name;
    } else if (message.display_name) {
      senderName = message.display_name;
    }
  }

  const kind =
    (orig ? orig.kind : null) ||
    message.reply_kind ||
    message.kind ||
    'text';

  const mediaPath =
    (orig ? orig.media_path : null) ||
    message.reply_media_path ||
    message.media_path ||
    null;

  const rawBody =
    orig?.body !== undefined
      ? orig.body
      : message.reply_body !== undefined
      ? message.reply_body
      : message.body;

  let previewText = '';
  switch (kind) {
    case 'image':
      previewText = 'Photo';
      break;
    case 'video':
      previewText = 'Video';
      break;
    case 'sticker':
      previewText = 'Sticker';
      break;
    case 'post_share':
      previewText = rawBody || 'Shared a post';
      break;
    case 'text':
    default:
      previewText = (rawBody || '').trim() || 'Message';
      break;
  }

  const thumbnailUrl =
    message._thumbnailUrl ||
    message.reply_thumbnail_url ||
    orig?._thumbnailUrl ||
    message.thumbnailUrl ||
    null;

  return {
    id: replyId,
    senderId,
    senderName,
    previewText,
    isDeleted: false,
    kind,
    mediaPath,
    thumbnailUrl,
  };
}
