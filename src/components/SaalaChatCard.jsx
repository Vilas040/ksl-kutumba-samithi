import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  HandCoins,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import Avatar from './Avatar';
import { Badge, getButtonClasses } from './ui';
import { formatEventDate } from '../lib/eventHelpers';
import { todayIstDateString } from '../lib/dailyHelpers';
import { formatPaise } from '../lib/money';
import { computeSaalaTotals, getSaalaDueBadge } from '../lib/saalaHelpers';

export function SaalaStatusBadge({ status }) {
  switch (status) {
    case 'funded':
      return (
        <Badge variant="teal" icon={CheckCircle2}>
          Funded
        </Badge>
      );
    case 'repaying':
      return (
        <Badge variant="info" icon={RefreshCw}>
          Repaying
        </Badge>
      );
    case 'closed':
      return (
        <Badge variant="teal" icon={CheckCircle2}>
          Closed
        </Badge>
      );
    case 'cancelled':
      return (
        <Badge variant="neutral" icon={XCircle}>
          Cancelled
        </Badge>
      );
    case 'open':
    default:
      return (
        <Badge variant="saffron" icon={Clock}>
          Open
        </Badge>
      );
  }
}

export function SaalaDueBadge({ dueDate, status }) {
  const due = getSaalaDueBadge(dueDate, status, todayIstDateString());
  if (!due) return null;

  return (
    <Badge
      variant={due.variant === 'overdue' ? 'danger' : 'warn'}
      icon={AlertTriangle}
    >
      {due.label}
    </Badge>
  );
}

export function SaalaProgressBar({ askedPaise, confirmedPaise }) {
  let totals;
  try {
    totals = computeSaalaTotals(askedPaise, [
      { amount_paise: confirmedPaise, status: 'confirmed' },
    ]);
  } catch {
    totals = {
      askedPaise: 0n,
      confirmedPaise: 0n,
      remainingPaise: 0n,
      progressPercent: 0,
    };
  }

  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--ksl-text-primary)] ksl-num">
          {formatPaise(totals.confirmedPaise)} raised
        </span>
        <span className="font-semibold text-[var(--ksl-text-secondary)] ksl-num">
          of {formatPaise(totals.askedPaise)} ({totals.progressPercent}%)
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Confirmed Saala raised progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={totals.progressPercent}
        className="w-full h-2.5 rounded-full bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-200 ${
            totals.progressPercent >= 100
              ? 'bg-[var(--ksl-accent)]'
              : 'bg-[var(--ksl-accent)]'
          }`}
          style={{ width: `${totals.progressPercent}%` }}
        />
      </div>
    </div>
  );
}

export default function SaalaChatCard({
  card,
  currentUserId,
  timeLabel = '',
  onLendClick,
}) {
  if (!card) {
    return (
      <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] px-3.5 py-3 text-xs text-[var(--ksl-text-secondary)]">
        Loading Saala request...
      </div>
    );
  }

  let asked = 0n;
  let confirmed = 0n;
  let remaining = 0n;
  try {
    asked = BigInt(card.amount_paise || 0);
    confirmed = BigInt(card.confirmed_paise || 0);
    remaining = asked > confirmed ? asked - confirmed : 0n;
  } catch {
    remaining = 0n;
  }

  const isBorrower = card.borrower_id === currentUserId;
  const canLend = card.status === 'open' && !isBorrower && remaining > 0n;

  return (
    <article
      aria-label={`Saala request by ${card.borrower_name || 'KSL Friend'}`}
      className="w-full max-w-[21rem] sm:max-w-[23rem] rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] shadow-ksl-sm p-3.5 sm:p-4 space-y-3 min-w-0 text-[var(--ksl-text-primary)]"
    >
      {/* Borrower header + status */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            src={card.borrower_avatar_url}
            name={card.borrower_name || 'KSL Friend'}
            sizeClass="w-9 h-9 text-xs"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--ksl-text-primary)] truncate">
              {card.borrower_name || 'KSL Friend'}
            </p>
            <p className="text-[11px] font-semibold text-[var(--ksl-accent-text)] inline-flex items-center gap-1">
              <HandCoins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Asked for Saala</span>
            </p>
          </div>
        </div>

        <SaalaStatusBadge status={card.status} />
      </div>

      {/* Asked amount & reason */}
      <div className="space-y-1.5 min-w-0">
        <p className="text-xl font-semibold text-[var(--ksl-text-primary)] ksl-num leading-tight">
          {formatPaise(asked)}
        </p>
        <p className="text-sm text-[var(--ksl-text-primary)] leading-snug [overflow-wrap:anywhere]">
          {card.reason}
        </p>
      </div>

      {/* Progress bar (aggregate confirmed total only; zero lender leaks) */}
      <SaalaProgressBar
        askedPaise={card.amount_paise}
        confirmedPaise={card.confirmed_paise}
      />

      {/* Due date & badges */}
      {(card.due_date || card.visibility === 'specific') ? (
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {card.due_date ? (
            <Badge variant="neutral" icon={Calendar}>
              Due {formatEventDate(card.due_date)}
            </Badge>
          ) : null}
          <SaalaDueBadge dueDate={card.due_date} status={card.status} />
          {card.visibility === 'specific' ? (
            <Badge variant="neutral" icon={Lock}>
              Selected friends
            </Badge>
          ) : null}
        </div>
      ) : null}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {canLend ? (
          <button
            type="button"
            onClick={() => onLendClick?.(card)}
            className={getButtonClasses({
              variant: 'primary',
              size: 'sm',
              className: 'flex-1 min-w-[7rem]',
            })}
          >
            <HandCoins className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Lend</span>
          </button>
        ) : null}

        <Link
          to={`/saala?request=${card.id}`}
          className={getButtonClasses({
            variant: 'secondary',
            size: 'sm',
            className: canLend ? 'shrink-0' : 'flex-1',
          })}
        >
          <span>View in Saala</span>
        </Link>
      </div>

      {timeLabel ? (
        <p className="text-[10px] font-semibold text-[var(--ksl-text-muted)] text-right ksl-num">
          {timeLabel}
        </p>
      ) : null}
    </article>
  );
}

