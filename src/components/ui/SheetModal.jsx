import { X } from 'lucide-react';

export default function SheetModal({
  open = true,
  titleId,
  title,
  subtitle,
  onClose,
  closeLabel = 'Close dialog',
  closeDisabled = false,
  maxWidthClass = 'sm:max-w-lg',
  footer = null,
  headerExtra = null,
  children,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/55 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className={`w-full ${maxWidthClass} min-h-dvh max-h-dvh sm:min-h-0 sm:max-h-[88dvh] bg-[var(--ksl-surface)] sm:rounded-3xl border-0 sm:border border-[var(--ksl-border)] shadow-ksl-sheet flex flex-col overflow-hidden`}
      >
        <div className="shrink-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 border-b border-[var(--ksl-border)] bg-[var(--ksl-surface)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-lg font-extrabold text-[var(--ksl-text)] truncate"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="text-xs text-[var(--ksl-text-muted)] truncate">
                {subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerExtra}
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                disabled={closeDisabled}
                aria-label={closeLabel}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-subtle)] hover:text-[var(--ksl-text)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] py-4 space-y-4">
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[var(--ksl-border)] bg-[var(--ksl-surface-subtle)]/70">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
