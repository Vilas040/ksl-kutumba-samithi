import { getSafeErrorCode } from './authHelpers';
import { MAX_EXPENSE_PAISE, formatPaise } from './money';

export const SAALA_MIN_PAISE = 100n; // ₹1 minimum contribution
export const SAALA_MAX_PAISE = BigInt(MAX_EXPENSE_PAISE);
export const SAALA_REASON_MAX_LENGTH = 200;
export const SAALA_DUE_SOON_DAYS = 3;

export const SAALA_STATUSES = [
  'open',
  'funded',
  'repaying',
  'closed',
  'cancelled',
];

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

function toBigIntZero(value) {
  if (value === null || value === undefined || value === '') return 0n;
  return toBigIntStrict(value);
}

/**
 * Pure integer math for confirmed raised, pending, remaining needed, and 0..100 progress bar %.
 */
export function computeSaalaTotals(askedPaise, contributions = []) {
  const asked = toBigIntStrict(askedPaise, 'Asked amount');
  if (asked < SAALA_MIN_PAISE) {
    throw new Error('Asked amount must be at least ₹1.');
  }

  let confirmedPaise = 0n;
  let pendingPaise = 0n;

  for (const row of contributions || []) {
    if (!row) continue;
    const amt = toBigIntZero(row.amount_paise);
    if (amt <= 0n) continue;
    if (row.status === 'confirmed') {
      confirmedPaise += amt;
    } else if (row.status === 'pending') {
      pendingPaise += amt;
    }
  }

  const remainingPaise = asked > confirmedPaise ? asked - confirmedPaise : 0n;
  const rawPct = (confirmedPaise * 100n) / asked;
  const clampedPct = rawPct > 100n ? 100n : rawPct < 0n ? 0n : rawPct;

  return {
    askedPaise: asked,
    confirmedPaise,
    pendingPaise,
    remainingPaise,
    progressPercent: Number(clampedPct),
  };
}

/**
 * Validates an integer paise contribution against ₹1 minimum and remaining asked amount.
 */
export function validateContributionAmount(amountPaise, remainingPaise) {
  const amount = toBigIntStrict(amountPaise, 'Contribution amount');
  const remaining = toBigIntStrict(remainingPaise, 'Remaining amount');

  if (remaining <= 0n) {
    throw new Error('This loan request is already fully funded.');
  }
  if (amount < SAALA_MIN_PAISE) {
    throw new Error('Minimum amount to lend is ₹1.');
  }
  if (amount > SAALA_MAX_PAISE) {
    throw new Error(`Amount cannot exceed ${formatPaise(SAALA_MAX_PAISE)}.`);
  }
  if (amount > remaining) {
    throw new Error(
      `Amount cannot exceed the remaining ${formatPaise(remaining)} needed.`
    );
  }
  return amount;
}

/**
 * Aggregates per-lender contributed, repaid, and outstanding integer paise balances.
 */
export function computeLenderBreakdown(contributions = [], repayments = []) {
  const byLender = new Map();

  const ensureLender = (lenderId, profileMeta = {}) => {
    if (!byLender.has(lenderId)) {
      byLender.set(lenderId, {
        lenderId,
        lenderName: profileMeta.lender_name || profileMeta.display_name || 'KSL Friend',
        lenderAvatarUrl: profileMeta.lender_avatar_url || profileMeta.avatar_url || null,
        confirmedContributedPaise: 0n,
        pendingContributedPaise: 0n,
        confirmedRepaidPaise: 0n,
        pendingRepaidPaise: 0n,
        outstandingPaise: 0n,
        availableToRepayPaise: 0n,
      });
    } else {
      const entry = byLender.get(lenderId);
      if (entry.lenderName === 'KSL Friend' && (profileMeta.lender_name || profileMeta.display_name)) {
        entry.lenderName = profileMeta.lender_name || profileMeta.display_name;
      }
      if (!entry.lenderAvatarUrl && (profileMeta.lender_avatar_url || profileMeta.avatar_url)) {
        entry.lenderAvatarUrl = profileMeta.lender_avatar_url || profileMeta.avatar_url;
      }
    }
    return byLender.get(lenderId);
  };

  for (const c of contributions || []) {
    if (!c?.lender_id) continue;
    const amt = toBigIntZero(c.amount_paise);
    if (amt <= 0n) continue;
    const entry = ensureLender(c.lender_id, c);
    if (c.status === 'confirmed') {
      entry.confirmedContributedPaise += amt;
    } else if (c.status === 'pending') {
      entry.pendingContributedPaise += amt;
    }
  }

  for (const r of repayments || []) {
    if (!r?.lender_id) continue;
    const amt = toBigIntZero(r.amount_paise);
    if (amt <= 0n) continue;
    const entry = ensureLender(r.lender_id, r);
    if (r.status === 'confirmed') {
      entry.confirmedRepaidPaise += amt;
    } else if (r.status === 'pending') {
      entry.pendingRepaidPaise += amt;
    }
  }

  let totalConfirmedContributedPaise = 0n;
  let totalConfirmedRepaidPaise = 0n;
  let totalOutstandingPaise = 0n;

  const lenders = [];
  for (const entry of byLender.values()) {
    entry.outstandingPaise =
      entry.confirmedContributedPaise > entry.confirmedRepaidPaise
        ? entry.confirmedContributedPaise - entry.confirmedRepaidPaise
        : 0n;

    entry.availableToRepayPaise =
      entry.outstandingPaise > entry.pendingRepaidPaise
        ? entry.outstandingPaise - entry.pendingRepaidPaise
        : 0n;

    totalConfirmedContributedPaise += entry.confirmedContributedPaise;
    totalConfirmedRepaidPaise += entry.confirmedRepaidPaise;
    totalOutstandingPaise += entry.outstandingPaise;

    lenders.push(entry);
  }

  // Sort: unpaid lenders first (highest outstanding desc), then settled lenders alphabetically
  lenders.sort((a, b) => {
    const aUnpaid = a.outstandingPaise > 0n ? 1 : 0;
    const bUnpaid = b.outstandingPaise > 0n ? 1 : 0;
    if (aUnpaid !== bUnpaid) return bUnpaid - aUnpaid;
    if (a.outstandingPaise !== b.outstandingPaise) {
      return a.outstandingPaise > b.outstandingPaise ? -1 : 1;
    }
    return a.lenderName.localeCompare(b.lenderName);
  });

  return {
    lenders,
    totalConfirmedContributedPaise,
    totalConfirmedRepaidPaise,
    totalOutstandingPaise,
  };
}

