import { useEffect, useState } from 'react';
import { AlertCircle, Flag, Loader2, ShieldCheck } from 'lucide-react';
import { CONTROL_INPUT_CLASSES, SheetModal, getButtonClasses } from './ui';
import { emitSaalaUpdated } from '../hooks/useSaalaWaitingCount';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import {
  MAX_DISPUTE_REASON_LENGTH,
  formatEventError,
} from '../lib/eventHelpers';
import { formatPaise } from '../lib/money';
import { formatSaalaError } from '../lib/saalaHelpers';
import { formatSettleError } from '../lib/settleHelpers';
import { supabase } from '../lib/supabase';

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
      // Ignore outside browser DOM
    }
  }, 150);
}

/**
 * Unified full-screen mobile / modal sheet for:
 * - mode: 'raise' (raise dispute on expense or settlement)
 * - mode: 'reject' (receiver marks a pending settlement "Not received", auto-creating a dispute)
 * - mode: 'resolve' (event creator or expense creator resolves an open dispute with required note)
 */
export default function DisputeSheet({
  open,
  mode = 'raise',
  eventId,
  expense = null,
  settlement = null,
  batch = null,
  saalaPayment = null,
  dispute = null,
  onClose,
  onSaved,
}) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setText('');
  }, [open, mode, expense?.id, settlement?.id, batch?.id, saalaPayment?.id, dispute?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const heading =
    mode === 'reject'
      ? 'Payment not received'
      : mode === 'resolve'
        ? 'Resolve dispute'
        : 'Raise a concern';

  const subtitle =
    mode === 'reject' && saalaPayment
      ? `Marks ${formatPaise(saalaPayment.amount_paise)} from ${saalaPayment.counterparty_name || 'friend'} as not received`
      : mode === 'reject' && batch
        ? `Marks payment of ${formatPaise(batch.amount_paise)} as not received and opens one dispute`
        : mode === 'reject' && settlement
          ? `Marks ${formatPaise(settlement.amount_paise)} as not received and opens a dispute`
          : mode === 'resolve' && dispute
            ? `Dispute: "${dispute.reason}"`
            : expense
              ? `On "${expense.title}" (${formatPaise(expense.amount_paise)})`
              : settlement
                ? `On payment of ${formatPaise(settlement.amount_paise)}`
                : 'Share what needs to be checked';

  const fieldLabel =
    mode === 'resolve'
      ? 'Resolution note (required)'
      : mode === 'reject'
        ? 'Why is it marked not received? (required)'
        : 'What looks wrong? (required)';

  const placeholder =
    mode === 'resolve'
      ? 'e.g., Checked receipt and updated the amount / Confirmed UPI arrived late'
      : mode === 'reject'
        ? 'e.g., No UPI credit in bank statement yet'
        : 'e.g., My coffee share should be ₹120 instead of ₹250';

  const submitLabel =
    mode === 'reject'
      ? 'Mark not received'
      : mode === 'resolve'
        ? 'Resolve dispute'
        : 'Raise dispute';

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    const trimmed = text.trim();
    if (!trimmed) {
      setError({
        message:
          mode === 'resolve'
            ? 'Enter a note explaining how this dispute was resolved.'
            : 'Enter a short reason explaining the concern.',
        code: 'TEXT_REQ',
      });
      return;
    }
    if (trimmed.length > MAX_DISPUTE_REASON_LENGTH) {
      setError({
        message: `Must be ${MAX_DISPUTE_REASON_LENGTH} characters or less.`,
        code: 'TEXT_LEN',
      });
      return;
    }

    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      return;
    }

    setSubmitting(true);
    try {
      let rpcRes;
      if (mode === 'reject' && saalaPayment) {
        rpcRes =
          saalaPayment.kind === 'repayment'
            ? await supabase.rpc('reject_repayment', {
                p_repayment_id: saalaPayment.id,
                p_reason: trimmed,
              })
            : await supabase.rpc('reject_contribution', {
                p_contribution_id: saalaPayment.id,
                p_reason: trimmed,
              });
      } else if (mode === 'reject' && batch) {
        rpcRes = await supabase.rpc('reject_batch', {
          p_batch_id: batch.id,
          p_reason: trimmed,
        });
      } else if (mode === 'reject') {
        rpcRes = await supabase.rpc('reject_settlement', {
          p_settlement_id: settlement.id,
          p_reason: trimmed,
        });
      } else if (mode === 'resolve') {
        rpcRes = await supabase.rpc('resolve_dispute', {
          p_dispute_id: dispute.id,
          p_resolution_note: trimmed,
        });
      } else {
        rpcRes = await supabase.rpc('raise_dispute', {
          p_event_id: eventId,
          p_expense_id: expense?.id || null,
          p_settlement_id: expense?.id ? null : settlement?.id || null,
          p_reason: trimmed,
        });
      }

      if (rpcRes.error) {
        setError(
          (saalaPayment
            ? formatSaalaError
            : batch
              ? formatSettleError
              : formatEventError)(
            rpcRes.error,
            'Could not submit this update.'
          )
        );
        return;
      }

      if (saalaPayment) {
        emitSaalaUpdated();
      } else if (mode === 'reject') {
        emitSettleUpdated();
      }
      onSaved();
    } catch (err) {
      setError(
        (saalaPayment
          ? formatSaalaError
          : batch
            ? formatSettleError
            : formatEventError)(
          err,
          'Could not submit this update.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SheetModal
      open={open}
      maxWidthClass="sm:max-w-md"
      titleId="dispute-sheet-title"
      title={
        <span className="inline-flex items-center gap-2">
          {mode === 'resolve' ? (
            <ShieldCheck className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
          ) : (
            <Flag className="w-5 h-5 text-[var(--ksl-warn-text)] shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{heading}</span>
        </span>
      }
      subtitle={subtitle}
      onClose={onClose}
      closeLabel="Close dispute dialog"
      closeDisabled={submitting}
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            Cancel
          </button>

          <button
            type="submit"
            form="dispute-sheet-form"
            disabled={submitting}
            className={getButtonClasses({
              variant:
                mode === 'reject'
                  ? 'danger'
                  : mode === 'resolve'
                    ? 'teal'
                    : 'primary',
            })}
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <span>{submitLabel}</span>
            )}
          </button>
        </div>
      }
    >
      <form id="dispute-sheet-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold break-words">{error.message}</p>
              {error.code ? (
                <p className="text-[11px] opacity-80">Code: {error.code}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="dispute-note-input"
              className="text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              {fieldLabel}
            </label>
            <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
              {text.length}/{MAX_DISPUTE_REASON_LENGTH}
            </span>
          </div>

          <textarea
            id="dispute-note-input"
            rows={4}
            maxLength={MAX_DISPUTE_REASON_LENGTH}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={scrollInputIntoView}
            placeholder={placeholder}
            required
            className={`${CONTROL_INPUT_CLASSES} resize-none`}
          />
        </div>
      </form>
    </SheetModal>
  );
}
