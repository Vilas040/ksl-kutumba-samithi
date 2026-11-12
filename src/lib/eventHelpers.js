import { getSafeErrorCode } from './authHelpers';
import { formatPaise } from './money';

export const MAX_EVENT_NAME_LENGTH = 80;
export const MAX_EXPENSE_TITLE_LENGTH = 80;
export const MAX_DISPUTE_REASON_LENGTH = 300;
export const MAX_SETTLEMENT_REF_LENGTH = 40;

export function todayIsoDateIndia() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatEventDate(dateStr) {
  if (!dateStr) return '';
  const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(dateStr);

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month, day));

  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(utcDate);
  } catch {
    return dateStr;
  }
}

export function formatSplitTypeLabel(splitType) {
  switch (splitType) {
    case 'custom':
      return 'Exact amounts';
    case 'percentage':
      return 'By percentage';
    case 'by_item':
      return 'By item';
    case 'equal':
    default:
      return 'Equal split';
  }
}

export function formatActivityTime(isoString) {
  if (!isoString) {
    return { relative: '', absolute: '' };
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return { relative: String(isoString), absolute: String(isoString) };
  }

  let absolute = '';
  try {
    absolute = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST';
  } catch {
    absolute = date.toISOString();
  }

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  let relative = '';
  if (diffSec < 45) {
    relative = 'Just now';
  } else if (diffSec < 3600) {
    relative = `${Math.floor(diffSec / 60)}m ago`;
  } else if (diffSec < 86400) {
    relative = `${Math.floor(diffSec / 3600)}h ago`;
  } else if (diffSec < 86400 * 7) {
    relative = `${Math.floor(diffSec / 86400)}d ago`;
  } else {
    try {
      relative = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
      }).format(date);
    } catch {
      relative = absolute;
    }
  }

  return { relative, absolute };
}

export function formatActivityDescription(row, { currentUserId, nameMap = {} } = {}) {
  const details = row?.details && typeof row.details === 'object' ? row.details : {};
  const nameFor = (uid, fallback) => {
    if (uid && currentUserId && uid === currentUserId) return 'You';
    if (uid && nameMap[uid]) return nameMap[uid];
    return fallback || 'KSL Friend';
  };

  const actor = nameFor(row?.actor_id, 'A member');

  switch (row?.action) {
    case 'event_created':
      return `${actor} created "${details.name || 'this trip'}"`;
    case 'event_renamed':
      return `${actor} renamed the trip from "${details.before_name || ''}" to "${details.after_name || ''}"`;
    case 'event_closed':
      return `${actor} closed this trip`;
    case 'event_reopened':
      return `${actor} reopened this trip`;
    case 'participant_added':
      return `${actor} added ${nameFor(details.user_id, details.target_name)}`;
    case 'participant_removed':
      return `${actor} removed ${nameFor(details.user_id, details.target_name)}`;
    case 'expense_created':
      return `${actor} added "${details.title || 'an expense'}" (${formatPaise(details.amount_paise ?? 0)}, ${formatSplitTypeLabel(details.split_type)})`;
    case 'expense_edited': {
      const before = details.before || {};
      const after = details.after || {};
      const beforeAmt = before.amount_paise ?? 0;
      const afterAmt = after.amount_paise ?? 0;
      const title = after.title || before.title || 'an expense';

      if (beforeAmt !== afterAmt) {
        return `${actor} edited "${title}" from ${formatPaise(beforeAmt)} to ${formatPaise(afterAmt)}`;
      }
      if (before.title && after.title && before.title !== after.title) {
        return `${actor} renamed "${before.title}" to "${after.title}" (${formatPaise(afterAmt)})`;
      }
      return `${actor} edited "${title}" (${formatPaise(afterAmt)}, ${formatSplitTypeLabel(after.split_type)})`;
    }
    case 'expense_deleted':
      return `${actor} deleted "${details.title || 'an expense'}" (${formatPaise(details.amount_paise ?? 0)})`;
    case 'settlement_marked': {
      const methodLabel = String(details.method || 'upi').toUpperCase();
      return `${actor} recorded a ${methodLabel} payment of ${formatPaise(details.amount_paise ?? 0)} to ${nameFor(details.to_user, details.to_name)}`;
    }
    case 'settlement_confirmed':
      return `${actor} confirmed receiving ${formatPaise(details.amount_paise ?? 0)} from ${nameFor(details.from_user, details.from_name)}`;
    case 'settlement_rejected':
      return `${actor} marked ${formatPaise(details.amount_paise ?? 0)} from ${nameFor(details.from_user, details.from_name)} as not received`;
    case 'settlement_cancelled':
      return `${actor} cancelled a pending payment of ${formatPaise(details.amount_paise ?? 0)} to ${nameFor(details.to_user, details.to_name)}`;
    case 'dispute_raised':
      if (details.expense_title) {
        return `${actor} raised a concern on "${details.expense_title}": "${details.reason || ''}"`;
      }
      return `${actor} raised a dispute: "${details.reason || ''}"`;
    case 'dispute_resolved':
      return `${actor} resolved a dispute${details.resolution_note ? `: "${details.resolution_note}"` : ''}`;
    default:
      return `${actor} updated the trip`;
  }
}

