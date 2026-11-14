import { useMemo } from 'react';
import { Check, CheckCircle2, RotateCcw, X } from 'lucide-react';
import Avatar from './Avatar';
import { Badge, CONTROL_INPUT_CLASSES, ThinButton, getButtonClasses } from './ui';
import {
  MAX_EXPENSE_PAISE,
  formatPaise,
  paiseToInputString,
  parseRupeesToPaise,
  splitEquallyPaise,
  sumPaise,
  validateRupeesInput,
} from '../lib/money';

function scrollInputIntoView(e) {
  const el = e?.currentTarget || e?.target;
  if (!el) return;
  setTimeout(() => {
    try {
      const scrollParent = el.closest?.('.overflow-y-auto');
      if (scrollParent) {
        const elRect = el.getBoundingClientRect();
        const parentRect = scrollParent.getBoundingClientRect();
        if (elRect.top < parentRect.top) {
          scrollParent.scrollTop -= (parentRect.top - elRect.top + 16);
        } else if (elRect.bottom > parentRect.bottom) {
          scrollParent.scrollTop += (elRect.bottom - parentRect.bottom + 16);
        }
      }
    } catch {
      // Ignore in non-DOM test envs
    }
  }, 150);
}

export function analyzePayers(payerAmounts, totalPaise) {
  const selectedPayerIds = Object.keys(payerAmounts || {});
  const validEntries = [];
  const invalidIds = new Set();

  for (const userId of selectedPayerIds) {
    const raw = String(payerAmounts[userId] || '').trim();
    if (!raw) {
      invalidIds.add(userId);
      continue;
    }
    const res = validateRupeesInput(raw, {
      allowZero: false,
      maxPaise: MAX_EXPENSE_PAISE,
    });
    if (res.paise === null) {
      invalidIds.add(userId);
    } else {
      validEntries.push({ user_id: userId, paid_paise: res.paise });
    }
  }

  const totalAssignedPaise = sumPaise(validEntries.map((e) => e.paid_paise));
  const remainingPaise =
    totalPaise !== null ? totalPaise - totalAssignedPaise : null;

  return {
    selectedPayerIds,
    validEntries,
    invalidIds,
    totalAssignedPaise,
    remainingPaise,
  };
}

export function validatePayersPayload(payerAmounts, amountPaise, participants) {
  const selectedPayerIds = Object.keys(payerAmounts || {});
  if (selectedPayerIds.length === 0) {
    return {
      error: { message: 'Pick at least one person who paid.', code: 'PAYER_REQ' },
    };
  }

  const payersPayload = [];
  for (const userId of selectedPayerIds) {
    const person = participants.find((p) => p.user_id === userId);
    const label = person?.display_name || 'that payer';
    let paidPaise;
    try {
      paidPaise = parseRupeesToPaise(String(payerAmounts[userId] || ''), {
        allowZero: false,
        maxPaise: MAX_EXPENSE_PAISE,
      });
    } catch (err) {
      return {
        error: {
          message: `Check the amount paid by ${label}: ${err?.message || 'invalid amount'}`,
          code: 'PAYER_AMT',
        },
      };
    }
    payersPayload.push({ user_id: userId, paid_paise: paidPaise });
  }

  const paidTotal = sumPaise(payersPayload.map((p) => p.paid_paise));
  if (paidTotal !== amountPaise) {
    const diff = amountPaise - paidTotal;
    return {
      error: {
        message:
          diff > 0
            ? `Paid amounts are short by ${formatPaise(diff)}. Adjust "Paid by" to match ${formatPaise(amountPaise)}.`
            : `Paid amounts exceed the total by ${formatPaise(-diff)}. Adjust "Paid by" to match ${formatPaise(amountPaise)}.`,
        code: 'PAYER_SUM',
      },
    };
  }

  return { payersPayload };
}

