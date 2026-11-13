const INDIAN_INT_FORMATTER = new Intl.NumberFormat('en-IN');

export const MAX_EXPENSE_PAISE = 100_000_000; // ₹10,00,000.00 (10 crore paise)

function toBigIntStrict(value, label = 'Amount') {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`${label} must be a whole integer number of paise.`);
    }
    return BigInt(value);
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    return BigInt(value.trim());
  }
  throw new Error(`${label} must be a whole integer number of paise.`);
}

function validateCommaGroups(wholePart) {
  if (!wholePart.includes(',')) {
    return /^\d+$/.test(wholePart);
  }
  // Accept standard Indian (e.g. 1,00,000) or Western (e.g. 1,000,000) comma grouping
  return /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/.test(wholePart);
}

/**
 * Parses a human rupee string (e.g. "250", "250.5", "1,250.75") into integer paise
 * purely by string parsing — zero floating-point math.
 */
export function parseRupeesToPaise(
  rawInput,
  { allowZero = false, maxPaise = MAX_EXPENSE_PAISE } = {}
) {
  if (typeof rawInput !== 'string') {
    throw new Error('Enter an amount like 250 or 250.50.');
  }

  let cleaned = rawInput.trim();
  if (!cleaned) {
    throw new Error('Enter an amount.');
  }

  // Normalize whitespace (including non-breaking spaces \u00A0 and \u202F)
  cleaned = cleaned.replace(/[\u00A0\u202F\s]+/g, ' ').trim();

  // Strip leading currency labels (case-insensitive): ₹, Rs., Rs, INR
  cleaned = cleaned.replace(/^(?:₹|rs\.?|inr)\s*/i, '').trim();

  // Strip trailing /- or /- (common Indian currency notation: 500/-)
  cleaned = cleaned.replace(/\s*\/(?:-)?$/, '').trim();

  if (!cleaned) {
    throw new Error('Enter an amount.');
  }

  if (cleaned.includes('e') || cleaned.includes('E') || cleaned.startsWith('+') || cleaned.startsWith('-')) {
    throw new Error('Enter a valid positive rupee amount (max 2 decimal places).');
  }

  const parts = cleaned.split('.');
  if (parts.length > 2) {
    throw new Error('Enter a valid rupee amount with at most one decimal point.');
  }

  const wholeRaw = parts[0];
  const fracRaw = parts.length === 2 ? parts[1] : '';

  if (!wholeRaw || !validateCommaGroups(wholeRaw)) {
    throw new Error('Enter digits only (e.g. 250, 250.5, or 1,250.75).');
  }

  if (parts.length === 2 && !/^\d{1,2}$/.test(fracRaw)) {
    throw new Error('Use at most 2 decimal places (e.g. 250.50).');
  }

  const wholeDigits = wholeRaw.replace(/,/g, '');
  const fracDigits = fracRaw.padEnd(2, '0');
  const paiseBig = BigInt(wholeDigits) * 100n + BigInt(fracDigits);

  if (!allowZero && paiseBig <= 0n) {
    throw new Error('Amount must be more than ₹0.');
  }

  if (maxPaise !== null && maxPaise !== undefined) {
    const maxBig = toBigIntStrict(maxPaise, 'Max amount');
    if (paiseBig > maxBig) {
      throw new Error(`Amount cannot exceed ${formatPaise(maxBig)}.`);
    }
  }

  if (paiseBig <= BigInt(Number.MAX_SAFE_INTEGER)) {
    return Number(paiseBig);
  }
  return paiseBig;
}

/**
 * Non-throwing wrapper for form inputs.
 */
export function validateRupeesInput(rawInput, options = {}) {
  try {
    const paise = parseRupeesToPaise(rawInput, options);
    return { paise, error: '' };
  } catch (err) {
    return { paise: null, error: err?.message || 'Enter a valid amount.' };
  }
}

/**
 * Formats integer paise using en-IN digit grouping and "₹", with zero float math.
 */
export function formatPaise(
  paise,
  { showZeroDecimals = false, alwaysSign = false } = {}
) {
  const val = toBigIntStrict(paise, 'Paise');
  const isNegative = val < 0n;
  const abs = isNegative ? -val : val;

  const rupees = abs / 100n;
  const remPaise = abs % 100n;
  const formattedRupees = INDIAN_INT_FORMATTER.format(rupees);

  let prefix = '';
  if (isNegative) {
    prefix = '-';
  } else if (alwaysSign && val > 0n) {
    prefix = '+';
  }

  if (remPaise === 0n && !showZeroDecimals) {
    return `${prefix}₹${formattedRupees}`;
  }

  return `${prefix}₹${formattedRupees}.${remPaise.toString().padStart(2, '0')}`;
}