/**
 * Pure state machine enforcing valid Saala lifecycle transitions.
 * Throws descriptive errors for disallowed actions (e.g. closed/cancelled or cancel with confirmed funds).
 */
export function getNextSaalaStatus(currentStatus, action, context = {}) {
  if (!SAALA_STATUSES.includes(currentStatus)) {
    throw new Error(`Unknown Saala status: ${currentStatus}`);
  }

  if (currentStatus === 'closed' || currentStatus === 'cancelled') {
    throw new Error(`No changes allowed: this Saala request is already ${currentStatus}.`);
  }

  const askedPaise = toBigIntZero(context.askedPaise);
  const confirmedPaise = toBigIntZero(context.confirmedPaise);
  const repaidPaise = toBigIntZero(context.repaidPaise);
  const deltaPaise = toBigIntZero(context.deltaPaise);

  switch (action) {
    case 'mark_contribution_paid': {
      if (currentStatus !== 'open') {
        throw new Error('This Saala request is no longer accepting contributions.');
      }
      return 'open';
    }

    case 'confirm_contribution': {
      if (currentStatus !== 'open') {
        throw new Error('Contributions can only be confirmed while the request is open.');
      }
      if (deltaPaise <= 0n) {
        throw new Error('Contribution amount must be positive.');
      }
      const nextConfirmed = confirmedPaise + deltaPaise;
      if (nextConfirmed > askedPaise) {
        throw new Error('Confirmed contributions cannot exceed the asked amount.');
      }
      return nextConfirmed === askedPaise ? 'funded' : 'open';
    }

    case 'close_early': {
      if (currentStatus !== 'open') {
        throw new Error('Only open Saala requests can be closed early.');
      }
      return confirmedPaise > 0n ? 'repaying' : 'closed';
    }

    case 'cancel': {
      if (currentStatus !== 'open') {
        throw new Error('Only open Saala requests can be cancelled.');
      }
      if (confirmedPaise > 0n) {
        throw new Error(
          'Cannot cancel once contributions have been confirmed. Use "Close request" instead.'
        );
      }
      return 'cancelled';
    }

    case 'mark_repayment_paid': {
      if (currentStatus !== 'funded' && currentStatus !== 'repaying') {
        throw new Error(
          'Repayments can only be recorded after the request is funded or closed early.'
        );
      }
      return currentStatus;
    }

    case 'confirm_repayment': {
      if (currentStatus !== 'funded' && currentStatus !== 'repaying') {
        throw new Error(
          'Repayments can only be confirmed when the request is funded or repaying.'
        );
      }
      if (deltaPaise <= 0n) {
        throw new Error('Repayment amount must be positive.');
      }
      const nextRepaid = repaidPaise + deltaPaise;
      if (nextRepaid > confirmedPaise) {
        throw new Error('Repaid total cannot exceed the confirmed raised amount.');
      }
      return nextRepaid === confirmedPaise ? 'closed' : 'repaying';
    }

    default:
      throw new Error(`Unsupported Saala action: ${action}`);
  }
}

