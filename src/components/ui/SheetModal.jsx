import { useEffect, useRef } from 'react';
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

  const overlayRef = useRef(null);
  const contentRef = useRef(null);
  const touchStartRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!open) return undefined;
    const overlay = overlayRef.current;
    const content = contentRef.current;
    if (!overlay) return undefined;

    // Prevent any background rubber-banding or dragging from the backdrop, header, or footer
    function handleOverlayTouchMove(e) {
      if (e.target === overlay || !content?.contains(e.target)) {
        e.preventDefault();
      }
    }

    // Inside content container: cancel horizontal gestures so sheet & window never drift horizontally
    function handleContentTouchStart(e) {
      if (e.touches?.length === 1) {
        touchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      }
    }

    function handleContentTouchMove(e) {
      if (e.touches?.length === 1) {
        // Never block text selection or cursor movement inside text inputs or textareas
        const isTextInput =
          e.target.matches?.('input, textarea, [contenteditable="true"]') ||
          e.target.closest?.('input, textarea, [contenteditable="true"]');
        if (isTextInput) return;

        const dx = Math.abs(e.touches[0].clientX - touchStartRef.current.x);
        const dy = Math.abs(e.touches[0].clientY - touchStartRef.current.y);

        // Allow horizontal scroll ONLY if user is interacting with an element explicitly marked for it
        const isHorizontalScrollable = e.target.closest?.(
          '[data-horizontal-scroll="true"], .overflow-x-auto, [data-allow-horizontal="true"]'
        );

        if (!isHorizontalScrollable && dx > dy && dx > 4) {
          // Primarily horizontal gesture on non-horizontal element: block it from dragging window/sheet
          e.preventDefault();
        }
      }
    }

    overlay.addEventListener('touchmove', handleOverlayTouchMove, { passive: false });
    if (content) {
      content.addEventListener('touchstart', handleContentTouchStart, { passive: true });
      content.addEventListener('touchmove', handleContentTouchMove, { passive: false });
    }

    return () => {
      overlay.removeEventListener('touchmove', handleOverlayTouchMove);
      if (content) {
        content.removeEventListener('touchstart', handleContentTouchStart);
        content.removeEventListener('touchmove', handleContentTouchMove);
      }
    };
  }, [open]);

  if (!open) return null;

  const content = (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[var(--ksl-overlay)] sm:p-4 touch-none overscroll-none select-none max-w-full overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className={`w-full ${maxWidthClass} max-w-full max-h-[92dvh] sm:max-h-[88dvh] bg-[var(--ksl-surface)] rounded-t-2xl sm:rounded-2xl border-t sm:border border-[var(--ksl-border)] flex flex-col overflow-hidden safe-bottom overscroll-contain`}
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
          ref={contentRef}
          className="flex-1 overflow-y-auto overflow-x-hidden max-w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] py-4 space-y-4 overscroll-contain select-text"
          style={{
            touchAction: 'pan-y',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
            overflowX: 'hidden',
            maxWidth: '100%',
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