/**
 * Formats integer paise into a clean plain rupee string for prefilling inputs (no commas/₹).
 */
export function paiseToInputString(paise) {
  const val = toBigIntStrict(paise, 'Paise');
  if (val < 0n) {
    throw new Error('Negative paise cannot be converted to an expense input.');
  }
  const rupees = val / 100n;
  const remPaise = val % 100n;
  if (remPaise === 0n) {
    return rupees.toString();
  }
  return `${rupees.toString()}.${remPaise.toString().padStart(2, '0')}`;
}

/**
 * Deterministic equal split of integer paise among unique users sorted ascending by user_id
 * (ASCII bytewise order, matching PostgreSQL ORDER BY user_id ASC).
 * Returns [{ user_id, share_paise }] whose shares always sum strictly to totalPaise.
 */
export function splitEquallyPaise(totalPaise, userIds) {
  const useBigIntReturn = typeof totalPaise === 'bigint';
  const total = toBigIntStrict(totalPaise, 'Total');
  if (total < 0n) {
    throw new Error('Total paise cannot be negative.');
  }

  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new Error('Pick at least one person to split with.');
  }

  const uniqueSet = new Set();
  for (const id of userIds) {
    const str = String(id || '').trim();
    if (!str) {
      throw new Error('Every split participant must have a valid user ID.');
    }
    uniqueSet.add(str);
  }

  // Strictly match Postgres uuid::text / text ASC ordering (code point order, NOT localeCompare)
  const sortedIds = [...uniqueSet].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const count = BigInt(sortedIds.length);
  const base = total / count;
  const remainder = total % count;

  return sortedIds.map((userId, index) => {
    const extra = BigInt(index) < remainder ? 1n : 0n;
    const shareBig = base + extra;
    const share =
      !useBigIntReturn && shareBig <= BigInt(Number.MAX_SAFE_INTEGER)
        ? Number(shareBig)
        : shareBig;
    return {
      user_id: userId,
      share_paise: share,
    };
  });
}

export function sumPaise(values) {
  let total = 0n;
  for (const val of values || []) {
    total += toBigIntStrict(val, 'Paise value');
  }
  if (total <= BigInt(Number.MAX_SAFE_INTEGER) && total >= BigInt(Number.MIN_SAFE_INTEGER)) {
    return Number(total);
  }
  return total;
}

/**
 * Reusable pure BigInt calculation converting per-person net balances into
 * deterministic directional transfers ("who owes whom").
 * Accepts rows with { user_id, display_name?, net_paise } (numbers or BigInts).
 * Keeps every monetary value as BigInt and throws if net balances do not sum to 0n.
 */
export function computeWhoOwesWhom(balanceRows) {
  if (!Array.isArray(balanceRows)) {
    throw new Error('Balance rows must be an array.');
  }

  let netSum = 0n;
  const creditors = [];
  const debtors = [];

  for (const row of balanceRows) {
    const userId = String(row?.user_id || '').trim();
    if (!userId) {
      throw new Error('Every balance row must have a user_id.');
    }

    const net =
      typeof row?.net_paise === 'bigint'
        ? row.net_paise
        : toBigIntStrict(BigInt(row?.net_paise ?? 0), 'Net balance');

    netSum += net;

    const entry = {
      user_id: userId,
      display_name: row?.display_name || 'KSL Friend',
      remaining: net > 0n ? net : -net,
    };

    if (net > 0n) {
      creditors.push(entry);
    } else if (net < 0n) {
      debtors.push(entry);
    }
  }

  if (netSum !== 0n) {
    throw new Error('Net balances do not add up to zero.');
  }

  // Deterministic ordering: largest balance first, tie-break by ASCII user_id asc
  const sortDesc = (a, b) => {
    if (a.remaining > b.remaining) return -1;
    if (a.remaining < b.remaining) return 1;
    return a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0;
  };

  creditors.sort(sortDesc);
  debtors.sort(sortDesc);

  const transfers = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const amount =
      creditor.remaining < debtor.remaining
        ? creditor.remaining
        : debtor.remaining;

    if (amount > 0n) {
      transfers.push({
        from_user_id: debtor.user_id,
        from_name: debtor.display_name,
        to_user_id: creditor.user_id,
        to_name: creditor.display_name,
        amount_paise: amount,
      });
    }

    creditor.remaining -= amount;
    debtor.remaining -= amount;

    if (creditor.remaining === 0n) ci += 1;
    if (debtor.remaining === 0n) di += 1;
  }

  return transfers;
}

/**
 * Converts positive or zero integer paise to an ungrouped rupee string with
 * exactly 2 decimal places (e.g. 1 -> "0.01", 100 -> "1.00") using BigInt math.
 */
