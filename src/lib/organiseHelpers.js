import { getSafeErrorCode } from './authHelpers';

export const MAX_PLANNED_EVENT_NOTES_LENGTH = 500;
export const MAX_PLANNED_LOCATION_NAME_LENGTH = 200;
export const POPUP_STORAGE_KEY_PREFIX = 'ksl_organise_popups_v1';

export const TEN_MINUTES_MS = 10 * 60 * 1000;
export const THIRTY_MINUTES_MS = 30 * 60 * 1000;
export const ZERO_POPUP_GRACE_MS = 60 * 1000;
export const IST_OFFSET_MS = 330 * 60 * 1000;

export const EVENT_PURPOSES = [
  { key: 'hangout', label: 'Hangout' },
  { key: 'outing', label: 'Outing' },
  { key: 'drinking', label: 'Drinking' },
  { key: 'trip', label: 'Trip' },
  { key: 'party', label: 'Party' },
  { key: 'food', label: 'Food' },
  { key: 'sports', label: 'Sports' },
  { key: 'other', label: 'Other' },
];

const PURPOSE_MAP = Object.fromEntries(EVENT_PURPOSES.map((p) => [p.key, p.label]));

export function getPurposeLabel(purpose) {
  return PURPOSE_MAP[String(purpose || '').toLowerCase()] || 'Hangout';
}

export function computeServerClockOffsetMs({
  serverIso,
  clientBeforeMs,
  clientAfterMs = clientBeforeMs,
}) {
  const serverMs = Date.parse(serverIso);
  if (!Number.isFinite(serverMs) || !Number.isFinite(clientBeforeMs)) {
    return 0;
  }
  const after = Number.isFinite(clientAfterMs) ? clientAfterMs : clientBeforeMs;
  const midpoint = Math.round((clientBeforeMs + after) / 2);
  return serverMs - midpoint;
}

export function getAdjustedNowMs(offsetMs = 0, clientNowMs = Date.now()) {
  const base = Number.isFinite(clientNowMs) ? clientNowMs : Date.now();
  const off = Number.isFinite(offsetMs) ? offsetMs : 0;
  return base + off;
}

function toMs(msOrIso) {
  if (typeof msOrIso === 'number') return msOrIso;
  if (msOrIso instanceof Date) return msOrIso.getTime();
  if (typeof msOrIso === 'string' && msOrIso.trim()) return Date.parse(msOrIso);
  return Number.NaN;
}

/**
 * Asia/Kolkata has a fixed UTC+05:30 offset with no DST.
 * Returning YYYY-MM-DD in IST via fixed offset arithmetic guarantees
 * identical behavior in browsers and Node regardless of host timezone.
 */
