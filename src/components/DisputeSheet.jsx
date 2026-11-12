import { useEffect, useState } from 'react';
import { AlertCircle, Flag, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  MAX_DISPUTE_REASON_LENGTH,
  formatEventError,
} from '../lib/eventHelpers';
import { formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

function scrollInputIntoView(e) {
  const el = e.currentTarget;
  setTimeout(() => {
    try {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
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
  }, [open, mode, expense?.id, settlement?.id, dispute?.id]);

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
    mode === 'reject' && settlement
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
      if (mode === 'reject') {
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
        setError(formatEventError(rpcRes.error, 'Could not submit this update.'));
        return;
      }

      onSaved();
    } catch (err) {
      setError(formatEventError(err, 'Could not submit this update.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispute-sheet-title"
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full sm:max-w-md min-h-dvh max-h-dvh sm:min-h-0 sm:max-h-[85dvh] bg-[#FFFBF5] sm:bg-white sm:rounded-3xl border-0 sm:border border-[#EADFD2] shadow-xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-[#EADFD2] bg-[#FFF7EC] sm:bg-white flex items-center justify-between gap-3 safe-top safe-x">
          <div className="min-w-0">
            <h2
              id="dispute-sheet-title"
              className="text-lg font-extrabold text-[#231B15] truncate flex items-center gap-2"
            >
              {mode === 'resolve' ? (
                <ShieldCheck className="w-5 h-5 text-[#2D6A4F] shrink-0" aria-hidden="true" />
              ) : (
                <Flag className="w-5 h-5 text-[#B45309] shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{heading}</span>
            </h2>
            <p className="text-xs text-[#7A5438] truncate">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dispute dialog"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5C4B3E] hover:bg-[#F7EFE4] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 safe-x">
          {error ? (
            <div
              role="alert"
              className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-start gap-2.5 text-sm text-[#DC2626]"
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
                className="text-sm font-bold text-[#231B15]"
              >
                {fieldLabel}
              </label>
              <span className="text-xs text-[#7A5438]">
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
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15] resize-none"
            />
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-[#EADFD2] bg-[#FFF7EC] sm:bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 safe-bottom safe-x">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-[#231B15] font-semibold text-sm cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
              mode === 'reject'
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : mode === 'resolve'
                  ? 'bg-[#2D6A4F] hover:bg-[#24553F]'
                  : 'bg-[#E86A33] hover:bg-[#D55924]'
            }`}
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <span>{submitLabel}</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

