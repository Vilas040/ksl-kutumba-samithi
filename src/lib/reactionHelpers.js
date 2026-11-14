/**
 * reactionHelpers.js
 *
 * Pure utilities for message reactions and fine-pointer desktop buttons:
 * - Emoji validation (single grapheme, skin tones, ZWJ sequences, variation selectors)
 * - Reaction summaries & grouping (no N+1)
 * - Quick reaction slot management (swapping duplicates, slot progression)
 * - Media button stack responsive layout computation
 */

export const DEFAULT_QUICK_REACTIONS = ['😂', '😭', '❤️', '😮'];

export const REACTION_CONSTANTS = {
  LONG_PRESS_MS: 450,
  MOVE_CANCEL_PX: 8,
  RATE_LIMIT_PER_MIN: 60,
  MAX_SLOTS: 4,
};

/**
 * Validates whether a string is a single valid native emoji grapheme.
 * Rejects text letters, numbers, punctuation, whitespace, empty strings,
 * and multiple emojis.
 */
export function isValidEmoji(str) {
  if (!str || typeof str !== 'string') return false;
  const trimmed = str.trim();
  if (!trimmed || trimmed.length > 16) return false;

  // Use Intl.Segmenter if available in the JS engine
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const segments = Array.from(segmenter.segment(trimmed));
    if (segments.length !== 1) return false;

    const grapheme = segments[0].segment;
    // Reject ASCII letters, digits, whitespace, or punctuation
    if (/^[a-zA-Z0-9\s.,!?:;'"_+=~`@#$%^&*()[\]{}|\\/<>-]+$/.test(grapheme)) {
      return false;
    }

    try {
      return /\p{Extended_Pictographic}/u.test(grapheme);
    } catch {
      return grapheme.length > 0;
    }
  }

  // Fallback regex with Unicode properties
  try {
    const regex =
      /^(\p{Extended_Pictographic}|\p{Emoji_Presentation})(\p{Emoji_Modifier}|\uFE0F|\u200D(\p{Extended_Pictographic}|\p{Emoji_Presentation}))*$/u;
    return regex.test(trimmed);
  } catch {
    return trimmed.length > 0 && !/[a-zA-Z0-9\s]/.test(trimmed);
  }
}

/**
 * Aggregates a list of message reactions into a sorted summary for chips and sheets.
 * Handles both raw arrays [{ id, emoji, user_id, created_at }] and
 * pre-aggregated arrays [{ emoji, count, reacted_by_me }].
 */
export function aggregateReactions(reactions, currentUserId) {
  if (!Array.isArray(reactions) || reactions.length === 0) {
    return {
      summary: [],
      totalCount: 0,
      myEmoji: null,
      topEmojis: [],
    };
  }

  // Check if already pre-aggregated
  const isPreAggregated = reactions.some((r) => typeof r.count === 'number');

  if (isPreAggregated) {
    let totalCount = 0;
    let myEmoji = null;
    const summary = reactions
      .filter((r) => r.emoji && r.count > 0)
      .map((r) => {
        const reactedByMe = Boolean(r.reacted_by_me);
        if (reactedByMe) myEmoji = r.emoji;
        totalCount += r.count;
        return {
          emoji: r.emoji,
          count: r.count,
          reactedByMe,
        };
      })
      .sort((a, b) => b.count - a.count);

    const topEmojis = summary.slice(0, 3).map((s) => s.emoji);

    return {
      summary,
      totalCount,
      myEmoji,
      topEmojis,
    };
  }

  // Group raw reactions by emoji
  const map = new Map();
  let myEmoji = null;

  for (const r of reactions) {
    if (!r || !r.emoji) continue;
    const emoji = r.emoji;
    const isMe = currentUserId && r.user_id === currentUserId;
    if (isMe) myEmoji = emoji;

    if (!map.has(emoji)) {
      map.set(emoji, {
        emoji,
        count: 0,
        reactedByMe: false,
        firstTime: r.created_at ? new Date(r.created_at).getTime() : 0,
      });
    }

    const entry = map.get(emoji);
    entry.count += 1;
    if (isMe) entry.reactedByMe = true;
  }

  const summary = Array.from(map.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.firstTime - b.firstTime;
  });

  const totalCount = summary.reduce((acc, s) => acc + s.count, 0);
  const topEmojis = summary.slice(0, 3).map((s) => s.emoji);

  return {
    summary,
    totalCount,
    myEmoji,
    topEmojis,
  };
}

/**
 * Updates quick reaction slots in customize mode.
 * If newEmoji already exists in another slot, swaps places with the target slot.
 * Ensures exactly 4 distinct emojis.
 */
export function updateQuickReactionSlots(currentSlots, targetSlotIndex, newEmoji) {
  const slots = Array.isArray(currentSlots) && currentSlots.length === 4
    ? [...currentSlots]
    : [...DEFAULT_QUICK_REACTIONS];

  const targetIdx = Math.max(0, Math.min(3, targetSlotIndex));
  if (!isValidEmoji(newEmoji)) {
    return { newSlots: slots, changed: false, swapped: false };
  }

  const existingIdx = slots.indexOf(newEmoji);

  if (existingIdx === targetIdx) {
    return { newSlots: slots, changed: false, swapped: false };
  }

  if (existingIdx !== -1) {
    // Duplicate detected: swap places
    const temp = slots[targetIdx];
    slots[targetIdx] = newEmoji;
    slots[existingIdx] = temp;
    return { newSlots: slots, changed: true, swapped: true };
  }

  // Normal assignment
  slots[targetIdx] = newEmoji;
  return { newSlots: slots, changed: true, swapped: false };
}

/**
 * Computes responsive sizing and layout mode for media action button stacks.
 * - renderedHeightPx >= 168: 'full' (40px buttons, 8px gap)
 * - 112 <= renderedHeightPx < 168: 'compact' (32px buttons, 6px gap)
 * - renderedHeightPx < 112: 'collapsed' (single 36px '⋯' more button opening small menu)
 * - Desktop: Reply -> React -> Delete
 * - Touch: React -> Delete (no Reply, swipe handles it)
 */
export function computeMediaButtonLayout(renderedHeightPx, isTouch, canDelete = false) {
  const height = typeof renderedHeightPx === 'number' ? renderedHeightPx : 200;

  let mode = 'full';
  let buttonSizePx = 40;
  let gapPx = 8;

  if (height >= 168) {
    mode = 'full';
    buttonSizePx = 40;
    gapPx = 8;
  } else if (height >= 112) {
    mode = 'compact';
    buttonSizePx = 32;
    gapPx = 6;
  } else {
    mode = 'collapsed';
    buttonSizePx = 36;
    gapPx = 0;
  }

  return {
    mode,
    buttonSizePx,
    gapPx,
    showReply: !isTouch,
    showReact: true,
    showDelete: Boolean(canDelete),
  };
}