export function getIstDateKey(msOrIso) {
  const ms = toMs(msOrIso);
  if (!Number.isFinite(ms)) return '';
  const shifted = new Date(ms + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getIstDayEndMs(msOrIso) {
  const dateKey = getIstDateKey(msOrIso);
  if (!dateKey) return Number.NaN;
  const [y, m, d] = dateKey.split('-').map(Number);
  // 00:00:00 IST of the next day in UTC milliseconds
  return Date.UTC(y, m - 1, d + 1, 0, 0, 0, 0) - IST_OFFSET_MS;
}

export function splitIsoToIstInputs(msOrIso) {
  const ms = toMs(msOrIso);
  if (!Number.isFinite(ms)) {
    return { dateStr: '', timeStr: '' };
  }
  const shifted = new Date(ms + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hours = String(shifted.getUTCHours()).padStart(2, '0');
  const minutes = String(shifted.getUTCMinutes()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hours}:${minutes}`,
  };
}

export function buildIstTimestamp(dateStr, timeStr) {
  const d = String(dateStr || '').trim();
  const t = String(timeStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(t)) {
    return '';
  }
  const iso = `${d}T${t}:00+05:30`;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '';
  return iso;
}

export function formatIstDateTime(msOrIso) {
  const ms = toMs(msOrIso);
  if (!Number.isFinite(ms)) return '';
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(ms)) + ' IST'
    );
  } catch {
    return new Date(ms).toISOString();
  }
}

export function formatCountdown(startsAtMsOrIso, nowMs) {
  const startsAtMs = toMs(startsAtMsOrIso);
  const now = toMs(nowMs);
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(now)) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
      isZeroOrPast: true,
      text: '00h 00m 00s',
    };
  }

  const rawDiff = startsAtMs - now;
  const diff = Math.max(0, rawDiff);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n) => String(n).padStart(2, '0');
  const text =
    days > 0
      ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
      : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

  return {
    days,
    hours,
    minutes,
    seconds,
    totalMs: diff,
    isZeroOrPast: rawDiff <= 0,
    text,
  };
}

export function getPlannedEventState(event, nowMs) {
  if (!event) return 'past';
  if (event.cancelled_at) return 'cancelled';

  const eventKey = getIstDateKey(event.starts_at);
  const todayKey = getIstDateKey(nowMs);
  if (!eventKey || !todayKey) return 'upcoming';

  if (eventKey > todayKey) return 'upcoming';
  if (eventKey === todayKey) return 'today';
  return 'past';
}

export function canEditPlannedEvent(event, userId, nowMs) {
  if (!event || !userId) return false;
  if (event.created_by !== userId) return false;
  if (event.cancelled_at) return false;
  const startsAtMs = toMs(event.starts_at);
  const now = toMs(nowMs);
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(now)) return false;
  return now < startsAtMs;
}

export function getAttendanceWindowStatus(event, nowMs) {
  if (!event || event.cancelled_at || !event.starts_at) return 'unavailable';
  const startsAtMs = toMs(event.starts_at);
  const now = toMs(nowMs);
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(now)) return 'unavailable';
  const windowStart = startsAtMs - THIRTY_MINUTES_MS;
  const windowEnd = getIstDayEndMs(startsAtMs);
  if (!Number.isFinite(windowEnd)) return 'unavailable';
  if (now < windowStart) return 'before_window';
  if (now < windowEnd) return 'open';
  return 'closed';
}

export function isAttendanceWindowOpen(event, nowMs) {
  return getAttendanceWindowStatus(event, nowMs) === 'open';
}

const memorySeenFallback = new Map();

function getPopupStorageKey(userId, eventId) {
  return `${POPUP_STORAGE_KEY_PREFIX}:${userId}:${eventId}`;
}

export function readSeenPopupFlags(storage, userId, eventId) {
  const empty = { tenMin: false, zero: false, missed: false };
  if (!userId || !eventId) return empty;
  const key = getPopupStorageKey(userId, eventId);
  const mem = memorySeenFallback.get(key) || empty;

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;

  if (!targetStorage) return { ...mem };

  try {
    const raw = targetStorage.getItem(key);
    if (!raw) return { ...mem };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...mem };
    return {
      tenMin: Boolean(parsed.tenMin || mem.tenMin),
      zero: Boolean(parsed.zero || mem.zero),
      missed: Boolean(parsed.missed || mem.missed),
    };
  } catch {
    return { ...mem };
  }
}

export function markPopupFlagSeen(storage, userId, eventId, flag) {
  if (!userId || !eventId) return { tenMin: false, zero: false, missed: false };
  if (!['tenMin', 'zero', 'missed'].includes(flag)) {
    return readSeenPopupFlags(storage, userId, eventId);
  }
  const key = getPopupStorageKey(userId, eventId);
  const next = {
    ...readSeenPopupFlags(storage, userId, eventId),
    [flag]: true,
  };
  memorySeenFallback.set(key, next);

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;

  if (targetStorage) {
    try {
      targetStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Ignore quota / privacy mode errors cleanly
    }
  }
  return next;
}

/**
 * Evaluates which middle-of-screen reminder popup should trigger right now:
 * - 'ten_min': 0 < (startsAtMs - nowMs) <= 10 min, shown once
 * - 'zero': at zero (while watching from before start, or within ZERO_POPUP_GRACE_MS), shown once
 * - 'missed': opened site after start passed (and never saw 'zero'), shown once
 */
export function evaluateReminderPopup({
  eventId,
  startsAtMs,
  cancelledAt = null,
  nowMs,
  siteOpenedAtMs = null,
  seenFlags = {},
}) {
  if (!eventId || cancelledAt) return null;
  const start = toMs(startsAtMs);
  const now = toMs(nowMs);
  if (!Number.isFinite(start) || !Number.isFinite(now)) return null;

  const seen = {
    tenMin: Boolean(seenFlags?.tenMin),
    zero: Boolean(seenFlags?.zero),
    missed: Boolean(seenFlags?.missed),
  };

  const diffMs = start - now;

  if (diffMs > 0 && diffMs <= TEN_MINUTES_MS) {
    return seen.tenMin ? null : 'ten_min';
  }

  if (diffMs <= 0) {
    const elapsedMs = now - start;
    const opened = Number.isFinite(siteOpenedAtMs) ? siteOpenedAtMs : null;

    if (opened !== null) {
      const openedAfterStart = opened > start + 2000;
      if (openedAfterStart) {
        if (!seen.zero && !seen.missed) return 'missed';
        return null;
      }
      // Site was open before/at start
      if (!seen.zero && !seen.missed) {
        if (elapsedMs <= 15 * 60 * 1000) return 'zero';
        return 'missed';
      }
      return null;
    }

    if (elapsedMs <= ZERO_POPUP_GRACE_MS) {
      return seen.zero ? null : 'zero';
    }
    if (!seen.zero && !seen.missed) {
      return 'missed';
    }
  }

  return null;
}

/**
 * Selects participant IDs for the event's Expenses tab:
 * - Members who answered "I'm there" ('going') plus the creator
 * - If nobody answered at all (no 'going' and no 'not_going'), all invited members plus creator
 * - If everyone who answered declined and nobody is 'going', creator (still never bills 'not_going')
 */
export function selectExpenseParticipants({ creatorId, invites = [] }) {
  const safeInvites = Array.isArray(invites) ? invites : [];
  const goingIds = [];
  const allInvitedIds = [];
  let anyAnswered = false;

  for (const inv of safeInvites) {
    const uid = inv?.user_id;
    if (!uid) continue;
    allInvitedIds.push(uid);
    if (inv.rsvp === 'going') {
      goingIds.push(uid);
      anyAnswered = true;
    } else if (inv.rsvp === 'not_going') {
      anyAnswered = true;
    }
  }

  const chosen = new Set();
  if (creatorId) chosen.add(creatorId);

  if (goingIds.length > 0) {
    for (const id of goingIds) chosen.add(id);
  } else if (!anyAnswered) {
    for (const id of allInvitedIds) chosen.add(id);
  }

  return Array.from(chosen).sort((a, b) => String(a).localeCompare(String(b)));
}

export function buildGoogleMapsUrl(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return '';
  if (lat === '' || lng === '') return '';
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return '';
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return '';
  return `https://www.google.com/maps/search/?api=1&query=${nLat.toFixed(6)},${nLng.toFixed(6)}`;
}

export function formatOrganiseError(err, fallback = 'Something went wrong. Please try again.') {
  const code = getSafeErrorCode(err, 'ORG_ERR');
  const raw = String(err?.message || '').toLowerCase();

  if (
    code === '42883' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    raw.includes('get_my_planned_events') ||
    raw.includes('event_invites')
  ) {
    return {
      message: 'Organise an event database setup is needed. Please run 017_organise_events.sql in Supabase.',
      code,
    };
  }
  if (raw.includes('members only')) {
    return {
      message: 'Only approved members can view or organise events.',
      code,
    };
  }
  if (raw.includes('attendance window')) {
    return {
      message: 'Attendance can only be updated from 30 minutes before the event until the end of that day.',
      code,
    };
  }
  if (raw.includes('cannot edit') || raw.includes('already started')) {
    return {
      message: 'Events can only be edited before they start.',
      code,
    };
  }
  if (raw.includes('already cancelled') || raw.includes('is cancelled')) {
    return {
      message: 'This event has been cancelled.',
      code,
    };
  }
  if (raw.includes('only the event creator')) {
    return {
      message: 'Only the event creator can do that.',
      code,
    };
  }
  if (raw.includes('not invited') || raw.includes('not found')) {
    return {
      message: 'Event not found or you were not invited to this event.',
      code,
    };
  }
  if (code === 'NETWORK') {
    return {
      message: 'Could not reach the server. Check your internet connection and try again.',
      code,
    };
  }
  return {
    message: err?.message || fallback,
    code,
  };
}

// Clear in-memory test fallback explicitly when running tests
export function __resetPopupMemoryFallbackForTest() {
  memorySeenFallback.clear();
}

