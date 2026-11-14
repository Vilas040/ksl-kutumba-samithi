import { beforeEach, describe, expect, it } from 'vitest';
import {
  TEN_MINUTES_MS,
  THIRTY_MINUTES_MS,
  __resetPopupMemoryFallbackForTest,
  buildGoogleMapsUrl,
  buildIstTimestamp,
  canEditPlannedEvent,
  computeServerClockOffsetMs,
  evaluateReminderPopup,
  formatCountdown,
  getAdjustedNowMs,
  getAttendanceWindowStatus,
  getIstDateKey,
  getIstDayEndMs,
  getPlannedEventState,
  isAttendanceWindowOpen,
  markPopupFlagSeen,
  readSeenPopupFlags,
  selectExpenseParticipants,
  splitIsoToIstInputs,
} from './organiseHelpers';

function makeMemoryStorage(initial = {}, shouldThrow = false) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      if (shouldThrow) throw new Error('Storage denied');
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (shouldThrow) throw new Error('Quota exceeded');
      map.set(k, v);
    },
  };
}

describe('organiseHelpers', () => {
  beforeEach(() => {
    __resetPopupMemoryFallbackForTest();
  });

  describe('server clock offset & IST conversion', () => {
    it('computes clock offset once using RTT midpoint and adjusts client now', () => {
      const serverIso = '2026-11-15T12:00:05.000Z';
      const clientBeforeMs = Date.parse('2026-11-15T12:00:00.000Z');
      const clientAfterMs = Date.parse('2026-11-15T12:00:00.200Z'); // midpoint +100ms
      const offset = computeServerClockOffsetMs({
        serverIso,
        clientBeforeMs,
        clientAfterMs,
      });
      expect(offset).toBe(4900);
      expect(getAdjustedNowMs(offset, Date.parse('2026-11-15T12:00:10.000Z'))).toBe(
        Date.parse('2026-11-15T12:00:14.900Z')
      );
    });

    it('builds and splits timestamps strictly in Asia/Kolkata IST', () => {
      const iso = buildIstTimestamp('2026-11-15', '20:30');
      expect(iso).toBe('2026-11-15T20:30:00+05:30');
      expect(getIstDateKey(iso)).toBe('2026-11-15');
      expect(splitIsoToIstInputs(iso)).toEqual({
        dateStr: '2026-11-15',
        timeStr: '20:30',
      });
      // UTC 20:00 on Nov 15 is 01:30 AM IST on Nov 16
      expect(getIstDateKey('2026-11-15T20:00:00.000Z')).toBe('2026-11-16');
    });
  });

  describe('formatCountdown', () => {
    it('formats days, hours, minutes, seconds cleanly with injected now', () => {
      const startsAt = Date.parse('2026-11-17T18:00:00+05:30');
      const now = Date.parse('2026-11-15T15:54:51+05:30');
      // Difference: 2d 2h 5m 9s
      const result = formatCountdown(startsAt, now);
      expect(result).toEqual({
        days: 2,
        hours: 2,
        minutes: 5,
        seconds: 9,
        totalMs: startsAt - now,
        isZeroOrPast: false,
        text: '2d 02h 05m 09s',
      });
    });

    it('formats sub-day countdown without day prefix and clamps at zero', () => {
      const startsAt = Date.parse('2026-11-15T18:00:00+05:30');
      expect(
        formatCountdown(startsAt, Date.parse('2026-11-15T17:50:00+05:30')).text
      ).toBe('00h 10m 00s');

      const past = formatCountdown(startsAt, startsAt + 5000);
      expect(past.isZeroOrPast).toBe(true);
      expect(past.totalMs).toBe(0);
      expect(past.text).toBe('00h 00m 00s');
    });
  });

  describe('10-minute, zero, and missed reminder popups & shown-once storage', () => {
    const startsAtMs = Date.parse('2026-11-15T19:00:00+05:30');

    it('fires ten_min at <= 10 minutes before start and never after marked seen', () => {
      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: startsAtMs - TEN_MINUTES_MS - 1000,
          siteOpenedAtMs: startsAtMs - 20 * 60 * 1000,
          seenFlags: {},
        })
      ).toBeNull();

      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: startsAtMs - TEN_MINUTES_MS,
          siteOpenedAtMs: startsAtMs - 20 * 60 * 1000,
          seenFlags: {},
        })
      ).toBe('ten_min');

      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: startsAtMs - 5 * 60 * 1000,
          siteOpenedAtMs: startsAtMs - 20 * 60 * 1000,
          seenFlags: { tenMin: true },
        })
      ).toBeNull();
    });

    it('fires zero popup at zero while open, never shows missed if zero was seen', () => {
      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: startsAtMs,
          siteOpenedAtMs: startsAtMs - 5 * 60 * 1000,
          seenFlags: { tenMin: true },
        })
      ).toBe('zero');

      // Once zero has been shown, later checks must NOT show missed
      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: startsAtMs + 20 * 60 * 1000,
          siteOpenedAtMs: startsAtMs - 5 * 60 * 1000,
          seenFlags: { tenMin: true, zero: true },
        })
      ).toBeNull();
    });

    it('shows "You missed it" once when opening site after start passed', () => {
      const openedLate = startsAtMs + 10 * 60 * 1000;
      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: openedLate,
          siteOpenedAtMs: openedLate,
          seenFlags: {},
        })
      ).toBe('missed');

      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          nowMs: openedLate + 5000,
          siteOpenedAtMs: openedLate,
          seenFlags: { missed: true },
        })
      ).toBeNull();
    });

    it('never shows reminder popups for cancelled events', () => {
      expect(
        evaluateReminderPopup({
          eventId: 'ev1',
          startsAtMs,
          cancelledAt: '2026-11-15T10:00:00Z',
          nowMs: startsAtMs - 60000,
          seenFlags: {},
        })
      ).toBeNull();
    });

    it('persists shown-once flags in localStorage and copes with empty or throwing storage', () => {
      const storage = makeMemoryStorage();
      expect(readSeenPopupFlags(storage, 'u1', 'ev1')).toEqual({
        tenMin: false,
        zero: false,
        missed: false,
      });

      markPopupFlagSeen(storage, 'u1', 'ev1', 'tenMin');
      expect(readSeenPopupFlags(storage, 'u1', 'ev1')).toEqual({
        tenMin: true,
        zero: false,
        missed: false,
      });

      // Corrupt JSON in storage must not throw
      const corrupt = makeMemoryStorage({
        'ksl_organise_popups_v1:u2:ev2': '{bad-json',
      });
      expect(readSeenPopupFlags(corrupt, 'u2', 'ev2')).toEqual({
        tenMin: false,
        zero: false,
        missed: false,
      });

      // Throwing localStorage still remembers inside session fallback without throwing
      const broken = makeMemoryStorage({}, true);
      expect(() => markPopupFlagSeen(broken, 'u3', 'ev3', 'zero')).not.toThrow();
      expect(readSeenPopupFlags(broken, 'u3', 'ev3').zero).toBe(true);
    });
  });

  describe('attendance window (unlocked before end of IST day)', () => {
    const startsAt = '2026-11-15T20:00:00+05:30';
    const startsAtMs = Date.parse(startsAt);
    const dayEndMs = getIstDayEndMs(startsAt); // 2026-11-16T00:00:00+05:30

    it('stays open before start and closes at end of event IST day', () => {
      expect(
        isAttendanceWindowOpen({ starts_at: startsAt }, startsAtMs - 24 * 60 * 60 * 1000)
      ).toBe(true);
      expect(
        isAttendanceWindowOpen({ starts_at: startsAt }, startsAtMs - THIRTY_MINUTES_MS)
      ).toBe(true);
      expect(
        isAttendanceWindowOpen({ starts_at: startsAt }, startsAtMs + 60 * 60 * 1000)
      ).toBe(true);
      expect(
        isAttendanceWindowOpen({ starts_at: startsAt }, dayEndMs - 1)
      ).toBe(true);
      expect(
        isAttendanceWindowOpen({ starts_at: startsAt }, dayEndMs)
      ).toBe(false);
      expect(
        isAttendanceWindowOpen(
          { starts_at: startsAt, cancelled_at: '2026-11-15T12:00:00Z' },
          startsAtMs
        )
      ).toBe(false);
    });

    it('reports open, closed, and unavailable statuses accurately', () => {
      expect(
        getAttendanceWindowStatus({ starts_at: startsAt }, startsAtMs - 24 * 60 * 60 * 1000)
      ).toBe('open');
      expect(
        getAttendanceWindowStatus({ starts_at: startsAt }, startsAtMs)
      ).toBe('open');
      expect(getAttendanceWindowStatus({ starts_at: startsAt }, dayEndMs)).toBe('closed');
      expect(
        getAttendanceWindowStatus(
          { starts_at: startsAt, cancelled_at: '2026-11-15T12:00:00Z' },
          startsAtMs
        )
      ).toBe('unavailable');
    });
  });

  describe('event states and creator edit permissions', () => {
    const ev = {
      id: 'ev1',
      created_by: 'u1',
      starts_at: '2026-11-15T20:00:00+05:30',
      cancelled_at: null,
    };

    it('computes upcoming, today, past, and cancelled states in IST', () => {
      expect(getPlannedEventState(ev, Date.parse('2026-11-14T23:59:59+05:30'))).toBe('upcoming');
      expect(getPlannedEventState(ev, Date.parse('2026-11-15T00:01:00+05:30'))).toBe('today');
      expect(getPlannedEventState(ev, Date.parse('2026-11-16T00:00:01+05:30'))).toBe('past');
      expect(
        getPlannedEventState(
          { ...ev, cancelled_at: '2026-11-14T10:00:00Z' },
          Date.parse('2026-11-14T12:00:00+05:30')
        )
      ).toBe('cancelled');
    });

    it('falls back to event_date when starts_at is absent and correctly marks past', () => {
      const fallbackEv = {
        id: 'ev2',
        created_by: 'u1',
        event_date: '2026-11-10',
        starts_at: null,
        cancelled_at: null,
      };
      expect(getPlannedEventState(fallbackEv, Date.parse('2026-11-15T12:00:00+05:30'))).toBe('past');
      expect(getPlannedEventState(fallbackEv, Date.parse('2026-11-09T12:00:00+05:30'))).toBe('upcoming');
      expect(getPlannedEventState(fallbackEv, Date.parse('2026-11-10T12:00:00+05:30'))).toBe('today');
    });

    it('allows only creator to edit strictly before start and while not cancelled', () => {
      const startMs = Date.parse(ev.starts_at);
      expect(canEditPlannedEvent(ev, 'u1', startMs - 1000)).toBe(true);
      expect(canEditPlannedEvent(ev, 'u1', startMs)).toBe(false);
      expect(canEditPlannedEvent(ev, 'u2', startMs - 1000)).toBe(false);
      expect(
        canEditPlannedEvent(
          { ...ev, cancelled_at: '2026-11-14T10:00:00Z' },
          'u1',
          startMs - 1000
        )
      ).toBe(false);
    });
  });

  describe('selectExpenseParticipants & Google Maps URL', () => {
    it('picks going members plus creator when some members answered going', () => {
      expect(
        selectExpenseParticipants({
          creatorId: 'u1',
          invites: [
            { user_id: 'u2', rsvp: 'going' },
            { user_id: 'u3', rsvp: 'not_going' },
            { user_id: 'u4', rsvp: null },
            { user_id: 'u5', rsvp: 'going' },
          ],
        })
      ).toEqual(['u1', 'u2', 'u5']);
    });

    it('falls back to all invited members plus creator when nobody answered', () => {
      expect(
        selectExpenseParticipants({
          creatorId: 'u1',
          invites: [
            { user_id: 'u3', rsvp: null },
            { user_id: 'u2', rsvp: null },
          ],
        })
      ).toEqual(['u1', 'u2', 'u3']);
    });

    it('always includes creator even when not listed or everyone declined', () => {
      expect(
        selectExpenseParticipants({
          creatorId: 'u1',
          invites: [
            { user_id: 'u2', rsvp: 'not_going' },
            { user_id: 'u3', rsvp: 'not_going' },
          ],
        })
      ).toEqual(['u1']);
    });

    it('builds plain Google Maps search links without API keys', () => {
      expect(buildGoogleMapsUrl(12.9056123, 77.5641456)).toBe(
        'https://www.google.com/maps/search/?api=1&query=12.905612,77.564146'
      );
      expect(buildGoogleMapsUrl(null, null)).toBe('');
      expect(buildGoogleMapsUrl(200, 77)).toBe('');
    });
  });
});

