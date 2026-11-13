import { describe, expect, it } from 'vitest';
import { sanitizeRedirectPath } from './authHelpers';
import {
  MAX_SHARE_NOTE_LENGTH,
  MAX_SHARE_TARGETS,
  MAX_SHARES_PER_HOUR,
  validatePostShareParams,
  validateShareTarget,
} from './postShareHelpers';

describe('postShare redirect safety (sanitizeRedirectPath)', () => {
  it('accepts safe same-origin relative paths', () => {
    expect(sanitizeRedirectPath('/p/abc-123')).toBe('/p/abc-123');
    expect(sanitizeRedirectPath('/posts')).toBe('/posts');
    expect(sanitizeRedirectPath('/p/123?tab=comments#hash')).toBe('/p/123?tab=comments#hash');
    expect(sanitizeRedirectPath('/')).toBe('/');
  });

  it('rejects protocol-relative open redirect URLs', () => {
    expect(sanitizeRedirectPath('//evil.com')).toBe('/');
    expect(sanitizeRedirectPath('//evil.com/p/123')).toBe('/');
    expect(sanitizeRedirectPath('///evil.com')).toBe('/');
  });

  it('rejects backslash open redirect attempts', () => {
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/');
    expect(sanitizeRedirectPath('\\\\evil.com')).toBe('/');
    expect(sanitizeRedirectPath('/path\\with\\backslash')).toBe('/');
  });

  it('rejects absolute URLs and schemes', () => {
    expect(sanitizeRedirectPath('https://evil.com')).toBe('/');
    expect(sanitizeRedirectPath('http://evil.com/p/123')).toBe('/');
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/');
    expect(sanitizeRedirectPath('data:text/html,evil')).toBe('/');
  });

  it('rejects control characters, newlines, and non-strings', () => {
    expect(sanitizeRedirectPath(null)).toBe('/');
    expect(sanitizeRedirectPath(undefined)).toBe('/');
    expect(sanitizeRedirectPath(12345)).toBe('/');
    expect(sanitizeRedirectPath('')).toBe('/');
    expect(sanitizeRedirectPath('   ')).toBe('/');
    expect(sanitizeRedirectPath('/p/123\n\r')).toBe('/');
  });

  it('supports custom fallback path', () => {
    expect(sanitizeRedirectPath('//attacker.com', '/fallback')).toBe('/fallback');
  });
});

describe('postShare RPC validation rules (validatePostShareParams)', () => {
  const validPost = { id: 'post-1', is_author_blocked: false };
  const validTargets = [{ id: 'target-1', type: 'member' }];

  it('allows active members and admins to share', () => {
    const memberRes = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: validPost,
      targets: validTargets,
    });
    expect(memberRes.valid).toBe(true);

    const adminRes = validatePostShareParams({
      callerRole: 'admin',
      isCallerBlocked: false,
      post: validPost,
      targets: validTargets,
    });
    expect(adminRes.valid).toBe(true);
  });

  it('rejects visitors from sharing', () => {
    const res = validatePostShareParams({
      callerRole: 'visitor',
      isCallerBlocked: false,
      post: validPost,
      targets: validTargets,
    });
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Only active members and admins can share posts');
  });

  it('rejects blocked callers from sharing', () => {
    const res = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: true,
      post: validPost,
      targets: validTargets,
    });
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Access denied: blocked account');
  });

  it('rejects sharing non-existent or blocked-author post', () => {
    const missingRes = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: null,
      targets: validTargets,
    });
    expect(missingRes.valid).toBe(false);
    expect(missingRes.error).toContain('Post not found or not accessible');

    const blockedAuthorRes = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: { id: 'p1', is_author_blocked: true },
      targets: validTargets,
    });
    expect(blockedAuthorRes.valid).toBe(false);
    expect(blockedAuthorRes.error).toContain('Post not found or not accessible');
  });

  it('validates targets count between 1 and 10', () => {
    const emptyTargets = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: validPost,
      targets: [],
    });
    expect(emptyTargets.valid).toBe(false);
    expect(emptyTargets.error).toContain('at least 1 chat');

    const elevenTargets = Array.from({ length: 11 }, (_, i) => ({
      id: `t-${i}`,
      type: 'member',
    }));
    const tooMany = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: validPost,
      targets: elevenTargets,
    });
    expect(tooMany.valid).toBe(false);
    expect(tooMany.error).toContain(`at most ${MAX_SHARE_TARGETS} chats`);
  });

  it('enforces 30 shares per hour rate limit', () => {
    const rateLimited = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: validPost,
      targets: validTargets,
      recentHourlySharesCount: MAX_SHARES_PER_HOUR,
    });
    expect(rateLimited.valid).toBe(false);
    expect(rateLimited.error).toContain('Rate limit reached');
  });

  it('trims note and enforces max 140 chars', () => {
    const validNote = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: validPost,
      targets: validTargets,
      note: '  Hey check this out!  ',
    });
    expect(validNote.valid).toBe(true);
    expect(validNote.note).toBe('Hey check this out!');

    const tooLong = validatePostShareParams({
      callerRole: 'member',
      isCallerBlocked: false,
      post: validPost,
      targets: validTargets,
      note: 'a'.repeat(141),
    });
    expect(tooLong.valid).toBe(false);
    expect(tooLong.error).toContain(`at most ${MAX_SHARE_NOTE_LENGTH} characters`);
  });
});

describe('postShare target validations (validateShareTarget)', () => {
  const callerId = 'user-caller';
  const myGroups = new Set(['group-1', 'group-2']);

  it('allows sharing to a group the caller belongs to', () => {
    const res = validateShareTarget({
      target: { id: 'group-1', type: 'group' },
      callerUserId: callerId,
      callerGroupIds: myGroups,
    });
    expect(res.success).toBe(true);
  });

  it('fails when sharing to a group the caller is not a member of', () => {
    const res = validateShareTarget({
      target: { id: 'group-unjoined', type: 'group' },
      callerUserId: callerId,
      callerGroupIds: myGroups,
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain('You are not a member of this group');
  });

  it('allows sharing to an active non-blocked member', () => {
    const res = validateShareTarget({
      target: { id: 'member-1', type: 'member', role: 'member', is_blocked: false },
      callerUserId: callerId,
      callerGroupIds: myGroups,
    });
    expect(res.success).toBe(true);
  });

  it('fails when sharing to self', () => {
    const res = validateShareTarget({
      target: { id: callerId, type: 'member', role: 'member', is_blocked: false },
      callerUserId: callerId,
      callerGroupIds: myGroups,
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain('Cannot share with yourself');
  });

  it('fails when sharing to a blocked member', () => {
    const res = validateShareTarget({
      target: { id: 'member-blocked', type: 'member', role: 'member', is_blocked: true },
      callerUserId: callerId,
      callerGroupIds: myGroups,
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain('Member is blocked');
  });

  it('fails when sharing to a visitor member target', () => {
    const res = validateShareTarget({
      target: { id: 'visitor-1', type: 'member', role: 'visitor', is_blocked: false },
      callerUserId: callerId,
      callerGroupIds: myGroups,
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain('Member is not active');
  });
});