export function paiseToFixedRupeesString(paise) {
  const val = toBigIntStrict(paise, 'Paise');
  if (val < 0n) {
    throw new Error('Amount cannot be negative.');
  }
  const rupees = val / 100n;
  const remPaise = val % 100n;
  return `${rupees.toString()}.${remPaise.toString().padStart(2, '0')}`;
}

/**
 * Parses a percentage text input ("33.33", "50", "0.5") into integer basis points
 * (0 to 10000 where 100.00% = 10000 bps) with zero floating-point math.
 */
export function parsePercentToBps(rawInput) {
  if (typeof rawInput !== 'string') {
    throw new Error('Enter a percentage between 0 and 100.');
  }
  let cleaned = rawInput.trim();
  if (cleaned.endsWith('%')) {
    cleaned = cleaned.slice(0, -1).trim();
  }
  if (!cleaned) {
    throw new Error('Enter a percentage.');
  }
  if (cleaned.startsWith('-') || cleaned.startsWith('+') || cleaned.includes('e') || cleaned.includes('E')) {
    throw new Error('Percentage must be between 0% and 100% (max 2 decimals).');
  }
  const match = cleaned.match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);
  if (!match) {
    throw new Error('Use numbers with at most 2 decimal places (e.g. 33.33).');
  }

  const whole = BigInt(match[1]);
  const frac = (match[2] || '').padEnd(2, '0');
  const bps = whole * 100n + BigInt(frac);

  if (bps < 0n || bps > 10000n) {
    throw new Error('Percentage must be between 0% and 100%.');
  }
  return Number(bps);
}

/**
 * Formats integer basis points (0..10000) cleanly to a percentage input string.
 */
export function bpsToPercentString(bpsValue) {
  const bps = toBigIntStrict(bpsValue, 'Basis points');
  if (bps < 0n || bps > 10000n) {
    throw new Error('Basis points must be between 0 and 10000.');
  }
  const whole = bps / 100n;
  const frac = bps % 100n;
  if (frac === 0n) return whole.toString();
  const fracStr = frac.toString().padStart(2, '0').replace(/0$/, '');
  return `${whole.toString()}.${fracStr}`;
}

/**
 * Validates and normalizes exact custom-amount splits.
 * entries: [{ user_id, share_paise }]
 * Shares must be >= 0 integers and sum strictly to totalPaise.
 */
export function splitCustomPaise(totalPaise, entries) {
  const useBigIntReturn = typeof totalPaise === 'bigint';
  const total = toBigIntStrict(totalPaise, 'Total');
  if (total <= 0n) {
    throw new Error('Total paise must be positive.');
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('Pick at least one participant.');
  }

  const seen = new Set();
  const normalized = [];
  let sum = 0n;

  for (const item of entries) {
    const userId = String(item?.user_id || '').trim();
    if (!userId) {
      throw new Error('Every split entry must have a valid user_id.');
    }
    if (seen.has(userId)) {
      throw new Error('Duplicate participant in custom split.');
    }
    seen.add(userId);

    const shareBig = toBigIntStrict(item?.share_paise, 'Custom share');
    if (shareBig < 0n) {
      throw new Error('Custom share cannot be negative.');
    }
    sum += shareBig;
    normalized.push({
      user_id: userId,
      share_paise:
        !useBigIntReturn && shareBig <= BigInt(Number.MAX_SAFE_INTEGER)
          ? Number(shareBig)
          : shareBig,
    });
  }

  if (sum !== total) {
    throw new Error('Custom shares must add up exactly to the expense total.');
  }

  normalized.sort((a, b) => (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));
  return normalized;
}

/**
 * Largest-remainder (Hamilton) percentage split in pure BigInt.
 * entries: [{ user_id, bps }] where sum(bps) === 10000 (100.00%).
 * Leftover paise go to largest remainder first; ties broken ascending by user_id.
 */
