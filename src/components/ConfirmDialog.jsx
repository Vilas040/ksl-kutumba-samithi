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
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[var(--ksl-overlay)] p-3 sm:p-4 touch-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div className="w-full max-w-[calc(100vw-1.5rem)] sm:max-w-md max-h-[85dvh] bg-[var(--ksl-surface)] rounded-2xl border border-[var(--ksl-border)] flex flex-col overflow-hidden p-5 sm:p-6 safe-bottom touch-auto overscroll-contain shadow-2xl">
        <div className="pb-2 flex justify-center sm:hidden shrink-0" aria-hidden="true">
          <span className="w-9 h-1 rounded-full bg-[var(--ksl-border-strong)]" />
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 space-y-3.5 pr-0.5 overscroll-contain">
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
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] hover:text-[var(--ksl-text-primary)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-1.5 min-w-0">
            <h2
              id="confirm-dialog-title"
              className="text-lg sm:text-xl font-semibold text-[var(--ksl-text-primary)] break-words"
            >
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
              {message}
            </p>
          </div>
        </div>

        <div className="pt-4 mt-2 border-t border-[var(--ksl-border)]/50 shrink-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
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
