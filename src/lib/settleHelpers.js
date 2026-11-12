import { computeWhoOwesWhom, formatPaise } from './money';
import { formatEventError } from './eventHelpers';

export const MAX_BATCH_ITEMS = 100;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function toBigIntStrict(val, label = 'Amount') {
  if (typeof val === 'bigint') return val;
  if (typeof val === 'number' && Number.isSafeInteger(val)) return BigInt(val);
  if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) return BigInt(val.trim());
  throw new Error(`${label} must be a whole integer number of paise.`);
}

function toSafeNumberOrBigInt(valBig) {
  if (
    valBig <= BigInt(Number.MAX_SAFE_INTEGER) &&
    valBig >= BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    return Number(valBig);
  }
  return valBig;
}

/**
 * Pure 7-day rolling window filter for payment history UI (also enforced server-side).
 * Keeps rows created within the last 7 days (<= 7 * 24h) relative to nowMs.
 */
export function filterLastSevenDays(rows, nowMs = Date.now()) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => {
    const rawDate = row?.created_at;
    if (!rawDate) return false;
    const ts = Date.parse(rawDate);
    if (Number.isNaN(ts)) return false;
    const ageMs = nowMs - ts;
    return ageMs >= -60_000 && ageMs <= SEVEN_DAYS_MS;
  });
}

/**
 * Allocates the exact positive running net total across individual daily mini-events
 * where the caller owes the receiver. Every item is > 0 and <= owed_in_entry,
 * and items always add up strictly to netTotalPaise.
 */
export function buildBatchItemsAllocation(owedEntries, netTotalPaise) {
  const netTarget = toBigIntStrict(netTotalPaise, 'Running total');
  if (netTarget <= 0n) {
    throw new Error('Running total must be greater than ₹0.');
  }

  const ordered = [...(owedEntries || [])]
    .filter((entry) => entry?.event_id && toBigIntStrict(entry?.owed_paise ?? 0) > 0n)
    .sort((a, b) => {
      const ta = Date.parse(a?.spent_at || '') || 0;
      const tb = Date.parse(b?.spent_at || '') || 0;
      if (ta !== tb) return ta - tb;
      return String(a.event_id) < String(b.event_id)
        ? -1
        : String(a.event_id) > String(b.event_id)
          ? 1
          : 0;
    });

  let remaining = netTarget;
  const items = [];

  for (const entry of ordered) {
    if (remaining <= 0n) break;
    const maxOwed = toBigIntStrict(entry.owed_paise, 'Entry amount owed');
    const take = remaining < maxOwed ? remaining : maxOwed;
    if (take > 0n) {
      items.push({
        event_id: entry.event_id,
        amount_paise: toSafeNumberOrBigInt(take),
      });
      remaining -= take;
    }
  }

  if (remaining !== 0n || items.length === 0) {
    throw new Error('Could not allocate running total cleanly across daily entries.');
  }
  if (items.length > MAX_BATCH_ITEMS) {
    throw new Error(
      `At most ${MAX_BATCH_ITEMS} daily entries can be settled in one batch.`
    );
  }

  return items;
}

/**
 * Validates batch settlement items strictly in integer paise:
 * - 1..100 items, no duplicate event_id
 * - every item amount_paise > 0
 * - if owedByEvent is provided, every item amount_paise <= owedByEvent[event_id]
 * - sum(items.amount_paise) === expectedTotalPaise
 */
export function validateBatchItemsPayload(
  items,
  expectedTotalPaise,
  owedByEvent = null
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Pick at least one daily entry to settle.');
  }
  if (items.length > MAX_BATCH_ITEMS) {
    throw new Error(`Maximum ${MAX_BATCH_ITEMS} entries per batch settlement.`);
  }

  const expected = toBigIntStrict(expectedTotalPaise, 'Batch total');
  if (expected <= 0n) {
    throw new Error('Batch total must be greater than ₹0.');
  }

  const seenEvents = new Set();
  let sum = 0n;

  for (const item of items) {
    const eventId = String(item?.event_id || '').trim();
    if (!eventId) {
      throw new Error('Every batch item must reference an entry.');
    }
    if (seenEvents.has(eventId)) {
      throw new Error('Duplicate daily entry in batch.');
    }
    seenEvents.add(eventId);

    const amt = toBigIntStrict(item?.amount_paise, 'Batch item amount');
    if (amt <= 0n) {
      throw new Error('Each batch item amount must be positive.');
    }

    if (owedByEvent) {
      const rawCap =
        owedByEvent instanceof Map ? owedByEvent.get(eventId) : owedByEvent[eventId];
      const cap = toBigIntStrict(rawCap ?? 0n, 'Entry owed cap');
      if (amt > cap) {
        throw new Error(
          `Batch amount (${formatPaise(amt)}) exceeds what you owe in that entry (${formatPaise(cap)}).`
        );
      }
    }

    sum += amt;
  }

  if (sum !== expected) {
    throw new Error(
      `Batch items (${formatPaise(sum)}) must add up exactly to ${formatPaise(expected)}.`
    );
  }

  return true;
}

