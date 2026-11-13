import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { getButtonClasses } from './ui/Button';
import { useScrollLock } from '../hooks/useScrollLock';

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
  useScrollLock(open);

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

  const content = (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[var(--ksl-overlay)] sm:p-4 touch-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div className="w-full sm:max-w-md bg-[var(--ksl-surface)] rounded-t-2xl sm:rounded-2xl border-t sm:border border-[var(--ksl-border)] flex flex-col justify-between px-5 pt-2.5 pb-5 sm:p-6 safe-bottom safe-x touch-auto overscroll-contain">
        <div className="pb-3 flex justify-center sm:hidden" aria-hidden="true">
          <span className="w-9 h-1 rounded-full bg-[var(--ksl-border-strong)]" />
        </div>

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
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] hover:text-[var(--ksl-text-primary)] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2 min-w-0">
            <h2
              id="confirm-dialog-title"
              className="text-xl font-semibold text-[var(--ksl-text-primary)] break-words"
            >
              {title}
            </h2>
            <p className="text-sm sm:text-base text-[var(--ksl-text-secondary)] leading-relaxed break-words">
              {message}
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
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

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
