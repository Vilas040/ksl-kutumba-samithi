import { describe, expect, it } from 'vitest';
import {
  MAX_CAPTION_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_POST_IMAGES,
  POSTS_PAGE_SIZE,
  formatPostError,
  formatPostTime,
} from './postHelpers';

describe('postHelpers', () => {
  it('exports correct constants', () => {
    expect(POSTS_PAGE_SIZE).toBe(20);
    expect(MAX_POST_IMAGES).toBe(4);
    expect(MAX_CAPTION_LENGTH).toBe(500);
    expect(MAX_COMMENT_LENGTH).toBe(500);
  });

  describe('formatPostTime', () => {
    it('returns empty string for null or invalid date', () => {
      expect(formatPostTime(null)).toBe('');
      expect(formatPostTime('')).toBe('');
      expect(formatPostTime('not-a-date')).toBe('');
    });

    it('formats times less than 1 minute as "Just now"', () => {
      const now = new Date().toISOString();
      expect(formatPostTime(now)).toBe('Just now');
    });

    it('formats times in minutes correctly', () => {
      const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      expect(formatPostTime(fiveMinsAgo)).toBe('5m ago');
    });

    it('formats times in hours correctly ("21h ago")', () => {
      const twentyOneHoursAgo = new Date(Date.now() - 21 * 3600 * 1000).toISOString();
      expect(formatPostTime(twentyOneHoursAgo)).toBe('21h ago');
    });

    it('formats times within 7 days as days ("2d ago")', () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
      expect(formatPostTime(twoDaysAgo)).toBe('2d ago');

      const sixDaysAgo = new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString();
      expect(formatPostTime(sixDaysAgo)).toBe('6d ago');
    });

    it('formats dates older than 7 days with Asia/Kolkata timezone', () => {
      const pastDate = new Date('2025-01-15T10:00:00Z').toISOString();
      const formatted = formatPostTime(pastDate);
      expect(formatted).toBeTruthy();
      expect(formatted).toContain('2025');
    });
  });

  describe('formatPostError', () => {
    it('handles database schema missing code (PGRST202)', () => {
      const err = { code: 'PGRST202', message: 'Could not find function' };
      const formatted = formatPostError(err);
      expect(formatted.code).toBe('PGRST202');
      expect(formatted.message).toContain('Photo posts setup is incomplete');
    });

    it('handles auth required', () => {
      const err = { message: 'Authentication required.' };
      const formatted = formatPostError(err);
      expect(formatted.code).toBe('AUTH_REQ');
      expect(formatted.message).toContain('session could not be verified');
    });

    it('handles permission denied (42501)', () => {
      const err = { code: '42501', message: 'permission denied for table' };
      const formatted = formatPostError(err);
      expect(formatted.code).toBe('42501');
      expect(formatted.message).toContain('do not have permission');
    });

    it('handles network error', () => {
      const err = { code: 'NETWORK', message: 'Failed to fetch' };
      const formatted = formatPostError(err);
      expect(formatted.code).toBe('NETWORK');
      expect(formatted.message).toContain('internet connection');
    });

    it('uses fallback message for general errors', () => {
      const err = { message: 'Unknown error occurred' };
      const formatted = formatPostError(err, 'Something custom went wrong');
      expect(formatted.message).toBe('Something custom went wrong');
    });
  });

  describe('Aspect ratio clamping limits', () => {
    const MIN_RATIO = 1 / 1.6; // 0.625
    const MAX_RATIO = 2.4;

    function clampRatio(w, h) {
      const r = w / h;
      const isOutOfRange = r < MIN_RATIO || r > MAX_RATIO;
      const frameRatio = Math.max(MIN_RATIO, Math.min(MAX_RATIO, r));
      return { ratio: r, isOutOfRange, frameRatio };
    }

    it('handles 1:1 square uncropped', () => {
      const res = clampRatio(1000, 1000);
      expect(res.ratio).toBe(1);
      expect(res.isOutOfRange).toBe(false);
      expect(res.frameRatio).toBe(1);
    });

    it('handles 4:5 portrait uncropped', () => {
      const res = clampRatio(800, 1000);
      expect(res.ratio).toBe(0.8);
      expect(res.isOutOfRange).toBe(false);
      expect(res.frameRatio).toBe(0.8);
    });

    it('handles 16:9 landscape uncropped', () => {
      const res = clampRatio(1600, 900);
      expect(res.ratio).toBeCloseTo(16 / 9, 2);
      expect(res.isOutOfRange).toBe(false);
      expect(res.frameRatio).toBeCloseTo(16 / 9, 2);
    });

    it('handles 21:9 ultrawide uncropped', () => {
      const res = clampRatio(2100, 900);
      expect(res.ratio).toBeCloseTo(2.333, 2);
      expect(res.isOutOfRange).toBe(false);
      expect(res.frameRatio).toBeCloseTo(2.333, 2);
    });

    it('clamps very tall image (1:3) to 1:1.6 and marks out-of-range', () => {
      const res = clampRatio(300, 900); // 1:3 (0.333)
      expect(res.ratio).toBeCloseTo(0.333, 2);
      expect(res.isOutOfRange).toBe(true);
      expect(res.frameRatio).toBeCloseTo(MIN_RATIO, 3);
    });

    it('clamps very wide panorama (3:1) to 2.4:1 and marks out-of-range', () => {
      const res = clampRatio(3000, 1000); // 3:1 (3.0)
      expect(res.ratio).toBe(3.0);
      expect(res.isOutOfRange).toBe(true);
      expect(res.frameRatio).toBe(MAX_RATIO);
    });
  });
});

