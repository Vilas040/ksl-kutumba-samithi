import { describe, expect, it } from 'vitest';
import {
  countUnreadAdminNotes,
  formatAdminNoteDisplayTitle,
  getAdminNoteStatusBadge,
  getAudienceBadge,
  getUnseenAdminNotes,
  validateAdminNoteInput,
} from './adminNotesHelpers';

describe('validateAdminNoteInput', () => {
  it('validates a standard note correctly', () => {
    const res = validateAdminNoteInput({
      title: 'Gathering on Sunday',
      body: 'See you at the usual tea stall at 5 PM.',
      audience: 'members',
      expiry: 'never',
    });
    expect(res.valid).toBe(true);
  });

  it('rejects empty body', () => {
    const res = validateAdminNoteInput({
      title: 'Title',
      body: '   ',
      audience: 'members',
      expiry: 'never',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/cannot be empty/i);
  });

  it('rejects body exceeding 600 characters', () => {
    const res = validateAdminNoteInput({
      title: 'Title',
      body: 'a'.repeat(601),
      audience: 'members',
      expiry: 'never',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/cannot exceed 600 characters/i);
  });

  it('allows body with exactly 600 characters', () => {
    const res = validateAdminNoteInput({
      title: 'Title',
      body: 'a'.repeat(600),
      audience: 'everyone',
      expiry: '24',
    });
    expect(res.valid).toBe(true);
  });

  it('rejects title exceeding 60 characters', () => {
    const res = validateAdminNoteInput({
      title: 't'.repeat(61),
      body: 'Valid body',
      audience: 'members',
      expiry: 'never',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/cannot exceed 60 characters/i);
  });

  it('allows empty/optional title', () => {
    const res = validateAdminNoteInput({
      title: '',
      body: 'Valid body without title',
      audience: 'members',
      expiry: '168',
    });
    expect(res.valid).toBe(true);
  });

  it('rejects invalid audience', () => {
    const res = validateAdminNoteInput({
      title: 'Title',
      body: 'Valid body',
      audience: 'all_friends',
      expiry: 'never',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/must be "members" or "everyone"/i);
  });

  it('rejects invalid expiry', () => {
    const res = validateAdminNoteInput({
      title: 'Title',
      body: 'Valid body',
      audience: 'members',
      expiry: '48',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/invalid expiry/i);
  });
});

describe('formatAdminNoteDisplayTitle', () => {
  it('returns title when present', () => {
    expect(
      formatAdminNoteDisplayTitle({
        title: 'Meeting Tonight',
        body: 'Don’t forget the meeting.',
      })
    ).toBe('Meeting Tonight');
  });

  it('falls back to the first line of body when title is empty', () => {
    expect(
      formatAdminNoteDisplayTitle({
        title: '',
        body: 'Quick reminder for all folks\nSecond line here',
      })
    ).toBe('Quick reminder for all folks');
  });

  it('truncates first line if longer than 50 characters', () => {
    const longLine = 'This is an extremely long first line of the note body that exceeds fifty characters easily';
    const result = formatAdminNoteDisplayTitle({
      title: '',
      body: longLine,
    });
    expect(result).toBe(`${longLine.slice(0, 50)}...`);
  });

  it('handles null / empty note safely', () => {
    expect(formatAdminNoteDisplayTitle(null)).toBe('');
    expect(formatAdminNoteDisplayTitle({})).toBe('Admin Note');
  });
});

describe('getAdminNoteStatusBadge', () => {
  it('returns info for active', () => {
    expect(getAdminNoteStatusBadge('active')).toEqual({ label: 'Active', variant: 'info' });
  });

  it('returns warn for expired', () => {
    expect(getAdminNoteStatusBadge('expired')).toEqual({ label: 'Expired', variant: 'warn' });
  });

  it('returns neutral for retired', () => {
    expect(getAdminNoteStatusBadge('retired')).toEqual({ label: 'Retired', variant: 'neutral' });
  });
});

describe('getAudienceBadge', () => {
  it('returns saffron for members', () => {
    expect(getAudienceBadge('members')).toEqual({ label: 'Members only', variant: 'saffron' });
  });

  it('returns teal for everyone', () => {
    expect(getAudienceBadge('everyone')).toEqual({ label: 'Everyone', variant: 'teal' });
  });
});

describe('countUnreadAdminNotes & getUnseenAdminNotes', () => {
  const sampleNotes = [
    { id: '1', seen_at: '2026-11-13T10:00:00Z', read_at: '2026-11-13T10:05:00Z' },
    { id: '2', seen_at: '2026-11-13T10:00:00Z', read_at: null },
    { id: '3', seen_at: null, read_at: null },
  ];

  it('counts unread notes where read_at is null', () => {
    expect(countUnreadAdminNotes(sampleNotes)).toBe(2);
    expect(countUnreadAdminNotes([])).toBe(0);
    expect(countUnreadAdminNotes(null)).toBe(0);
  });

  it('filters unseen notes where seen_at is null', () => {
    const unseen = getUnseenAdminNotes(sampleNotes);
    expect(unseen).toHaveLength(1);
    expect(unseen[0].id).toBe('3');
    expect(getUnseenAdminNotes([])).toEqual([]);
    expect(getUnseenAdminNotes(null)).toEqual([]);
  });
});