/**
 * Computes pair-level running totals across all daily mini-events by reusing
 * computeWhoOwesWhom on every entry's per-event balances (confirmed payments
 * are already included in each entry's net_paise balances; pending payments are NOT).
 *
 * Returns { youOwe: [...], youWillReceive: [...], totalOwedPaise, totalReceivePaise }.
 */
export function computeDailyPairNetting(dailyEntries, currentUserId) {
  const me = String(currentUserId || '').trim();
  if (!me || !Array.isArray(dailyEntries) || dailyEntries.length === 0) {
    return {
      youOwe: [],
      youWillReceive: [],
      totalOwedPaise: 0,
      totalReceivePaise: 0,
    };
  }

  const pairsByUser = new Map();

  function getOrCreatePair(userId, displayName, avatarUrl) {
    let row = pairsByUser.get(userId);
    if (!row) {
      row = {
        other_user_id: userId,
        display_name: displayName || 'KSL Friend',
        avatar_url: avatarUrl || null,
        gross_you_owe_paise: 0n,
        gross_they_owe_paise: 0n,
        entries: [],
        youOweSourceEntries: [],
      };
      pairsByUser.set(userId, row);
    } else {
      if (displayName && row.display_name === 'KSL Friend') {
        row.display_name = displayName;
      }
      if (avatarUrl && !row.avatar_url) {
        row.avatar_url = avatarUrl;
      }
    }
    return row;
  }

  for (const entry of dailyEntries) {
    const balances = Array.isArray(entry?.balances) ? entry.balances : [];
    if (balances.length < 2) continue;

    let transfers;
    try {
      transfers = computeWhoOwesWhom(balances);
    } catch {
      continue;
    }

    const metaByUser = new Map();
    for (const b of balances) {
      if (b?.user_id) {
        metaByUser.set(b.user_id, {
          display_name: b.display_name || 'KSL Friend',
          avatar_url: b.avatar_url || null,
        });
      }
    }

    for (const tr of transfers) {
      const amt = toBigIntStrict(tr.amount_paise ?? 0, 'Transfer amount');
      if (amt <= 0n) continue;

      if (tr.from_user_id === me && tr.to_user_id !== me) {
        const meta = metaByUser.get(tr.to_user_id);
        const pair = getOrCreatePair(
          tr.to_user_id,
          meta?.display_name || tr.to_name,
          meta?.avatar_url
        );
        pair.gross_you_owe_paise += amt;
        pair.entries.push({
          event_id: entry.event_id,
          expense_id: entry.expense_id,
          title: entry.title || 'Daily expense',
          category: entry.category || 'other',
          spent_at: entry.spent_at || null,
          entry_date: entry.entry_date || null,
          my_share_paise: toSafeNumberOrBigInt(
            toBigIntStrict(entry.my_share_paise ?? 0, 'Share')
          ),
          direction: 'you_owe',
          amount_paise: toSafeNumberOrBigInt(amt),
        });
        pair.youOweSourceEntries.push({
          event_id: entry.event_id,
          spent_at: entry.spent_at || null,
          owed_paise: amt,
        });
      } else if (tr.to_user_id === me && tr.from_user_id !== me) {
        const meta = metaByUser.get(tr.from_user_id);
        const pair = getOrCreatePair(
          tr.from_user_id,
          meta?.display_name || tr.from_name,
          meta?.avatar_url
        );
        pair.gross_they_owe_paise += amt;
        pair.entries.push({
          event_id: entry.event_id,
          expense_id: entry.expense_id,
          title: entry.title || 'Daily expense',
          category: entry.category || 'other',
          spent_at: entry.spent_at || null,
          entry_date: entry.entry_date || null,
          my_share_paise: toSafeNumberOrBigInt(
            toBigIntStrict(entry.my_share_paise ?? 0, 'Share')
          ),
          direction: 'owed_to_you',
          amount_paise: toSafeNumberOrBigInt(amt),
        });
      }
    }
  }

  const youOwe = [];
  const youWillReceive = [];
  let totalOwedBig = 0n;
  let totalReceiveBig = 0n;

  for (const pair of pairsByUser.values()) {
    const netBig = pair.gross_you_owe_paise - pair.gross_they_owe_paise;
    if (netBig === 0n) continue;

    // Sort breakdown newest first
    const sortedEntries = [...pair.entries].sort((a, b) => {
      const ta = Date.parse(a?.spent_at || '') || 0;
      const tb = Date.parse(b?.spent_at || '') || 0;
      if (tb !== ta) return tb - ta;
      return String(a.event_id) < String(b.event_id) ? -1 : 1;
    });

    if (netBig > 0n) {
      totalOwedBig += netBig;
      const batchItems = buildBatchItemsAllocation(pair.youOweSourceEntries, netBig);
      youOwe.push({
        other_user_id: pair.other_user_id,
        display_name: pair.display_name,
        avatar_url: pair.avatar_url,
        net_paise: toSafeNumberOrBigInt(netBig),
        gross_you_owe_paise: toSafeNumberOrBigInt(pair.gross_you_owe_paise),
        gross_they_owe_paise: toSafeNumberOrBigInt(pair.gross_they_owe_paise),
        entry_count: sortedEntries.length,
        entries: sortedEntries,
        batch_items: batchItems,
        exceeds_max_batch: sortedEntries.filter((e) => e.direction === 'you_owe').length > MAX_BATCH_ITEMS,
      });
    } else {
      const receiveBig = -netBig;
      totalReceiveBig += receiveBig;
      youWillReceive.push({
        other_user_id: pair.other_user_id,
        display_name: pair.display_name,
        avatar_url: pair.avatar_url,
        net_paise: toSafeNumberOrBigInt(receiveBig),
        gross_you_owe_paise: toSafeNumberOrBigInt(pair.gross_you_owe_paise),
        gross_they_owe_paise: toSafeNumberOrBigInt(pair.gross_they_owe_paise),
        entry_count: sortedEntries.length,
        entries: sortedEntries,
      });
    }
  }

  const sortPairs = (a, b) => {
    const diff = toBigIntStrict(b.net_paise) - toBigIntStrict(a.net_paise);
    if (diff > 0n) return 1;
    if (diff < 0n) return -1;
    return String(a.display_name).localeCompare(String(b.display_name));
  };

  youOwe.sort(sortPairs);
  youWillReceive.sort(sortPairs);

  return {
    youOwe,
    youWillReceive,
    totalOwedPaise: toSafeNumberOrBigInt(totalOwedBig),
    totalReceivePaise: toSafeNumberOrBigInt(totalReceiveBig),
  };
}

export function formatSettleError(
  err,
  fallbackMessage = 'Could not load settle-up details right now.'
) {
  const raw = String(err?.message || '').toLowerCase();
  if (
    raw.includes('settlement_batches') ||
    raw.includes('mark_batch_paid') ||
    raw.includes('confirm_batch') ||
    raw.includes('reject_batch') ||
    raw.includes('cancel_batch') ||
    raw.includes('get_my_daily_pair_entries') ||
    raw.includes('get_my_payment_history')
  ) {
    return {
      message:
        'Settle-up database setup is needed. Please run 014_settle_hub_batches.sql in Supabase.',
      code: 'MIGRATION_NEEDED',
    };
  }
  if (raw.includes('pending batch') || raw.includes('settlement_batches_pending_pair_idx')) {
    return {
      message:
        'A payment between you and this friend is already pending confirmation.',
      code: 'PENDING_BATCH_EXISTS',
    };
  }
  if (raw.includes('full running total')) {
    return {
      message:
        'Balances changed just now. Refresh and pay the updated running total.',
      code: 'STALE_TOTAL',
    };
  }
  return formatEventError(err, fallbackMessage);
}

