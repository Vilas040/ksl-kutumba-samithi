import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  QrCode,
  ShieldAlert,
  X,
} from 'lucide-react';
import QrCodeBox from './QrCodeBox';
import {
  MAX_EXPENSE_PAISE,
  formatPaise,
  paiseToInputString,
  parseRupeesToPaise,
  validateRupeesInput,
} from '../lib/money';
import { buildUpiPayLink } from '../lib/upi';
import {
  MAX_SETTLEMENT_REF_LENGTH,
  formatEventError,
} from '../lib/eventHelpers';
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

const METHODS = [
  { id: 'upi', label: 'UPI' },
  { id: 'cash', label: 'Cash' },
  { id: 'other', label: 'Other' },
];

export default function SettleUpSheet({
  open,
  eventId,
  eventName,
  currentUserId,
  participants,
  initialReceiverId = '',
  initialAmountPaise = null,
  onClose,
  onSaved,
}) {
  const receiverChoices = useMemo(
    () => participants.filter((p) => p.user_id !== currentUserId),
    [participants, currentUserId]
  );

  const [receiverId, setReceiverId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState('upi');
  const [reference, setReference] = useState('');

  const [contactLoading, setContactLoading] = useState(false);
  const [receiverUpiId, setReceiverUpiId] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setSubmitting(false);
    setCopiedUpi(false);
    setReference('');

    const fallbackId = receiverChoices[0]?.user_id || '';
    const nextReceiver =
      initialReceiverId && receiverChoices.some((p) => p.user_id === initialReceiverId)
        ? initialReceiverId
        : fallbackId;
    setReceiverId(nextReceiver);

    if (initialAmountPaise !== null && initialAmountPaise !== undefined) {
      try {
        setAmountText(paiseToInputString(BigInt(initialAmountPaise)));
      } catch {
        setAmountText('');
      }
    } else {
      setAmountText('');
    }
    setMethod('upi');
  }, [open, initialReceiverId, initialAmountPaise, receiverChoices]);

  // Fetch receiver UPI contact cleanly via SECURITY DEFINER RPC (respects show_upi toggle)
  useEffect(() => {
    if (!open || !receiverId || !supabase) {
      setReceiverUpiId(null);
      return;
    }
    let active = true;

    async function fetchContact() {
      setContactLoading(true);
      setReceiverUpiId(null);
      setCopiedUpi(false);

      try {
        const { data, error } = await supabase.rpc('get_member_contact', {
          target: receiverId,
        });
        if (!active) return;

        if (error) {
          setReceiverUpiId(null);
          return;
        }

        const row = Array.isArray(data) ? data[0] : data;
        const upi = row?.upi_id ? String(row.upi_id).trim() : '';
        setReceiverUpiId(upi || null);
        if (!upi) {
          setMethod('cash');
        }
      } catch {
        if (!active) return;
        setReceiverUpiId(null);
      } finally {
        if (active) setContactLoading(false);
      }
    }

    fetchContact();
    return () => {
      active = false;
    };
  }, [open, receiverId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const receiverPerson = useMemo(
    () => receiverChoices.find((p) => p.user_id === receiverId) || null,
    [receiverChoices, receiverId]
  );
  const receiverName = receiverPerson?.display_name || 'KSL Friend';

  const parsedAmount = useMemo(() => {
    if (!amountText.trim()) return { paise: null, error: '' };
    return validateRupeesInput(amountText, {
      allowZero: false,
      maxPaise: MAX_EXPENSE_PAISE,
    });
  }, [amountText]);

  const upiLink = useMemo(() => {
    if (!receiverUpiId || parsedAmount.paise === null) return '';
    try {
      return buildUpiPayLink({
        vpa: receiverUpiId,
        name: receiverName,
        amountPaise: parsedAmount.paise,
        note: `KSL ${eventName || 'Settlement'}`.slice(0, 50),
      });
    } catch {
      return '';
    }
  }, [receiverUpiId, receiverName, parsedAmount.paise, eventName]);

  if (!open) return null;

  async function handleCopyUpi() {
    if (!receiverUpiId) return;
    try {
      await navigator.clipboard.writeText(receiverUpiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);

    if (!receiverId) {
      setFormError({ message: 'Select who you are paying.', code: 'REC_REQ' });
      return;
    }

    let amountPaise;
    try {
      amountPaise = parseRupeesToPaise(amountText, {
        allowZero: false,
        maxPaise: MAX_EXPENSE_PAISE,
      });
    } catch (err) {
      setFormError({
        message: err?.message || 'Enter a valid settlement amount.',
        code: 'AMT_BAD',
      });
      return;
    }

    const trimmedRef = reference.trim();
    if (trimmedRef.length > MAX_SETTLEMENT_REF_LENGTH) {
      setFormError({
        message: `Reference note must be ${MAX_SETTLEMENT_REF_LENGTH} characters or less.`,
        code: 'REF_LEN',
      });
      return;
    }

    if (!supabase) {
      setFormError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      return;
    }

    setSubmitting(true);
    try {
      const { error: rpcError } = await supabase.rpc('mark_settlement_paid', {
        p_event_id: eventId,
        p_to_user: receiverId,
        p_amount_paise: amountPaise,
        p_method: method,
        p_reference: trimmedRef || null,
      });

      if (rpcError) {
        setFormError(
          formatEventError(rpcError, 'Could not record this payment.')
        );
        return;
      }

      onSaved();
    } catch (err) {
      setFormError(formatEventError(err, 'Could not record this payment.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-sheet-title"
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full sm:max-w-lg min-h-dvh max-h-dvh sm:min-h-0 sm:max-h-[90dvh] bg-[#FFFBF5] sm:bg-white sm:rounded-3xl border-0 sm:border border-[#EADFD2] shadow-xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-[#EADFD2] bg-[#FFF7EC] sm:bg-white flex items-center justify-between gap-3 safe-top safe-x">
          <div className="min-w-0">
            <h2
              id="settle-sheet-title"
              className="text-lg sm:text-xl font-extrabold text-[#231B15] truncate"
            >
              Settle up with {receiverName}
            </h2>
            <p className="text-xs text-[#7A5438] truncate">
              Pay via UPI or cash, then tap &ldquo;I&apos;ve paid&rdquo;
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close settle up sheet"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5C4B3E] hover:bg-[#F7EFE4] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5 safe-x">
          {formError ? (
            <div
              role="alert"
              className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-start gap-2.5 text-sm text-[#DC2626]"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold break-words">{formError.message}</p>
                {formError.code ? (
                  <p className="text-[11px] opacity-80">Code: {formError.code}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Receiver + Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="settle-receiver"
                className="block text-sm font-bold text-[#231B15]"
              >
                Paying to
              </label>
              <select
                id="settle-receiver"
                value={receiverId}
                onChange={(e) => setReceiverId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base font-bold text-[#231B15]"
              >
                {receiverChoices.map((p) => (
                  <option key={p.user_id} value={p.user_id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settle-amount"
                className="block text-sm font-bold text-[#231B15]"
              >
                Amount (₹)
              </label>
              <input
                id="settle-amount"
                type="text"
                inputMode="decimal"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                onFocus={scrollInputIntoView}
                placeholder="e.g., 250"
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base font-bold text-[#231B15]"
              />
              {parsedAmount.error && amountText.trim() ? (
                <p className="text-xs font-medium text-[#DC2626]">
                  {parsedAmount.error}
                </p>
              ) : null}
            </div>
          </div>

          {/* UPI Pay Section (link on phones, QR on desktop >= 768px) */}
          <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFD2] p-4 space-y-3">
            {contactLoading ? (
              <div className="py-3 flex items-center gap-2 text-sm text-[#5C4B3E]">
                <Loader2 className="w-4 h-4 animate-spin text-[#E86A33]" aria-hidden="true" />
                <span>Checking {receiverName}&apos;s UPI details...</span>
              </div>
            ) : receiverUpiId && upiLink ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#7A5438]">
                      UPI ID
                    </p>
                    <p className="text-sm font-extrabold text-[#231B15] break-all">
                      {receiverUpiId}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-xs font-bold text-[#231B15] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy UPI</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Phones (< 768px): Pay via installed UPI app */}
                <div className="md:hidden">
                  <a
                    href={upiLink}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#24553F] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span>
                      Pay{' '}
                      {parsedAmount.paise !== null
                        ? formatPaise(parsedAmount.paise)
                        : ''}{' '}
                      with UPI
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                </div>

                {/* Desktop (>= 768px): Locally generated QR code */}
                <div className="hidden md:flex flex-col items-center gap-2 pt-1">
                  <QrCodeBox
                    value={upiLink}
                    size={200}
                    label={`UPI QR code to pay ${receiverName} ${parsedAmount.paise !== null ? formatPaise(parsedAmount.paise) : ''}`}
                  />
                  <p className="text-xs font-bold text-[#4A3A2E] inline-flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#7A5438]" aria-hidden="true" />
                    <span>Scan with any UPI app on your phone</span>
                  </p>
                </div>

                <div className="rounded-xl bg-white/80 border border-[#EADFD2] p-3 flex items-start gap-2 text-xs text-[#5C4B3E]">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" aria-hidden="true" />
                  <p>
                    This app cannot verify UPI transfers automatically. After completing payment in your UPI app, tap{' '}
                    <strong className="text-[#231B15]">I&apos;ve paid</strong> below — {receiverName} will confirm receipt.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 text-sm text-[#4A3A2E]">
                <Info className="w-5 h-5 shrink-0 mt-0.5 text-[#7A5438]" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-bold text-[#231B15]">
                    Ask {receiverName} for their UPI ID, or pay by cash.
                  </p>
                  <p className="text-xs text-[#5C4B3E]">
                    {receiverName} hasn&apos;t shared a UPI ID on their profile yet. Once you pay, record it below so balances update when they confirm.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Payment method */}
          <div className="space-y-2">
            <span className="block text-sm font-bold text-[#231B15]">
              How did you pay?
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
              {METHODS.map((m) => {
                const active = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMethod(m.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#E86A33] border-[#E86A33] text-white'
                        : 'bg-white border-[#D8C7B6] text-[#231B15] hover:bg-[#F7EFE4]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional UPI/payment reference */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="settle-reference"
                className="text-sm font-bold text-[#231B15]"
              >
                UPI ref / note (optional)
              </label>
              <span className="text-xs text-[#7A5438]">
                {reference.length}/{MAX_SETTLEMENT_REF_LENGTH}
              </span>
            </div>
            <input
              id="settle-reference"
              type="text"
              maxLength={MAX_SETTLEMENT_REF_LENGTH}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              onFocus={scrollInputIntoView}
              placeholder="e.g., GPay last 4 digits 4821 or Paid in cash"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15]"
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
            disabled={submitting || receiverChoices.length === 0}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Recording...</span>
              </>
            ) : (
              <span>I&apos;ve paid</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

