import { describe, expect, it } from 'vitest';
import {
  CHAT_MEDIA_MAX_BYTES,
  buildDirectKey,
  validateChatMediaFile,
  validateChatMessagePayload,
  validateStickerFile,
  validateVideoDuration,
  isNearBottom,
  sortConversationsByRecent,
} from './chatHelpers';
import { computeFittedDimensions } from './imageCompression';

describe('buildDirectKey', () => {
  it('orders user IDs deterministically regardless of argument order', () => {
    const idA = '11111111-1111-4111-8111-111111111111';
    const idB = '99999999-9999-4999-8999-999999999999';
    expect(buildDirectKey(idA, idB)).toBe(`${idA}:${idB}`);
    expect(buildDirectKey(idB, idA)).toBe(`${idA}:${idB}`);
  });

  it('rejects missing or identical user IDs', () => {
    expect(() => buildDirectKey('', 'abc')).toThrow();
    expect(() => buildDirectKey('abc', 'abc')).toThrow();
  });
});

describe('computeFittedDimensions (chat image & sticker resize math)', () => {
  it('scales landscape 4000x3000 down to fit within 1280px', () => {
    expect(computeFittedDimensions(4000, 3000, 1280)).toEqual({
      width: 1280,
      height: 960,
    });
  });

  it('scales portrait 1080x2400 down to fit within 1280px', () => {
    expect(computeFittedDimensions(1080, 2400, 1280)).toEqual({
      width: 576,
      height: 1280,
    });
  });

  it('never upscales images smaller than maxDimension', () => {
    expect(computeFittedDimensions(800, 600, 1280)).toEqual({
      width: 800,
      height: 600,
    });
  });

  it('scales custom sticker images down to 256px max side', () => {
    expect(computeFittedDimensions(1024, 512, 256)).toEqual({
      width: 256,
      height: 128,
    });
  });

  it('rejects zero or negative dimensions', () => {
    expect(() => computeFittedDimensions(0, 100, 1280)).toThrow();
    expect(() => computeFittedDimensions(100, -5, 1280)).toThrow();
  });
});

describe('validateChatMediaFile & validateVideoDuration', () => {
  it('accepts valid images and videos up to 8 MB', () => {
    expect(
      validateChatMediaFile({
        name: 'dosa.jpg',
        type: 'image/jpeg',
        size: 120_000,
      })
    ).toEqual({ mediaType: 'image' });

    expect(
      validateChatMediaFile({
        name: 'clip.mp4',
        type: 'video/mp4',
        size: CHAT_MEDIA_MAX_BYTES,
      })
    ).toEqual({ mediaType: 'video' });
  });

  it('rejects files over 8 MB, empty files, and unsupported MIME types', () => {
    expect(() =>
      validateChatMediaFile({
        name: 'huge.mp4',
        type: 'video/mp4',
        size: CHAT_MEDIA_MAX_BYTES + 1,
      })
    ).toThrow(/8 MB/);

    expect(() =>
      validateChatMediaFile({
        name: 'empty.png',
        type: 'image/png',
        size: 0,
      })
    ).toThrow();

    expect(() =>
      validateChatMediaFile({
        name: 'script.pdf',
        type: 'application/pdf',
        size: 5000,
      })
    ).toThrow(/Unsupported file type/);
  });

  it('enforces the 30-second video cap', () => {
    expect(validateVideoDuration(12.4)).toBe(12);
    expect(validateVideoDuration(30)).toBe(30);
    expect(() => validateVideoDuration(30.2)).toThrow(/30 seconds/);
    expect(() => validateVideoDuration(0)).toThrow();
  });

  it('validates sticker image files cleanly', () => {
    expect(
      validateStickerFile({ name: 'fun.png', type: 'image/png', size: 12_000 })
    ).toBe(true);
    expect(() =>
      validateStickerFile({ name: 'clip.mp4', type: 'video/mp4', size: 12_000 })
    ).toThrow();
  });
});

