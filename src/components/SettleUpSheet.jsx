import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import QrCodeBox from './QrCodeBox';
import { CONTROL_INPUT_CLASSES, SheetModal, getButtonClasses } from './ui';
import {
  MAX_EXPENSE_PAISE,
  formatPaise,
  paiseToFixedRupeesString,
  paiseToInputString,
  parseRupeesToPaise,
  validateRupeesInput,
} from '../lib/money';
import { buildUpiPayLink } from '../lib/upi';
import {
  copyToClipboard,
  createUpiLaunchWatcher,
  isInAppBrowser,
} from '../lib/upiFallbackHelper';
import { emitChatUpdated } from '../hooks/useChatUnread';
import { emitSaalaUpdated } from '../hooks/useSaalaWaitingCount';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import {
  MAX_SETTLEMENT_REF_LENGTH,
  formatEventError,
} from '../lib/eventHelpers';
import { SAALA_MIN_PAISE, formatSaalaError } from '../lib/saalaHelpers';
import { formatSettleError, validateBatchItemsPayload } from '../lib/settleHelpers';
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
  batchItems = null,
  batchSummaryLabel = '',
  saalaConfig = null,
  onClose,
  onSaved,
}) {
  const isSaalaMode = Boolean(saalaConfig && saalaConfig.requestId);
  const isBatchMode = !isSaalaMode && Array.isArray(batchItems) && batchItems.length > 0;
  const isReceiverLocked = isBatchMode || isSaalaMode;
  const isAmountLocked =
    isBatchMode || (isSaalaMode && saalaConfig.amountEditable === false);

  const maxAmountLimit = useMemo(() => {
    if (isSaalaMode && saalaConfig.maxAmountPaise !== undefined && saalaConfig.maxAmountPaise !== null) {
      try {
        return BigInt(saalaConfig.maxAmountPaise);
      } catch {
        return MAX_EXPENSE_PAISE;
      }
    }
    return MAX_EXPENSE_PAISE;
  }, [isSaalaMode, saalaConfig]);

  const minAmountLimit = useMemo(() => {
    if (isSaalaMode) {
      if (saalaConfig.minAmountPaise !== undefined && saalaConfig.minAmountPaise !== null) {
        try {
          return BigInt(saalaConfig.minAmountPaise);
        } catch {
          return SAALA_MIN_PAISE;
        }
      }
      return SAALA_MIN_PAISE;
    }
    return 1n;
  }, [isSaalaMode, saalaConfig]);

  const receiverChoices = useMemo(() => {
    if (isSaalaMode && saalaConfig.targetUserId) {
      return [
        {
          user_id: saalaConfig.targetUserId,
          display_name: saalaConfig.targetName || 'KSL Friend',
        },
      ];
    }
    return (participants || []).filter((p) => p.user_id !== currentUserId);
  }, [isSaalaMode, saalaConfig, participants, currentUserId]);

  const [receiverId, setReceiverId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState('upi');
  const [reference, setReference] = useState('');

  const [contactLoading, setContactLoading] = useState(false);
  const [receiverUpiId, setReceiverUpiId] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [showMobileQr, setShowMobileQr] = useState(false);
  const [showFallbackCard, setShowFallbackCard] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef('');
  const watcherRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    watcherRef.current = createUpiLaunchWatcher({
      onFallback: () => setShowFallbackCard(true),
      onDismiss: () => setShowFallbackCard(false),
      timeoutMs: 2500,
    });
    return () => {
      watcherRef.current?.stop();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setSubmitting(false);
    isSubmittingRef.current = false;
    setCopiedUpi(false);
    setCopiedAmount(false);
    setShowMobileQr(false);
    setShowFallbackCard(isInAppBrowser());
    setReference('');

    // Generate fresh idempotency key per sheet open
    idempotencyKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const fallbackId = receiverChoices[0]?.user_id || '';
    const preferredId = isSaalaMode ? saalaConfig?.targetUserId : initialReceiverId;
    const nextReceiver =
      preferredId && receiverChoices.some((p) => p.user_id === preferredId)
        ? preferredId
        : fallbackId;
    setReceiverId(nextReceiver);

    const seedAmount =
      isSaalaMode && initialAmountPaise === null && saalaConfig?.initialAmountPaise !== undefined
        ? saalaConfig.initialAmountPaise
        : initialAmountPaise;

    if (seedAmount !== null && seedAmount !== undefined) {
      try {
        setAmountText(paiseToInputString(BigInt(seedAmount)));
      } catch {
        setAmountText('');
      }
    } else {
      setAmountText('');
    }
    setMethod('upi');
  }, [open, initialReceiverId, initialAmountPaise, receiverChoices, isSaalaMode, saalaConfig]);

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
    const res = validateRupeesInput(amountText, {
      allowZero: false,
      maxPaise: maxAmountLimit,
    });
    if (!res.error && res.paise !== null && BigInt(res.paise) < minAmountLimit) {
      return {
        paise: null,
        error: `Amount must be at least ${formatPaise(minAmountLimit)}.`,
      };
    }
    return res;
  }, [amountText, maxAmountLimit, minAmountLimit]);

  const upiLink = useMemo(() => {
    if (!receiverUpiId || parsedAmount.paise === null) return '';
    try {
      const noteText = isSaalaMode
        ? `KSL Saala${saalaConfig?.reason ? `: ${saalaConfig.reason}` : ''}`
        : `KSL ${eventName || 'Settlement'}`;
      return buildUpiPayLink({
        vpa: receiverUpiId,
        name: receiverName,
        amountPaise: parsedAmount.paise,
        note: noteText.slice(0, 50),
      });
    } catch {
      return '';
    }
  }, [receiverUpiId, receiverName, parsedAmount.paise, eventName, isSaalaMode, saalaConfig]);

  if (!open) return null;

  const amountStrOnly =
    parsedAmount.paise !== null ? paiseToFixedRupeesString(parsedAmount.paise) : '';

  function showToast(msg) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 2000);
  }

  async function handleCopyUpi() {
    if (!receiverUpiId) return;
    const ok = await copyToClipboard(receiverUpiId);
    if (ok) {
      setCopiedUpi(true);
      showToast('Copied UPI ID');
      setTimeout(() => setCopiedUpi(false), 2000);
    }
  }

  async function handleCopyAmount() {
    if (!amountStrOnly) return;
    const ok = await copyToClipboard(amountStrOnly);
    if (ok) {
      setCopiedAmount(true);
      showToast('Copied amount');
      setTimeout(() => setCopiedAmount(false), 2000);
    }
  }

  async function handleCopyAndOpenApp() {
    if (!receiverUpiId) return;
    await copyToClipboard(receiverUpiId);
    showToast(`Copied ${receiverUpiId}! Opening app...`);
    const cleanVpa = encodeURIComponent(receiverUpiId);
    const cleanPn = encodeURIComponent(receiverName || 'KSL Member');
    // Open UPI intent without pre-filled am to bypass web deep link bank limits
    const appPayLink = `upi://pay?pa=${cleanVpa}&pn=${cleanPn}&cu=INR`;
    setTimeout(() => {
      window.location.href = appPayLink;
    }, 150);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setFormError(null);

    try {
      if (!receiverId) {
        setFormError({ message: 'Select who you are paying.', code: 'REC_REQ' });
        return;
      }

      let amountPaise;
      try {
        amountPaise = parseRupeesToPaise(amountText, {
          allowZero: false,
          maxPaise: maxAmountLimit,
        });
        if (BigInt(amountPaise) < minAmountLimit) {
          setFormError({
            message: `Amount must be at least ${formatPaise(minAmountLimit)}.`,
            code: 'AMT_MIN',
          });
          return;
        }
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
      if (isSaalaMode) {
        const isContrib = saalaConfig.kind === 'contribution';
        const rpcName = isContrib ? 'mark_contribution_paid' : 'mark_repayment_paid';
        const rpcArgs = isContrib
          ? {
              p_request_id: saalaConfig.requestId,
              p_amount_paise: amountPaise,
              p_method: method,
              p_reference: trimmedRef || null,
            }
          : {
              p_request_id: saalaConfig.requestId,
              p_lender_id: receiverId,
              p_amount_paise: amountPaise,
              p_method: method,
              p_reference: trimmedRef || null,
            };

        const { error: rpcError } = await supabase.rpc(rpcName, rpcArgs);
        if (rpcError) {
          setFormError(
            formatSaalaError(rpcError, 'Could not record this Saala payment.')
          );
          return;
        }
        emitSaalaUpdated();
        emitChatUpdated();
        onSaved();
        return;
      }

      if (isBatchMode) {
        try {
          validateBatchItemsPayload(batchItems, amountPaise);
        } catch (batchErr) {
          setFormError({
            message: batchErr?.message || 'Invalid batch settlement items.',
            code: 'BATCH_BAD',
          });
          return;
        }

        const { error: rpcError } = await supabase.rpc('mark_batch_paid', {
          p_to_user: receiverId,
          p_method: method,
          p_reference: trimmedRef || null,
          p_items: batchItems,
          p_idempotency_key: idempotencyKeyRef.current || null,
        });

        if (rpcError) {
          setFormError(
            formatSettleError(rpcError, 'Could not record this batch payment.')
          );
          return;
        }
      } else {
        const { error: rpcError } = await supabase.rpc('mark_settlement_paid', {
          p_event_id: eventId,
          p_to_user: receiverId,
          p_amount_paise: amountPaise,
          p_method: method,
          p_reference: trimmedRef || null,
          p_idempotency_key: idempotencyKeyRef.current || null,
        });

        if (rpcError) {
          setFormError(
            formatEventError(rpcError, 'Could not record this payment.')
          );
          return;
        }
      }

      emitSettleUpdated();
      onSaved();
    } catch (err) {
      setFormError(
        (isSaalaMode
          ? formatSaalaError
          : isBatchMode
            ? formatSettleError
            : formatEventError)(
          err,
          'Could not record this payment.'
        )
      );
    } finally {
      setSubmitting(false);
      isSubmittingRef.current = false;
    }
  }

  const sheetTitle = isSaalaMode
    ? saalaConfig.kind === 'contribution'
      ? `Lend to ${receiverName}`
      : `Repay ${receiverName}`
    : `Settle up with ${receiverName}`;

  const sheetSubtitle = isSaalaMode
    ? saalaConfig.subtitle ||
      `Saala loan · Pay via UPI or cash, then tap "I've paid"`
    : batchSummaryLabel
      ? `${batchSummaryLabel} · Pay via UPI or cash, then tap "I've paid"`
      : 'Pay via UPI or cash, then tap "I\'ve paid"';

  return (
    <SheetModal
      open={open}
      titleId="settle-sheet-title"
      title={sheetTitle}
      subtitle={sheetSubtitle}
      onClose={onClose}
      closeLabel="Close settle up sheet"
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
            form="settle-up-form"
            disabled={submitting || receiverChoices.length === 0}
            className={getButtonClasses({ variant: 'primary' })}
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Recording...</span>
              </>
            ) : (
              <span>I&apos;ve paid</span>
            )}
          </button>
        </div>
      }
    >
      <form id="settle-up-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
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
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Paying to
            </label>
            <select
              id="settle-receiver"
              value={receiverId}
              disabled={isReceiverLocked}
              onChange={(e) => setReceiverId(e.target.value)}
              className={`${CONTROL_INPUT_CLASSES} font-bold ${
                isReceiverLocked ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'
              }`}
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
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Amount (₹)
            </label>
            <input
              id="settle-amount"
              type="text"
              inputMode="decimal"
              value={amountText}
              readOnly={isAmountLocked}
              onChange={(e) => {
                if (!isAmountLocked) setAmountText(e.target.value);
              }}
              onFocus={scrollInputIntoView}
              placeholder="e.g., 250"
              required
              className={`${CONTROL_INPUT_CLASSES} font-bold ksl-num ${
                isAmountLocked ? 'opacity-85 cursor-not-allowed' : ''
              }`}
            />
            {isBatchMode ? (
              <p className="text-[11px] font-medium text-[var(--ksl-text-secondary)]">
                Full daily running total across {batchItems.length}{' '}
                {batchItems.length === 1 ? 'entry' : 'entries'}
              </p>
            ) : isSaalaMode && saalaConfig.kind === 'repayment' ? (
              <p className="text-[11px] font-medium text-[var(--ksl-text-secondary)] ksl-num">
                Up to {formatPaise(maxAmountLimit)} outstanding
              </p>
            ) : null}
            {parsedAmount.error && amountText.trim() ? (
              <p className="text-xs font-semibold text-[var(--ksl-danger-text)]">
                {parsedAmount.error}
              </p>
            ) : null}
          </div>
        </div>

        {/* UPI Pay Section (link on phones, QR on desktop >= 768px) */}
        <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 space-y-3">
          {contactLoading ? (
            <div className="py-3 flex items-center gap-2 text-sm text-[var(--ksl-text-secondary)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>Checking {receiverName}&apos;s UPI details...</span>
            </div>
          ) : receiverUpiId && upiLink ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                    UPI ID
                  </p>
                  <p className="text-sm font-semibold text-[var(--ksl-text-primary)] break-all">
                    {receiverUpiId}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'shrink-0' })}
                >
                  {copiedUpi ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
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
              <div className="md:hidden space-y-2">
                <a
                  href={upiLink}
                  onClick={() => watcherRef.current?.start()}
                  className={getButtonClasses({ variant: 'teal', fullWidth: true, className: 'min-h-[48px]' })}
                >
                  <span className="ksl-num">
                    Pay{' '}
                    {parsedAmount.paise !== null
                      ? formatPaise(parsedAmount.paise)
                      : ''}{' '}
                    with UPI
                  </span>
                  <ExternalLink className="w-5 h-5 shrink-0" aria-hidden="true" />
                </a>

                {/* Secondary: Copy UPI & Open App (Bypasses web deep link bank limits) */}
                <button
                  type="button"
                  onClick={handleCopyAndOpenApp}
                  className={getButtonClasses({
                    variant: 'secondary',
                    fullWidth: true,
                    className: 'min-h-[44px] text-xs font-bold text-[var(--ksl-accent-text)]',
                  })}
                >
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Copy UPI &amp; Open App (Manual amount)</span>
                </button>

                <p className="text-[11px] text-[var(--ksl-text-muted)] text-center px-2">
                  Tip: If your bank blocks direct links (&ldquo;exceeded bank limit&rdquo;), tap Copy UPI &amp; Open App.
                </p>

                {/* Mobile Show QR code toggle */}
                <button
                  type="button"
                  onClick={() => setShowMobileQr((prev) => !prev)}
                  className={getButtonClasses({
                    variant: 'secondary',
                    size: 'sm',
                    className: 'w-full min-h-[44px]',
                  })}
                >
                  <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{showMobileQr ? 'Hide QR code' : 'Show QR code'}</span>
                </button>
              </div>

              {/* Mobile QR section (lazy rendered when toggled open) */}
              {showMobileQr ? (
                <div className="md:hidden flex flex-col items-center gap-2 p-3.5 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)]">
                  <QrCodeBox
                    value={upiLink}
                    size={220}
                    label={`UPI QR code to pay ${receiverName} ${parsedAmount.paise !== null ? formatPaise(parsedAmount.paise) : ''}`}
                  />
                  <p className="text-base font-bold text-[var(--ksl-text-primary)] ksl-num">
                    {parsedAmount.paise !== null ? formatPaise(parsedAmount.paise) : ''}
                  </p>
                  <p className="text-xs text-[var(--ksl-text-secondary)] inline-flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[var(--ksl-text-secondary)]" aria-hidden="true" />
                    <span>Scan with any UPI app on another phone</span>
                  </p>
                </div>
              ) : null}

              {/* No-App Fallback inline card */}
              {showFallbackCard ? (
                <div
                  className="rounded-xl p-3.5 space-y-3 bg-[var(--ksl-surface)] border border-[var(--ksl-border)]"
                  role="region"
                  aria-label="Payment app fallback options"
                >
                  <div className="flex items-start gap-2.5">
                    <Info className="w-4 h-4 mt-0.5 shrink-0 text-[var(--ksl-accent-text)]" aria-hidden="true" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-bold text-[var(--ksl-text-primary)]">
                        Didn&apos;t open a payment app?
                      </p>
                      <p className="text-xs text-[var(--ksl-text-secondary)] leading-relaxed">
                        If you opened this link inside WhatsApp or Instagram, open it in Chrome or Safari.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {receiverUpiId ? (
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="min-h-[48px] px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--ksl-surface-muted)] hover:bg-[var(--ksl-surface-elevated)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                      >
                        {copiedUpi ? (
                          <>
                            <Check className="w-4 h-4 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 shrink-0 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                            <span>Copy UPI ID</span>
                          </>
                        )}
                      </button>
                    ) : null}

                    {amountStrOnly ? (
                      <button
                        type="button"
                        onClick={handleCopyAmount}
                        className="min-h-[48px] px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--ksl-surface-muted)] hover:bg-[var(--ksl-surface-elevated)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                      >
                        {copiedAmount ? (
                          <>
                            <Check className="w-4 h-4 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 shrink-0 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                            <span>Copy amount</span>
                          </>
                        )}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setShowMobileQr((prev) => !prev)}
                      className="min-h-[48px] px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--ksl-surface-muted)] hover:bg-[var(--ksl-surface-elevated)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 shrink-0 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                      <span>{showMobileQr ? 'Hide QR' : 'Show QR code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMethod('cash')}
                      className="min-h-[48px] px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--ksl-surface-muted)] hover:bg-[var(--ksl-surface-elevated)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                    >
                      <span>Pay in cash</span>
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Desktop (>= 768px): Locally generated QR code on crisp white card */}
              <div className="hidden md:flex flex-col items-center gap-2 pt-1">
                <QrCodeBox
                  value={upiLink}
                  size={220}
                  label={`UPI QR code to pay ${receiverName} ${parsedAmount.paise !== null ? formatPaise(parsedAmount.paise) : ''}`}
                />
                <p className="text-sm font-bold text-[var(--ksl-text-primary)] ksl-num">
                  {parsedAmount.paise !== null ? formatPaise(parsedAmount.paise) : ''}
                </p>
                <p className="text-xs font-medium text-[var(--ksl-text-secondary)] inline-flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 text-[var(--ksl-text-secondary)]" aria-hidden="true" />
                  <span>Scan with any UPI app on your phone</span>
                </p>
              </div>

              <div className="rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-3 flex items-start gap-2 text-xs text-[var(--ksl-text-secondary)]">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-[var(--ksl-warn-text)]" aria-hidden="true" />
                <p>
                  This app cannot verify UPI transfers automatically. After completing payment in your UPI app, tap{' '}
                  <strong className="text-[var(--ksl-text-primary)]">I&apos;ve paid</strong> below &mdash; {receiverName} will confirm receipt.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 text-sm text-[var(--ksl-text-secondary)]">
              <Info className="w-5 h-5 shrink-0 mt-0.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold text-[var(--ksl-text-primary)]">
                  Ask {receiverName} for their UPI ID, or pay by cash.
                </p>
                <p className="text-xs text-[var(--ksl-text-secondary)]">
                  {receiverName} hasn&apos;t shared a UPI ID on their profile yet. Once you pay, record it below so balances update when they confirm.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Payment method */}
        <div className="space-y-2">
          <span className="block text-sm font-bold text-[var(--ksl-text-primary)]">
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
                      ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                      : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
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
              className="text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              UPI ref / note (optional)
            </label>
            <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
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
            className={CONTROL_INPUT_CLASSES}
          />
        </div>
      </form>

      {/* Toast feedback */}
      {toastMessage ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-full bg-[var(--ksl-surface)] text-[var(--ksl-text-primary)] border border-[var(--ksl-border)] shadow-lg font-bold text-xs flex items-center gap-2 pointer-events-none transition-all duration-200"
        >
          <Check className="w-4 h-4 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      ) : null}
    </SheetModal>
  );
}
