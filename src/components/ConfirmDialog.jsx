import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { getButtonClasses } from './ui/Button';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/55 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full sm:max-w-md min-h-dvh sm:min-h-0 bg-[var(--ksl-surface)] sm:rounded-3xl border-0 sm:border border-[var(--ksl-border)] shadow-ksl-sheet flex flex-col justify-between p-5 sm:p-6 safe-top safe-bottom safe-x">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${
                destructive
                  ? 'bg-[var(--ksl-danger-soft)] text-[var(--ksl-danger-text)]'
                  : 'bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)]'
              }`}
              aria-hidden="true"
            >
              <AlertTriangle className="w-5 h-5" />
            </div>

            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Close dialog"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-subtle)] hover:text-[var(--ksl-text)] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2 min-w-0">
            <h2
              id="confirm-dialog-title"
              className="text-xl font-extrabold text-[var(--ksl-text)] break-words"
            >
              {title}
            </h2>
            <p className="text-sm sm:text-base text-[var(--ksl-text-muted)] leading-relaxed break-words">
              {message}
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={getButtonClasses({
              variant: destructive ? 'danger' : 'primary',
            })}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