describe('validateChatMessagePayload', () => {
  it('validates text messages (1..2000 chars) and forbids cross-kind fields', () => {
    expect(validateChatMessagePayload({ kind: 'text', body: '  Namaskara! ' })).toEqual({
      kind: 'text',
      body: 'Namaskara!',
    });

    expect(() => validateChatMessagePayload({ kind: 'text', body: '   ' })).toThrow();
    expect(() =>
      validateChatMessagePayload({ kind: 'text', body: 'a'.repeat(2001) })
    ).toThrow(/2000/);
    expect(() =>
      validateChatMessagePayload({
        kind: 'text',
        body: 'hi',
        sticker_id: '10000001-0000-4000-8000-000000000001',
      })
    ).toThrow();
  });

  it('validates sticker, image, and video payloads accurately', () => {
    expect(
      validateChatMessagePayload({
        kind: 'sticker',
        sticker_id: '10000001-0000-4000-8000-000000000001',
      })
    ).toEqual({
      kind: 'sticker',
      sticker_id: '10000001-0000-4000-8000-000000000001',
    });

    expect(() => validateChatMessagePayload({ kind: 'sticker' })).toThrow();

    expect(
      validateChatMessagePayload({
        kind: 'image',
        media_path: 'conv/msg.webp',
        media_w: 800,
        media_h: 600,
        media_bytes: 120_000,
      })
    ).toMatchObject({ kind: 'image', media_bytes: 120_000 });

    expect(() =>
      validateChatMessagePayload({
        kind: 'image',
        media_path: 'conv/msg.webp',
        media_w: 0,
        media_h: 600,
        media_bytes: 120_000,
      })
    ).toThrow();
  });
});

describe('isNearBottom scroll helper', () => {
  it('returns true when element is null or undefined (safe initial state)', () => {
    expect(isNearBottom(null)).toBe(true);
    expect(isNearBottom(undefined)).toBe(true);
  });

  it('accurately identifies when scroll is near bottom vs scrolled up', () => {
    // scrollHeight: 1000, clientHeight: 400. Max scrollTop = 600.
    const atBottom = { scrollHeight: 1000, clientHeight: 400, scrollTop: 600 };
    expect(isNearBottom(atBottom, 120)).toBe(true);

    const nearBottom = { scrollHeight: 1000, clientHeight: 400, scrollTop: 500 }; // 100px away <= 120
    expect(isNearBottom(nearBottom, 120)).toBe(true);

    const scrolledUp = { scrollHeight: 1000, clientHeight: 400, scrollTop: 200 }; // 400px away > 120
    expect(isNearBottom(scrolledUp, 120)).toBe(false);
  });
});

describe('sortConversationsByRecent', () => {
  it('returns empty array when input is not an array or is empty', () => {
    expect(sortConversationsByRecent(null)).toEqual([]);
    expect(sortConversationsByRecent(undefined)).toEqual([]);
    expect(sortConversationsByRecent([])).toEqual([]);
  });

  it('orders conversations with newer message timestamps first', () => {
    const list = [
      { id: 'older', last_message_at: '2026-11-13T10:00:00Z' },
      { id: 'newest', last_message_at: '2026-11-14T00:30:00Z' },
      { id: 'middle', last_message_at: '2026-11-13T18:00:00Z' },
    ];
    const sorted = sortConversationsByRecent(list);
    expect(sorted.map((c) => c.id)).toEqual(['newest', 'middle', 'older']);
  });

  it('falls back to created_at when last_message_at is absent', () => {
    const list = [
      { id: 'conv-c', created_at: '2026-11-10T12:00:00Z' },
      { id: 'conv-a', last_message_at: '2026-11-13T10:00:00Z' },
      { id: 'conv-b', created_at: '2026-11-12T12:00:00Z' },
    ];
    const sorted = sortConversationsByRecent(list);
    expect(sorted.map((c) => c.id)).toEqual(['conv-a', 'conv-b', 'conv-c']);
  });

  it('preserves items with no timestamps at the end without throwing', () => {
    const list = [
      { id: 'no-time' },
      { id: 'has-time', last_message_at: '2026-11-14T01:00:00Z' },
    ];
    const sorted = sortConversationsByRecent(list);
    expect(sorted[0].id).toBe('has-time');
    expect(sorted[1].id).toBe('no-time');
  });
});


