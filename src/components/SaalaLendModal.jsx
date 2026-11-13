import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, HandCoins } from 'lucide-react';
import { CONTROL_INPUT_CLASSES, SheetModal, getButtonClasses } from './ui';
import {
  formatPaise,
  paiseToInputString,
  parseRupeesToPaise,
  validateRupeesInput,
} from '../lib/money';
import { SAALA_MIN_PAISE, validateContributionAmount } from '../lib/saalaHelpers';

export default function SaalaLendModal({ open, request, onClose, onContinue }) {
  const [amountText, setAmountText] = useState('');
  const [error, setError] = useState('');

  const remainingPaise = useMemo(() => {
    if (!request) return 0n;
    try {
      const asked = BigInt(request.amount_paise || 0);
      const confirmed = BigInt(request.confirmed_paise || 0);
      return asked > confirmed ? asked - confirmed : 0n;
    } catch {
      return 0n;
    }
  }, [request]);

  useEffect(() => {
    if (!open || !request) return;
    setError('');
    try {
      setAmountText(
        remainingPaise > 0n ? paiseToInputString(remainingPaise) : ''
      );
    } catch {
      setAmountText('');
    }
  }, [open, request, remainingPaise]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const parsedPreview = useMemo(() => {
    if (!amountText.trim()) return { paise: null, error: '' };
    const res = validateRupeesInput(amountText, {
      allowZero: false,
      maxPaise: remainingPaise > 0n ? remainingPaise : undefined,
    });
    if (!res.error && res.paise !== null) {
      try {
        validateContributionAmount(res.paise, remainingPaise);
      } catch (valErr) {
        return { paise: null, error: valErr?.message || 'Invalid amount.' };
      }
    }
    return res;
  }, [amountText, remainingPaise]);

  const quickPresets = useMemo(() => {
    if (remainingPaise < SAALA_MIN_PAISE) return [];
    const list = [];
    const half = (remainingPaise / 200n) * 100n;
    if (half >= SAALA_MIN_PAISE && half < remainingPaise) {
      list.push({ label: formatPaise(half), paise: half });
    }
    for (const preset of [50_000n, 100_000n]) {
      if (
        preset >= SAALA_MIN_PAISE &&
        preset < remainingPaise &&
        !list.some((item) => item.paise === preset)
      ) {
        list.push({ label: formatPaise(preset), paise: preset });
      }
    }
    list.push({ label: `Full ${formatPaise(remainingPaise)}`, paise: remainingPaise });
    return list;
  }, [remainingPaise]);

  if (!open || !request) return null;

  const borrowerName = request.borrower_name || 'KSL Friend';

  function handleSubmit(e) {
    e.preventDefault();
    setError('');

    try {
      const paise = parseRupeesToPaise(amountText, {
        allowZero: false,
        maxPaise: remainingPaise,
      });
      validateContributionAmount(paise, remainingPaise);
      onContinue(request, paise);
    } catch (err) {
      setError(err?.message || 'Enter a valid lend amount.');
    }
  }

  return (
    <SheetModal
      open={open}
      maxWidthClass="sm:max-w-md"
      titleId="saala-lend-amount-title"
      title={
        <span className="inline-flex items-center gap-2">
          <HandCoins className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
          <span className="truncate">Lend to {borrowerName}</span>
        </span>
      }
      subtitle={`Remaining needed: ${formatPaise(remainingPaise)}`}
      onClose={onClose}
      closeLabel="Close lend amount dialog"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="saala-lend-amount-form"
            disabled={remainingPaise < SAALA_MIN_PAISE}
            className={getButtonClasses({ variant: 'primary' })}
          >
            <span>Continue to pay</span>
            <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      }
    >
      <form
        id="saala-lend-amount-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        {error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-semibold break-words">{error}</p>
          </div>
        ) : null}

        <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3.5 space-y-1">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
            Reason
          </p>
          <p className="text-sm font-medium text-[var(--ksl-text-primary)] break-words">
            {request.reason}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="saala-lend-amount-input"
            className="block text-sm font-bold text-[var(--ksl-text-primary)]"
          >
            How much do you want to lend? (₹)
          </label>
          <input
            id="saala-lend-amount-input"
            type="text"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => {
              setAmountText(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g., 500"
            required
            className={`${CONTROL_INPUT_CLASSES} text-lg font-semibold ksl-num`}
          />
          <p className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
            Min ₹1 &bull; Max {formatPaise(remainingPaise)}
          </p>
          {parsedPreview.error && amountText.trim() && !error ? (
            <p className="text-xs font-semibold text-[var(--ksl-danger-text)]">
              {parsedPreview.error}
            </p>
          ) : null}
        </div>

        {quickPresets.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[var(--ksl-text-secondary)]">
              Quick pick
            </p>
            <div className="flex flex-wrap gap-2">
              {quickPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAmountText(paiseToInputString(preset.paise));
                    setError('');
                  }}
                  className={getButtonClasses({
                    variant: 'secondary',
                    size: 'sm',
                    className: 'ksl-num',
                  })}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </form>
    </SheetModal>
  );
}

