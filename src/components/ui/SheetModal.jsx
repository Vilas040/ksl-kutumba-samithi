import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useScrollLock } from '../../hooks/useScrollLock';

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
  useScrollLock(open);

  if (!open) return null;

  const content = (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[var(--ksl-overlay)] sm:p-4 touch-none overscroll-none select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[92dvh] sm:max-h-[88dvh] bg-[var(--ksl-surface)] rounded-t-2xl sm:rounded-2xl border-t sm:border border-[var(--ksl-border)] flex flex-col overflow-hidden safe-bottom overscroll-contain`}
        style={{ touchAction: 'pan-y' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="shrink-0 pt-2.5 pb-1 flex justify-center sm:hidden touch-none select-none pointer-events-none"
          aria-hidden="true"
        >
          <span className="w-9 h-1 rounded-full bg-[var(--ksl-border-strong)]" />
        </div>

        <div className="shrink-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] pt-3 pb-3.5 border-b border-[var(--ksl-border)] bg-[var(--ksl-surface)] flex items-center justify-between gap-3 touch-none select-none">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-lg font-semibold text-[var(--ksl-text-primary)] truncate"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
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
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] hover:text-[var(--ksl-text-primary)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          className="flex-1 overflow-y-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] py-4 space-y-4 overscroll-contain"
          style={{
            touchAction: 'pan-y',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
          }}
          onTouchMove={(e) => {
            // Stop touch gesture from bubbling to document body
            e.stopPropagation();
          }}
        >
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] pt-3.5 pb-3.5 border-t border-[var(--ksl-border)] bg-[var(--ksl-surface)] touch-none">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
