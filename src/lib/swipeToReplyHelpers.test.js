import { describe, it, expect } from 'vitest';
import {
  GESTURE_CONSTANTS,
  isEdgeSwipe,
  decideSwipeAxis,
  computeSwipeDisplacement,
  computeReplyIconMetrics,
  canSwipeToReply,
  buildReplyQuotePreview,
} from './swipeToReplyHelpers';

describe('swipeToReplyHelpers', () => {
  describe('isEdgeSwipe', () => {
    const screenWidth = 400;

    it('rejects gestures starting within 24px of the left edge', () => {
      expect(isEdgeSwipe(0, screenWidth)).toBe(true);
      expect(isEdgeSwipe(10, screenWidth)).toBe(true);
      expect(isEdgeSwipe(23, screenWidth)).toBe(true);
    });

    it('rejects gestures starting within 24px of the right edge', () => {
      expect(isEdgeSwipe(380, screenWidth)).toBe(true);
      expect(isEdgeSwipe(399, screenWidth)).toBe(true);
      expect(isEdgeSwipe(400, screenWidth)).toBe(true);
    });

    it('allows gestures starting in the safe middle area', () => {
      expect(isEdgeSwipe(24, screenWidth)).toBe(false);
      expect(isEdgeSwipe(150, screenWidth)).toBe(false);
      expect(isEdgeSwipe(376, screenWidth)).toBe(false);
    });
  });

  describe('decideSwipeAxis', () => {
    it('returns idle before 8px movement threshold', () => {
      expect(decideSwipeAxis(3, 3)).toBe('idle');
      expect(decideSwipeAxis(5, 0)).toBe('idle');
      expect(decideSwipeAxis(0, 7)).toBe('idle');
    });

    it('for others messages (!isMine): abandons leftward drags, locks rightward', () => {
      expect(decideSwipeAxis(-15, 0, false)).toBe('abandoned');
      expect(decideSwipeAxis(-20, 5, false)).toBe('abandoned');
      expect(decideSwipeAxis(20, 5, false)).toBe('horizontal');
      expect(decideSwipeAxis(30, 0, false)).toBe('horizontal');
    });

    it('for own messages (isMine): abandons rightward drags, locks leftward', () => {
      expect(decideSwipeAxis(15, 0, true)).toBe('abandoned');
      expect(decideSwipeAxis(20, 5, true)).toBe('abandoned');
      expect(decideSwipeAxis(-20, 5, true)).toBe('horizontal');
      expect(decideSwipeAxis(-30, 0, true)).toBe('horizontal');
    });

    it('abandons dominant vertical flick (|dy| > |dx|)', () => {
      expect(decideSwipeAxis(5, 25, false)).toBe('abandoned');
      expect(decideSwipeAxis(-5, 25, true)).toBe('abandoned');
      expect(decideSwipeAxis(10, 40, false)).toBe('abandoned');
      expect(decideSwipeAxis(0, 50, false)).toBe('abandoned');
    });

    it('abandons ambiguous diagonal scroll (|dx| not > 1.2 * |dy|)', () => {
      expect(decideSwipeAxis(15, 14, false)).toBe('abandoned');
      expect(decideSwipeAxis(-15, 14, true)).toBe('abandoned');
      expect(decideSwipeAxis(20, 18, false)).toBe('abandoned');
    });

    it('locks into horizontal when movement clearly dominates', () => {
      expect(decideSwipeAxis(20, 5, false)).toBe('horizontal');
      expect(decideSwipeAxis(-20, 5, true)).toBe('horizontal');
      expect(decideSwipeAxis(18, 10, false)).toBe('horizontal'); // 18 > 12
      expect(decideSwipeAxis(-18, 10, true)).toBe('horizontal');
    });
  });

  describe('computeSwipeDisplacement', () => {
    it('returns 0 for wrong direction or zero dx', () => {
      expect(computeSwipeDisplacement(-10, false)).toBe(0);
      expect(computeSwipeDisplacement(0, false)).toBe(0);
      expect(computeSwipeDisplacement(10, true)).toBe(0);
      expect(computeSwipeDisplacement(0, true)).toBe(0);
    });

    it('moves 1:1 up to 50px threshold for both directions', () => {
      expect(computeSwipeDisplacement(30, false)).toBe(30);
      expect(computeSwipeDisplacement(50, false)).toBe(50);
      expect(computeSwipeDisplacement(-30, true)).toBe(30);
      expect(computeSwipeDisplacement(-50, true)).toBe(50);
    });

    it('applies resistance beyond 50px', () => {
      const at70 = computeSwipeDisplacement(70, false);
      expect(at70).toBe(50 + (70 - 50) * 0.35); // 57px
      expect(at70).toBeLessThan(66);

      const at70Mine = computeSwipeDisplacement(-70, true);
      expect(at70Mine).toBe(57);
    });

    it('caps displacement strictly at MAX_DRAG_PX (66px)', () => {
      expect(computeSwipeDisplacement(150, false)).toBe(66);
      expect(computeSwipeDisplacement(-150, true)).toBe(66);
      expect(computeSwipeDisplacement(300, false)).toBe(66);
    });
  });

  describe('computeReplyIconMetrics', () => {
    it('calculates progress, opacity, and scale smoothly', () => {
      const atZero = computeReplyIconMetrics(0);
      expect(atZero.progress).toBe(0);
      expect(atZero.opacity).toBe(0);
      expect(atZero.scale).toBe(0.5);
      expect(atZero.isFilled).toBe(false);

      const atHalf = computeReplyIconMetrics(25);
      expect(atHalf.progress).toBe(0.5);
      expect(atHalf.scale).toBe(0.75);
      expect(atHalf.isFilled).toBe(false);

      const atThreshold = computeReplyIconMetrics(50);
      expect(atThreshold.progress).toBe(1);
      expect(atThreshold.scale).toBe(1.0);
      expect(atThreshold.isFilled).toBe(true);
    });
  });

  describe('canSwipeToReply', () => {
    it('allows standard user messages', () => {
      expect(canSwipeToReply({ id: '1', kind: 'text' })).toBe(true);
      expect(canSwipeToReply({ id: '2', kind: 'image' })).toBe(true);
      expect(canSwipeToReply({ id: '3', kind: 'video' })).toBe(true);
      expect(canSwipeToReply({ id: '4', kind: 'sticker' })).toBe(true);
      expect(canSwipeToReply({ id: '5', kind: 'post_share' })).toBe(true);
    });

    it('disallows system and saala card messages', () => {
      expect(canSwipeToReply({ id: 's1', kind: 'system' })).toBe(false);
      expect(canSwipeToReply({ id: 's2', kind: 'saala_card' })).toBe(false);
    });

    it('disallows pending or failed messages', () => {
      expect(canSwipeToReply({ id: 'p1', kind: 'text', _status: 'pending' })).toBe(false);
      expect(canSwipeToReply({ id: 'f1', kind: 'text', _status: 'failed' })).toBe(false);
    });

    it('disallows deleted messages', () => {
      expect(canSwipeToReply({ id: 'd1', kind: 'text', deleted_at: '2026-11-14T00:00:00Z' })).toBe(false);
      expect(canSwipeToReply({ id: 'd2', kind: 'text', reply_deleted: true })).toBe(false);
    });

    it('disallows reply when an overlay is open', () => {
      expect(canSwipeToReply({ id: '1', kind: 'text' }, true)).toBe(false);
    });
  });

  describe('buildReplyQuotePreview', () => {
    it('formats a text message preview', () => {
      const quote = buildReplyQuotePreview({
        id: 'msg-1',
        sender_id: 'u-1',
        kind: 'text',
        body: 'Namaste everyone!',
      }, 'u-2', { 'u-1': 'Appu' });

      expect(quote.senderName).toBe('Appu');
      expect(quote.previewText).toBe('Namaste everyone!');
      expect(quote.isDeleted).toBe(false);
    });

    it('resolves self sender to "You"', () => {
      const quote = buildReplyQuotePreview({
        id: 'msg-1',
        sender_id: 'my-id',
        kind: 'text',
        body: 'My note',
      }, 'my-id');

      expect(quote.senderName).toBe('You');
    });

    it('formats photo, video, and sticker previews', () => {
      const imgQuote = buildReplyQuotePreview({ id: 'm1', kind: 'image' });
      expect(imgQuote.previewText).toBe('Photo');

      const vidQuote = buildReplyQuotePreview({ id: 'm2', kind: 'video' });
      expect(vidQuote.previewText).toBe('Video');

      const stQuote = buildReplyQuotePreview({ id: 'm3', kind: 'sticker' });
      expect(stQuote.previewText).toBe('Sticker');
    });

    it('handles soft-deleted original messages properly', () => {
      const deletedQuote = buildReplyQuotePreview({
        id: 'm-del',
        deleted_at: '2026-11-14T00:00:00Z',
      });
      expect(deletedQuote.isDeleted).toBe(true);
      expect(deletedQuote.previewText).toBe('Original message deleted');
      expect(deletedQuote.senderName).toBe('Original message deleted');
    });
  });
});

