import { describe, expect, it } from 'vitest';
import { formatFriendOfLine, needsCircleChoice } from './circleHelpers';

describe('needsCircleChoice', () => {
  const baseSession = { user: { id: 'u1' } };
  const baseProfile = { id: 'u1', display_name: 'Ananya', is_blocked: false };

  it('returns true for an active member with no circle', () => {
    expect(
      needsCircleChoice({
        session: baseSession,
        profile: baseProfile,
        role: 'member',
        isBlocked: false,
        circles: [],
        circlesLoaded: true,
      })
    ).toBe(true);
  });

  it('returns false for a member who already belongs to a circle', () => {
    expect(
      needsCircleChoice({
        session: baseSession,
        profile: baseProfile,
        role: 'member',
        isBlocked: false,
        circles: [{ circle_id: 'c1', label: 'Vilas', name: "Vilas's circle" }],
        circlesLoaded: true,
      })
    ).toBe(false);
  });

  it('returns false for a visitor even with no circles', () => {
    expect(
      needsCircleChoice({
        session: baseSession,
        profile: baseProfile,
        role: 'visitor',
        isBlocked: false,
        circles: [],
        circlesLoaded: true,
      })
    ).toBe(false);
  });

  it('returns false for a blocked user', () => {
    expect(
      needsCircleChoice({
        session: baseSession,
        profile: { ...baseProfile, is_blocked: true },
        role: 'member',
        isBlocked: true,
        circles: [],
        circlesLoaded: true,
      })
    ).toBe(false);
  });

  it('returns false for an admin or circle owner', () => {
    expect(
      needsCircleChoice({
        session: baseSession,
        profile: baseProfile,
        role: 'admin',
        isBlocked: false,
        circles: [],
        circlesLoaded: true,
      })
    ).toBe(false);

    expect(
      needsCircleChoice({
        session: baseSession,
        profile: baseProfile,
        role: 'member',
        isBlocked: false,
        circles: [
          { circle_id: 'c1', label: 'Vilas', source: 'owner' },
          { circle_id: 'c2', label: 'Krithik', source: 'owner' },
        ],
        circlesLoaded: true,
      })
    ).toBe(false);
  });

  it('returns false when logged out or while circles are not yet loaded', () => {
    expect(
      needsCircleChoice({
        session: null,
        profile: null,
        role: null,
        circles: [],
      })
    ).toBe(false);

    expect(
      needsCircleChoice({
        session: baseSession,
        profile: baseProfile,
        role: 'member',
        circles: [],
        circlesLoaded: false,
      })
    ).toBe(false);
  });
});

describe('formatFriendOfLine', () => {
  it('formats 0, 1, and 2 circles clearly', () => {
    expect(formatFriendOfLine([])).toBe('');
    expect(formatFriendOfLine([{ label: 'Vilas' }])).toBe('Friend of Vilas');
    expect(formatFriendOfLine([{ label: 'Vilas' }, { label: 'Krithik' }])).toBe(
      'Friend of Vilas & Krithik'
    );
  });
});