export default function ExpensePayerEditor({
  participants,
  currentUserId,
  totalPaise,
  amountText,
  payerAmounts,
  setPayerAmounts,
  setAutoSyncSinglePayer,
  heading = 'Who paid?',
  subtitle = "Tap everyone who paid. If multiple paid, enter each person's amount.",
}) {
  const payerAnalysis = useMemo(
    () => analyzePayers(payerAmounts, totalPaise),
    [payerAmounts, totalPaise]
  );

  const selectedPayerIds = payerAnalysis.selectedPayerIds;

  function handleTogglePayer(userId) {
    setPayerAmounts((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, userId)) {
        delete next[userId];
        if (Object.keys(next).length === 1) {
          setAutoSyncSinglePayer(false);
        }
      } else {
        const countBefore = Object.keys(next).length;
        if (countBefore === 0 && totalPaise !== null) {
          next[userId] = amountText;
          setAutoSyncSinglePayer(true);
        } else {
          if (
            totalPaise !== null &&
            payerAnalysis.remainingPaise !== null &&
            payerAnalysis.remainingPaise > 0
          ) {
            next[userId] = paiseToInputString(payerAnalysis.remainingPaise);
          } else {
            next[userId] = '';
          }
          setAutoSyncSinglePayer(false);
        }
      }
      return next;
    });
  }

  function handlePayerInputChange(userId, val) {
    if (selectedPayerIds.length > 1 || val !== amountText) {
      setAutoSyncSinglePayer(false);
    }
    setPayerAmounts((prev) => ({ ...prev, [userId]: val }));
  }

  function handleFillRemainingPayer(userId) {
    if (totalPaise === null) return;
    let othersSum = 0;
    for (const id of selectedPayerIds) {
      if (id === userId) continue;
      const res = validateRupeesInput(String(payerAmounts[id] || ''), {
        allowZero: false,
        maxPaise: MAX_EXPENSE_PAISE,
      });
      if (res.paise !== null) {
        othersSum += res.paise;
      }
    }
    const targetPaise = totalPaise - othersSum;
    if (targetPaise > 0) {
      setAutoSyncSinglePayer(selectedPayerIds.length === 1);
      setPayerAmounts((prev) => ({
        ...prev,
        [userId]: paiseToInputString(targetPaise),
      }));
    }
  }

  function handleSplitPayersEvenly() {
    if (totalPaise === null || selectedPayerIds.length === 0) return;
    const shares = splitEquallyPaise(totalPaise, selectedPayerIds);
    const next = {};
    for (const s of shares) {
      next[s.user_id] = paiseToInputString(s.share_paise);
    }
    setAutoSyncSinglePayer(false);
    setPayerAmounts(next);
  }

  function handleResetPayers() {
    setAutoSyncSinglePayer(true);
    setPayerAmounts({
      [currentUserId]: amountText,
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[var(--ksl-text-primary)]">{heading}</h3>
          <p className="text-xs text-[var(--ksl-text-secondary)]">{subtitle}</p>
        </div>

        {totalPaise !== null ? (
          <Badge
            variant={
              payerAnalysis.remainingPaise === 0 &&
              payerAnalysis.invalidIds.size === 0 &&
              selectedPayerIds.length > 0
                ? 'teal'
                : payerAnalysis.remainingPaise !== null &&
                    payerAnalysis.remainingPaise < 0
                  ? 'danger'
                  : 'warn'
            }
            icon={
              payerAnalysis.remainingPaise === 0 &&
              payerAnalysis.invalidIds.size === 0 &&
              selectedPayerIds.length > 0
                ? CheckCircle2
                : null
            }
            className="ksl-num"
          >
            <span aria-live="polite">
              {payerAnalysis.remainingPaise === 0 &&
              payerAnalysis.invalidIds.size === 0 &&
              selectedPayerIds.length > 0
                ? 'Matches total'
                : payerAnalysis.remainingPaise !== null &&
                    payerAnalysis.remainingPaise < 0
                  ? `Over by ${formatPaise(-payerAnalysis.remainingPaise)}`
                  : `Remaining: ${formatPaise(
                      payerAnalysis.remainingPaise !== null
                        ? payerAnalysis.remainingPaise
                        : totalPaise
                    )}`}
            </span>
          </Badge>
        ) : null}
      </div>

      {selectedPayerIds.length >= 2 ? (
        <div className="rounded-2xl bg-[var(--ksl-warn-soft)] border border-[var(--ksl-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[var(--ksl-warn-text)] ksl-num">
            {selectedPayerIds.length} people paid &mdash; enter how much each person paid below
            {totalPaise !== null ? ` (total ${formatPaise(totalPaise)})` : ''}.
          </p>
          <div className="flex items-center gap-1.5">
            {totalPaise !== null ? (
              <ThinButton
                variant="secondary"
                onClick={handleSplitPayersEvenly}
              >
                Split paid evenly
              </ThinButton>
            ) : null}
            <ThinButton
              variant="ghost"
              onClick={handleResetPayers}
              title="Reset to you as single payer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </ThinButton>
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        {participants.map((person) => {
          const isSelected = Object.prototype.hasOwnProperty.call(
            payerAmounts,
            person.user_id
          );
          const val = payerAmounts[person.user_id] ?? '';
          const isMe = person.user_id === currentUserId;
          const canFillRest =
            isSelected &&
            totalPaise !== null &&
            payerAnalysis.remainingPaise !== null &&
            payerAnalysis.remainingPaise > 0;

          return (
            <div
              key={person.user_id}
              className={`rounded-xl border p-2 sm:p-2.5 transition-colors ${
                isSelected
                  ? 'bg-[var(--ksl-accent-soft)]/55 border-[var(--ksl-accent)]'
                  : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => handleTogglePayer(person.user_id)}
                  className="min-h-[38px] flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                        : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <Avatar
                    src={person.avatar_url}
                    name={person.display_name}
                    sizeClass="w-7 h-7 text-[10px]"
                  />
                  <span className="font-bold text-xs sm:text-sm text-[var(--ksl-text-primary)] truncate">
                    {person.display_name}
                    {isMe ? ' (You)' : ''}
                  </span>
                </button>

                {isSelected ? (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <div className="relative w-28">
                      <span
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--ksl-text-secondary)]"
                        aria-hidden="true"
                      >
                        ₹
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Amount paid by ${person.display_name}`}
                        value={val}
                        onChange={(e) =>
                          handlePayerInputChange(person.user_id, e.target.value)
                        }
                        onFocus={scrollInputIntoView}
                        placeholder="0"
                        className={`${CONTROL_INPUT_CLASSES} min-h-[36px] pl-6 pr-6 py-1 text-xs sm:text-sm font-bold ksl-num`}
                      />
                      {val ? (
                        <button
                          type="button"
                          onClick={() => handlePayerInputChange(person.user_id, '')}
                          aria-label={`Clear amount for ${person.display_name}`}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null}
                    </div>

                    {canFillRest ? (
                      <ThinButton
                        variant="secondary"
                        onClick={() => handleFillRemainingPayer(person.user_id)}
                        className="text-[var(--ksl-accent-text)] whitespace-nowrap"
                      >
                        Fill rest
                      </ThinButton>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

