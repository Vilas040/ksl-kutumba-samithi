import { describe, it, expect } from 'vitest';
import {
  DEFAULT_QUICK_REACTIONS,
  isValidEmoji,
  aggregateReactions,
  updateQuickReactionSlots,
  computeMediaButtonLayout,
} from './reactionHelpers';

describe('reactionHelpers', () => {
  describe('isValidEmoji', () => {
    it('accepts standard emojis', () => {
      expect(isValidEmoji('😂')).toBe(true);
      expect(isValidEmoji('😭')).toBe(true);
      expect(isValidEmoji('😮')).toBe(true);
      expect(isValidEmoji('🔥')).toBe(true);
      expect(isValidEmoji('🎉')).toBe(true);
    });

    it('accepts emojis with variation selectors and skin tones', () => {
      expect(isValidEmoji('❤️')).toBe(true);
      expect(isValidEmoji('👍🏽')).toBe(true);
      expect(isValidEmoji('🙏🏿')).toBe(true);
    });

    it('accepts ZWJ sequences', () => {
      expect(isValidEmoji('👨‍👩‍👧')).toBe(true);
      expect(isValidEmoji('🏃‍♂️')).toBe(true);
    });

    it('rejects text, numbers, punctuation, spaces, and empty strings', () => {
      expect(isValidEmoji('')).toBe(false);
      expect(isValidEmoji('   ')).toBe(false);
      expect(isValidEmoji(null)).toBe(false);
      expect(isValidEmoji(undefined)).toBe(false);
      expect(isValidEmoji('hello')).toBe(false);
      expect(isValidEmoji('123')).toBe(false);
      expect(isValidEmoji('!')).toBe(false);
      expect(isValidEmoji('a')).toBe(false);
    });

    it('rejects multiple emojis in a single string', () => {
      expect(isValidEmoji('😂😂')).toBe(false);
      expect(isValidEmoji('❤️🔥')).toBe(false);
      expect(isValidEmoji('👍🏽😂')).toBe(false);
    });
  });

  describe('aggregateReactions', () => {
    it('returns empty structure for empty or invalid input', () => {
      const res = aggregateReactions([], 'u1');
      expect(res.summary).toEqual([]);
      expect(res.totalCount).toBe(0);
      expect(res.myEmoji).toBeNull();
      expect(res.topEmojis).toEqual([]);
    });

    it('groups raw reactions and identifies reacted_by_me', () => {
      const raw = [
        { id: '1', emoji: '😂', user_id: 'u1', created_at: '2026-11-14T01:00:00Z' },
        { id: '2', emoji: '😂', user_id: 'u2', created_at: '2026-11-14T01:01:00Z' },
        { id: '3', emoji: '❤️', user_id: 'u3', created_at: '2026-11-14T01:02:00Z' },
      ];

      const res = aggregateReactions(raw, 'u1');
      expect(res.totalCount).toBe(3);
      expect(res.myEmoji).toBe('😂');
      expect(res.topEmojis).toEqual(['😂', '❤️']);
      expect(res.summary).toHaveLength(2);
      expect(res.summary[0]).toEqual({
        emoji: '😂',
        count: 2,
        reactedByMe: true,
        firstTime: new Date('2026-11-14T01:00:00Z').getTime(),
      });
      expect(res.summary[1]).toEqual({
        emoji: '❤️',
        count: 1,
        reactedByMe: false,
        firstTime: new Date('2026-11-14T01:02:00Z').getTime(),
      });
    });

    it('handles pre-aggregated reaction array from RPC', () => {
      const pre = [
        { emoji: '🔥', count: 5, reacted_by_me: false },
        { emoji: '🎉', count: 2, reacted_by_me: true },
      ];

      const res = aggregateReactions(pre, 'u1');
      expect(res.totalCount).toBe(7);
      expect(res.myEmoji).toBe('🎉');
      expect(res.topEmojis).toEqual(['🔥', '🎉']);
      expect(res.summary[0].count).toBe(5);
      expect(res.summary[1].count).toBe(2);
      expect(res.summary[1].reactedByMe).toBe(true);
    });
  });

  describe('updateQuickReactionSlots', () => {
    it('updates slot at index with new emoji', () => {
      const slots = ['😂', '😭', '❤️', '😮'];
      const res = updateQuickReactionSlots(slots, 0, '🔥');
      expect(res.newSlots).toEqual(['🔥', '😭', '❤️', '😮']);
      expect(res.changed).toBe(true);
      expect(res.swapped).toBe(false);
    });

    it('swaps slots when target emoji already exists in another slot', () => {
      const slots = ['😂', '😭', '❤️', '😮'];
      const res = updateQuickReactionSlots(slots, 0, '❤️'); // slot 0 gets ❤️, slot 2 gets 😂
      expect(res.newSlots).toEqual(['❤️', '😭', '😂', '😮']);
      expect(res.changed).toBe(true);
      expect(res.swapped).toBe(true);
    });

    it('does not change if emoji is already in target slot', () => {
      const slots = ['😂', '😭', '❤️', '😮'];
      const res = updateQuickReactionSlots(slots, 2, '❤️');
      expect(res.newSlots).toEqual(slots);
      expect(res.changed).toBe(false);
      expect(res.swapped).toBe(false);
    });

    it('rejects invalid emojis without changing slots', () => {
      const slots = ['😂', '😭', '❤️', '😮'];
      const res = updateQuickReactionSlots(slots, 1, 'invalid');
      expect(res.newSlots).toEqual(slots);
      expect(res.changed).toBe(false);
    });
  });

  describe('computeMediaButtonLayout', () => {
    it('returns full mode for height >= 168', () => {
      const desktop = computeMediaButtonLayout(200, false, true);
      expect(desktop.mode).toBe('full');
      expect(desktop.buttonSizePx).toBe(40);
      expect(desktop.gapPx).toBe(8);
      expect(desktop.showReply).toBe(true);
      expect(desktop.showDelete).toBe(true);

      const touch = computeMediaButtonLayout(200, true, false);
      expect(touch.showReply).toBe(false);
      expect(touch.showDelete).toBe(false);
    });

    it('returns compact mode for 112 <= height < 168', () => {
      const res = computeMediaButtonLayout(140, false, false);
      expect(res.mode).toBe('compact');
      expect(res.buttonSizePx).toBe(32);
      expect(res.gapPx).toBe(6);
      expect(res.showReply).toBe(true);
    });

    it('returns collapsed mode for height < 112', () => {
      const res = computeMediaButtonLayout(90, true, true);
      expect(res.mode).toBe('collapsed');
      expect(res.buttonSizePx).toBe(36);
    });
  });
});