/**
 * Pure visibility predicate matching database RLS:
 * Active member or admin ONLY, with ZERO admin override on 'specific' requests.
 */
export function canUserViewSaalaRequest(
  request,
  currentUserId,
  userRole,
  recipientUserIds = []
) {
  if (!request || !currentUserId) return false;
  if (userRole !== 'member' && userRole !== 'admin') return false;

  if (request.visibility === 'all') {
    return true;
  }

  if (request.visibility === 'specific') {
    if (request.borrower_id === currentUserId) return true;
    return Array.isArray(recipientUserIds) && recipientUserIds.includes(currentUserId);
  }

  return false;
}

/**
 * Describes canonical chat delivery targets for a single Saala request:
 * - 'all': all group/circle chats + every active member's 1:1 direct chat (one shared request ID)
 * - 'specific': ONLY selected friends' 1:1 direct chats (zero group chats)
 */
export function resolveSaalaChatRouting(visibility, recipientIds = []) {
  if (visibility === 'all') {
    return {
      visibility: 'all',
      sendToGroupChats: true,
      sendToAllDirectChats: true,
      directRecipientIds: [],
      summary: 'Sent to all KSL group and 1:1 chats, and shown in Saala for everyone.',
    };
  }

  if (visibility === 'specific') {
    const uniqueRecipients = Array.from(
      new Set((Array.isArray(recipientIds) ? recipientIds : []).filter(Boolean))
    );
    return {
      visibility: 'specific',
      sendToGroupChats: false,
      sendToAllDirectChats: false,
      directRecipientIds: uniqueRecipients,
      summary:
        uniqueRecipients.length === 1
          ? 'Sent privately to that friend only (1:1 chat and Saala only).'
          : `Sent privately to ${uniqueRecipients.length} selected friends (1:1 chat and Saala only).`,
    };
  }

  throw new Error('Invalid Saala visibility mode.');
}

/**
 * Returns on-screen due badge metadata ('overdue' or 'due_soon') or null.
 * Hidden once a loan is closed or cancelled.
 */
export function getSaalaDueBadge(dueDateStr, status, todayIstStr) {
  if (!dueDateStr || status === 'closed' || status === 'cancelled') {
    return null;
  }

  const dueMatch = String(dueDateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const todayMatch = String(todayIstStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dueMatch || !todayMatch) return null;

  const dueMs = Date.UTC(Number(dueMatch[1]), Number(dueMatch[2]) - 1, Number(dueMatch[3]));
  const todayMs = Date.UTC(
    Number(todayMatch[1]),
    Number(todayMatch[2]) - 1,
    Number(todayMatch[3])
  );
  const diffDays = Math.round((dueMs - todayMs) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      variant: 'overdue',
      label: overdueDays === 1 ? 'Overdue by 1 day' : `Overdue by ${overdueDays} days`,
    };
  }

  if (diffDays <= SAALA_DUE_SOON_DAYS) {
    return {
      variant: 'due_soon',
      label: diffDays === 0 ? 'Due today' : diffDays === 1 ? 'Due tomorrow' : `Due in ${diffDays} days`,
    };
  }

  return null;
}

export function formatSaalaError(err, fallback = 'Something went wrong.') {
  const rawMessage = String(err?.message || '');
  const code = getSafeErrorCode(err);

  if (/row-level security|not allowed|members only/i.test(rawMessage) || code === '42501') {
    return {
      message: 'Only active KSL members with access can do that.',
      code: code || '42501',
    };
  }
  if (/borrower cannot contribute|cannot lend to your own/i.test(rawMessage)) {
    return {
      message: 'You cannot lend to your own Saala request.',
      code: code || 'SELF_LEND',
    };
  }
  if (/already funded|no longer accepting|already closed|already cancelled/i.test(rawMessage)) {
    return {
      message: rawMessage,
      code: code || 'STATE',
    };
  }
  if (/double|already resolved|already confirmed|already rejected/i.test(rawMessage)) {
    return {
      message: 'This payment was already handled.',
      code: code || 'ALREADY_RESOLVED',
    };
  }
  if (/exceed|remaining|asked amount|outstanding/i.test(rawMessage)) {
    return {
      message: rawMessage,
      code: code || 'AMOUNT_CAP',
    };
  }
  if (/failed to fetch|network/i.test(rawMessage)) {
    return {
      message: 'No internet connection right now. Try again once connected.',
      code: code || 'NET',
    };
  }

  return {
    message:
      rawMessage &&
      rawMessage.length <= 160 &&
      !/\b(select|insert|update|delete|table|column)\b/i.test(rawMessage)
        ? rawMessage
        : fallback,
    code,
  };
}