export function splitPercentagePaise(totalPaise, entries) {
  const useBigIntReturn = typeof totalPaise === 'bigint';
  const total = toBigIntStrict(totalPaise, 'Total');
  if (total <= 0n) {
    throw new Error('Total paise must be positive.');
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('Pick at least one participant.');
  }

  const seen = new Set();
  let bpsSum = 0n;
  const baseRows = [];

  for (const item of entries) {
    const userId = String(item?.user_id || '').trim();
    if (!userId) {
      throw new Error('Every percentage entry must have a valid user_id.');
    }
    if (seen.has(userId)) {
      throw new Error('Duplicate participant in percentage split.');
    }
    seen.add(userId);

    const bps = toBigIntStrict(item?.bps, 'Basis points');
    if (bps < 0n || bps > 10000n) {
      throw new Error('Each percentage must be between 0% and 100%.');
    }
    bpsSum += bps;

    const numerator = total * bps;
    const floorShare = numerator / 10000n;
    const remainder = numerator % 10000n;

    baseRows.push({
      user_id: userId,
      bps: Number(bps),
      share: floorShare,
      remainder,
    });
  }

  if (bpsSum !== 10000n) {
    throw new Error('Percentages must add up to exactly 100%.');
  }

  const allocated = baseRows.reduce((acc, r) => acc + r.share, 0n);
  const leftover = total - allocated;

  const ranked = [...baseRows].sort((a, b) => {
    if (a.remainder > b.remainder) return -1;
    if (a.remainder < b.remainder) return 1;
    return a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0;
  });

  const leftoverCount = Number(leftover);
  for (let i = 0; i < leftoverCount; i += 1) {
    ranked[i].share += 1n;
  }

  const result = baseRows
    .map((r) => ({
      user_id: r.user_id,
      bps: r.bps,
      share_paise:
        !useBigIntReturn && r.share <= BigInt(Number.MAX_SAFE_INTEGER)
          ? Number(r.share)
          : r.share,
    }))
    .sort((a, b) => (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));

  return result;
}

/**
 * Splits itemized bills: each item is split equally among its assigned_user_ids
 * using splitEquallyPaise (deterministic floor + sorted user_id remainder).
 * Items must sum strictly to totalPaise.
 */
export function splitByItemsPaise(totalPaise, items) {
  const useBigIntReturn = typeof totalPaise === 'bigint';
  const total = toBigIntStrict(totalPaise, 'Total');
  if (total <= 0n) {
    throw new Error('Total paise must be positive.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Add at least one item.');
  }

  let itemsSum = 0n;
  const userTotals = new Map();

  for (const item of items) {
    const itemName = String(item?.name || '').trim();
    if (!itemName) {
      throw new Error('Every item needs a name.');
    }
    const itemAmount = toBigIntStrict(item?.amount_paise, 'Item amount');
    if (itemAmount <= 0n) {
      throw new Error(`Item "${itemName}" must have an amount above ₹0.`);
    }
    itemsSum += itemAmount;

    const itemShares = splitEquallyPaise(itemAmount, item?.assigned_user_ids);
    for (const share of itemShares) {
      const prev = userTotals.get(share.user_id) || 0n;
      userTotals.set(share.user_id, prev + toBigIntStrict(share.share_paise, 'Item share'));
    }
  }

  if (itemsSum !== total) {
    throw new Error('Item amounts must add up exactly to the expense total.');
  }

  return [...userTotals.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([userId, shareBig]) => ({
      user_id: userId,
      share_paise:
        !useBigIntReturn && shareBig <= BigInt(Number.MAX_SAFE_INTEGER)
          ? Number(shareBig)
          : shareBig,
    }));
}

/**
 * Pure BigInt balance reducer applying ONLY 'confirmed' settlements.
 * Pending, rejected, and cancelled settlements do not change net balances.
 * A confirmed settlement X -> Y of amount A raises X's net by A and lowers Y's net by A.
 */
export function applyConfirmedSettlementsToBalances(balanceRows, settlements = []) {
  const byUser = new Map();
  const order = [];

  for (const row of balanceRows || []) {
    const userId = String(row?.user_id || '').trim();
    if (!userId) throw new Error('Balance row missing user_id.');
    const net = toBigIntStrict(row?.net_paise ?? 0, 'Net balance');
    byUser.set(userId, {
      ...row,
      user_id: userId,
      settled_paid_paise: toBigIntStrict(row?.settled_paid_paise ?? 0, 'Settled paid'),
      settled_received_paise: toBigIntStrict(row?.settled_received_paise ?? 0, 'Settled received'),
      net_paise: net,
    });
    order.push(userId);
  }

  for (const st of settlements || []) {
    if (st?.status !== 'confirmed') continue;
    const fromId = String(st?.from_user || '').trim();
    const toId = String(st?.to_user || '').trim();
    const amount = toBigIntStrict(st?.amount_paise, 'Settlement amount');
    if (amount <= 0n || !fromId || !toId || fromId === toId) {
      throw new Error('Invalid confirmed settlement.');
    }
    const fromRow = byUser.get(fromId);
    const toRow = byUser.get(toId);
    if (!fromRow || !toRow) {
      throw new Error('Settlement users must exist in balances.');
    }
    fromRow.settled_paid_paise += amount;
    fromRow.net_paise += amount;
    toRow.settled_received_paise += amount;
    toRow.net_paise -= amount;
  }

  return order.map((uid) => byUser.get(uid));
}