export function formatEventError(
  err,
  fallbackMessage = 'Something went wrong. Please try again.'
) {
  const code = getSafeErrorCode(err, 'EVENT_ERR');
  const raw = String(err?.message || '').toLowerCase();

  const isSchemaMissing =
    code === '42703' ||
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    raw.includes('does not exist') ||
    raw.includes('could not find the function');

  if (
    isSchemaMissing &&
    (raw.includes('split_type') ||
      raw.includes('settlements') ||
      raw.includes('expense_disputes') ||
      raw.includes('event_activity') ||
      raw.includes('expense_items') ||
      raw.includes('mark_settlement_paid') ||
      raw.includes('raise_dispute') ||
      raw.includes('resolve_dispute') ||
      raw.includes('confirm_settlement') ||
      raw.includes('reject_settlement') ||
      raw.includes('cancel_settlement'))
  ) {
    return {
      message: 'Milestone 7 database setup is needed. Please run 009_advanced_splits_settle_disputes.sql in Supabase.',
      code,
    };
  }
  if (code === '42883' || code === 'PGRST202') {
    return {
      message: 'Expenses setup is incomplete. Please run the latest SQL migrations.',
      code,
    };
  }
  if (raw.includes('members only')) {
    return {
      message: 'Only approved members can view or manage expenses.',
      code: code === 'EVENT_ERR' ? 'MEMBERS_ONLY' : code,
    };
  }
  if (raw.includes('event not found') || raw.includes('only event participants')) {
    return {
      message: 'Trip not found or you are not a participant in this trip.',
      code: code === 'EVENT_ERR' ? 'NO_ACCESS' : code,
    };
  }
  if (raw.includes('resolve all open disputes before closing')) {
    return {
      message: 'Resolve all open disputes before closing this trip.',
      code: code === 'EVENT_ERR' ? 'OPEN_DISPUTES' : code,
    };
  }
  if (raw.includes('pending settlements must be confirmed')) {
    return {
      message: 'Confirm, reject, or cancel all pending payments before closing this trip.',
      code: code === 'EVENT_ERR' ? 'PENDING_SETTLE' : code,
    };
  }
  if (raw.includes('closed')) {
    return {
      message: 'This trip is closed. Reopen it to add, edit, or settle expenses.',
      code: code === 'EVENT_ERR' ? 'EVENT_CLOSED' : code,
    };
  }
  if (raw.includes('only edit expenses you created') || raw.includes('only delete expenses you created')) {
    return {
      message: 'You can only edit or delete expenses that you created.',
      code: code === 'EVENT_ERR' ? 'NOT_OWNER' : code,
    };
  }
  if (raw.includes('only the receiver can confirm')) {
    return {
      message: 'Only the person receiving the money can confirm receipt.',
      code: code === 'EVENT_ERR' ? 'NOT_RECEIVER' : code,
    };
  }
  if (raw.includes('only the receiver can reject')) {
    return {
      message: 'Only the person receiving the money can mark it as not received.',
      code: code === 'EVENT_ERR' ? 'NOT_RECEIVER' : code,
    };
  }
  if (raw.includes('only the payer can cancel')) {
    return {
      message: 'Only the person who recorded this payment can cancel it.',
      code: code === 'EVENT_ERR' ? 'NOT_PAYER' : code,
    };
  }
  if (raw.includes('only pending settlements')) {
    return {
      message: 'This payment was already confirmed, rejected, or cancelled.',
      code: code === 'EVENT_ERR' ? 'NOT_PENDING' : code,
    };
  }
  if (raw.includes('only the event creator or expense creator can resolve')) {
    return {
      message: 'Only the trip creator or the expense creator can resolve this dispute.',
      code: code === 'EVENT_ERR' ? 'NOT_RESOLVER' : code,
    };
  }
  if (raw.includes('already resolved')) {
    return {
      message: 'This dispute is already resolved.',
      code: code === 'EVENT_ERR' ? 'ALREADY_RESOLVED' : code,
    };
  }
  if (raw.includes('part of an expense or settlement') || raw.includes('part of an expense')) {
    return {
      message: 'This person cannot be removed because they are included in an expense or settlement.',
      code: code === 'EVENT_ERR' ? 'HAS_ACTIVITY' : code,
    };
  }
  if (raw.includes('creator cannot be removed')) {
    return {
      message: 'The trip creator cannot be removed from the trip.',
      code: code === 'EVENT_ERR' ? 'CREATOR_LOCKED' : code,
    };
  }
  if (raw.includes('active members and admins can join')) {
    return {
      message: 'Only active members and admins can be added to a trip.',
      code: code === 'EVENT_ERR' ? 'ELIGIBLE_ONLY' : code,
    };
  }
  if (raw.includes('paid amounts must add up')) {
    return {
      message: 'The paid amounts must add up exactly to the expense total.',
      code: code === 'EVENT_ERR' ? 'PAYER_SUM' : code,
    };
  }
  if (raw.includes('custom split shares must add up')) {
    return {
      message: 'Custom split amounts must add up exactly to the expense total.',
      code: code === 'EVENT_ERR' ? 'CUSTOM_SUM' : code,
    };
  }
  if (raw.includes('percentages must add up')) {
    return {
      message: 'Percentages must add up to exactly 100%.',
      code: code === 'EVENT_ERR' ? 'PCT_SUM' : code,
    };
  }
  if (raw.includes('item amounts must add up')) {
    return {
      message: 'Item amounts must add up exactly to the expense total.',
      code: code === 'EVENT_ERR' ? 'ITEM_SUM' : code,
    };
  }
  if (raw.includes('each item must be assigned')) {
    return {
      message: 'Assign every item to at least one person.',
      code: code === 'EVENT_ERR' ? 'ITEM_ASSIGN' : code,
    };
  }
  if (code === '42501' || raw.includes('permission denied') || raw.includes('row-level security')) {
    return {
      message: 'You do not have permission to perform this action.',
      code: code === 'EVENT_ERR' ? '42501' : code,
    };
  }
  if (code === 'NETWORK') {
    return {
      message: 'Could not reach the server. Check your internet connection and try again.',
      code,
    };
  }

  return {
    message: fallbackMessage,
    code,
  };
}
