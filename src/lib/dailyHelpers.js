import { DAILY_TEMPLATES, getDailyTemplate } from './dailyTemplates';
import { formatEventError, todayIsoDateIndia } from './eventHelpers';

export const MAX_DAILY_PARTICIPANTS = 15;
export const MAX_DAILY_NOTE_LENGTH = 200;

/**
 * Converts a Date or ISO timestamp string into an IST calendar date string (YYYY-MM-DD).
 */
export function toIstDateString(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date provided for IST conversion.');
  }

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Returns today's IST date string (YYYY-MM-DD).
 */
export function todayIstDateString() {
  return todayIsoDateIndia();
}

/**
 * Adds or subtracts whole calendar days on an ISO date string (YYYY-MM-DD).
 */
export function shiftIsoDate(dayIso, deltaDays) {
  const match = String(dayIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error('Date must be in YYYY-MM-DD format.');
  }
  const utc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + Number(deltaDays || 0))
  );
  return utc.toISOString().slice(0, 10);
}

/**
 * Extracts HH:mm (24h) in Asia/Kolkata from a Date or ISO string.
 */
export function getIstTimeInput(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '12:00';

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value || '12';
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hour === '24' ? '00' : hour}:${minute}`;
}

/**
 * Combines a YYYY-MM-DD IST day and HH:mm IST time into an ISO timestamptz (+05:30).
 */
export function buildIstTimestampIso(dayIso, timeHHMM) {
  const dMatch = String(dayIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dMatch) {
    throw new Error('Pick a valid date.');
  }
  const tMatch = String(timeHHMM || '').trim().match(/^(\d{2}):(\d{2})$/);
  if (!tMatch) {
    throw new Error('Pick a valid time.');
  }
  const hh = Number(tMatch[1]);
  const mm = Number(tMatch[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new Error('Pick a valid time.');
  }
  return `${dMatch[1]}-${dMatch[2]}-${dMatch[3]}T${tMatch[1]}:${tMatch[2]}:00+05:30`;
}

/**
 * Formats an ISO timestamp into short IST clock time (e.g., "9:30 PM").
 */
export function formatIstTimeLabel(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return '';
  }
}

/**
 * Formats YYYY-MM-DD as "Today · 12 Nov", "Yesterday · 11 Nov", or "10 Nov 2026".
 */
export function formatDailyDayLabel(dayIso, todayIso = todayIstDateString()) {
  const match = String(dayIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return String(dayIso || '');

  const utcDate = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  const shortMonthDay = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(utcDate);

  if (dayIso === todayIso) {
    return `Today · ${shortMonthDay}`;
  }
  if (dayIso === shiftIsoDate(todayIso, -1)) {
    return `Yesterday · ${shortMonthDay}`;
  }
  if (dayIso === shiftIsoDate(todayIso, 1)) {
    return `Tomorrow · ${shortMonthDay}`;
  }

  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

/**
 * Pure integer-paise helper that aggregates the caller's share per category for a day.
 * Accepts timeline entries (with `category`, `my_share_paise`) or `expense_splits`.
 * Zero floating-point arithmetic; returns entries sorted by highest share descending.
 */
export function computeCategoryTotals(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  const templateOrder = new Map(
    DAILY_TEMPLATES.map((tpl, idx) => [tpl.key, idx])
  );
  const byCategory = new Map();

  for (const row of entries) {
    if (!row || row.deleted_at) continue;
    const rawKey = String(row.category || 'other').trim().toLowerCase() || 'other';
    const key = templateOrder.has(rawKey) ? rawKey : 'other';

    let shareBig = 0n;
    const rawShare = row.my_share_paise ?? row.share_paise ?? 0;
    try {
      shareBig = typeof rawShare === 'bigint' ? rawShare : BigInt(rawShare);
    } catch {
      shareBig = 0n;
    }

    if (shareBig < 0n) continue;

    const existing = byCategory.get(key) || {
      category: key,
      label: getDailyTemplate(key).label,
      share_paise: 0n,
      entry_count: 0,
    };

    existing.share_paise += shareBig;
    existing.entry_count += 1;
    byCategory.set(key, existing);
  }

  return [...byCategory.values()]
    .filter((item) => item.share_paise > 0n)
    .sort((a, b) => {
      if (a.share_paise !== b.share_paise) {
        return b.share_paise > a.share_paise ? 1 : -1;
      }
      return (templateOrder.get(a.category) ?? 99) - (templateOrder.get(b.category) ?? 99);
    })
    .map((item) => ({
      ...item,
      share_paise:
        item.share_paise <= BigInt(Number.MAX_SAFE_INTEGER)
          ? Number(item.share_paise)
          : item.share_paise,
    }));
}

/**
 * Orders member chips with the caller first, recently used friends next (preserving recency),
 * and remaining members alphabetically.
 */
export function sortDailyMembersRecentFirst(
  members = [],
  recentUserIds = [],
  currentUserId = ''
) {
  const recencyRank = new Map();
  recentUserIds.forEach((id, idx) => {
    if (id && !recencyRank.has(id)) recencyRank.set(id, idx);
  });

  return [...members].sort((a, b) => {
    if (a.id === currentUserId && b.id !== currentUserId) return -1;
    if (b.id === currentUserId && a.id !== currentUserId) return 1;

    const rA = recencyRank.has(a.id) ? recencyRank.get(a.id) : Number.MAX_SAFE_INTEGER;
    const rB = recencyRank.has(b.id) ? recencyRank.get(b.id) : Number.MAX_SAFE_INTEGER;
    if (rA !== rB) return rA - rB;

    return String(a.display_name || 'KSL Friend').localeCompare(
      String(b.display_name || 'KSL Friend')
    );
  });
}

export function formatDailyError(
  err,
  fallbackMessage = 'Could not load daily expenses right now.'
) {
  const raw = String(err?.message || '').toLowerCase();

  if (raw.includes('daily limit reached') || raw.includes('at most 50 daily')) {
    return {
      message: 'Daily limit reached: you can add up to 50 daily expenses per day.',
      code: 'DAILY_LIMIT',
    };
  }

  if (raw.includes('at most 15 people')) {
    return {
      message: 'You can include up to 15 people in a single daily expense.',
      code: 'MAX_PEOPLE',
    };
  }

  if (raw.includes('more than 1 day in the future')) {
    return {
      message: 'The time cannot be more than 1 day in the future.',
      code: 'FUTURE_TIME',
    };
  }

  if (
    raw.includes('get_daily_timeline') ||
    raw.includes('get_daily_summary') ||
    raw.includes('create_daily_expense') ||
    raw.includes('update_daily_expense')
  ) {
    return {
      message:
        'Daily expense database setup is needed. Please run 013_daily_expense.sql in Supabase.',
      code: 'DAILY_SQL_MISSING',
    };
  }

  return formatEventError(err, fallbackMessage);
}

