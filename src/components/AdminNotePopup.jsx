import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, X } from 'lucide-react';
import { useAdminNotesContext } from '../context/AdminNotesContext';
import { useScrollLock } from '../hooks/useScrollLock';

function formatNoteDate(isoStr) {
  if (!isoStr) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

export default function AdminNotePopup({ previewNote = null, onPreviewClose = null }) {
  // If preview mode, use preview props; otherwise use context
  const context = previewNote ? null : useAdminNotesContext();
  const activeNote = previewNote || context?.activePopupNote;
  const dismissCurrentPopup = onPreviewClose || context?.dismissCurrentPopup;
  const markSeen = context?.markSeen;

  const cardRef = useRef(null);
  const backdropRef = useRef(null);
  const closeBtnRef = useRef(null);
  const [closing, setClosing] = useState(false);

  // Automatically mark seen when opened
  useEffect(() => {
    if (activeNote?.id && markSeen && !previewNote) {
      markSeen(activeNote.id);
    }
  }, [activeNote?.id, markSeen, previewNote]);

  useScrollLock(Boolean(activeNote));

  // Set initial focus
  useEffect(() => {
    if (!activeNote) return undefined;

    // Focus close button on mount
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 50);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeNote]);

  // Handle close with fly-to-header animation
  const handleClose = async () => {
    if (closing || !activeNote) return;
    setClosing(true);

    const cardEl = cardRef.current;
    const backdropEl = backdropRef.current;

    if (!cardEl || !backdropEl) {
      dismissCurrentPopup?.(activeNote.id);
      setClosing(false);
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const candidates = document.querySelectorAll('[data-admin-notes-trigger]');
    let targetEl = null;
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        targetEl = el;
        break;
      }
    }

    try {
      if (prefersReducedMotion || !targetEl) {
        // Fallback: simple fade out
        const fadeAnim = cardEl.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: 350, easing: 'ease-out' }
        );
        backdropEl.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: 350, easing: 'ease-out' }
        );
        await fadeAnim.finished;
      } else {
        // Measure rectangles and shrink/fly directly toward the header note button
        const cardRect = cardEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();

        const cardCenterX = cardRect.left + cardRect.width / 2;
        const cardCenterY = cardRect.top + cardRect.height / 2;
        const targetCenterX = targetRect.left + targetRect.width / 2;
        const targetCenterY = targetRect.top + targetRect.height / 2;

        const deltaX = targetCenterX - cardCenterX;
        const deltaY = targetCenterY - cardCenterY;
        const scale = Math.max(
          0.05,
          Math.min(targetRect.width / cardRect.width, targetRect.height / cardRect.height)
        );

        const flyAnim = cardEl.animate(
          [
            { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
            { transform: `translate(${deltaX}px, ${deltaY}px) scale(${scale})`, opacity: 0 },
          ],
          {
            duration: 350,
            easing: 'cubic-bezier(0.2, 0, 0, 1)',
            fill: 'forwards',
          }
        );

        backdropEl.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: 350, easing: 'ease-out', fill: 'forwards' }
        );

        await flyAnim.finished;
      }
    } catch {
      // Non-fatal if animation is interrupted
    } finally {
      dismissCurrentPopup?.(activeNote.id);
      setClosing(false);
    }
  };

  // Keyboard navigation: Escape to close, trap focus within dialog
  useEffect(() => {
    if (!activeNote) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }

      if (e.key === 'Tab' && cardRef.current) {
        const focusable = cardRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeNote, closing]);

  if (!activeNote) return null;

  const content = (
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-note-popup-title"
      aria-describedby="admin-note-popup-body"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm safe-x safe-bottom touch-none"
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div
        ref={cardRef}
        style={{ transformOrigin: 'center center' }}
        className="relative w-full max-w-[420px] rounded-[24px] bg-[var(--surface)] border border-[var(--border)] shadow-ksl-lg p-5 sm:p-6 text-left flex flex-col gap-4 overflow-hidden touch-auto overscroll-contain"
      >
        {/* Header row: badge, timestamp & 44px close icon */}
        <div className="flex items-start justify-between gap-3 min-w-0">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--primary)]/15 text-[var(--link)] text-xs font-bold w-fit">
              <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Admin note</span>
            </span>
            <span className="text-xs text-[var(--muted)] truncate">
              {formatNoteDate(activeNote.created_at || new Date().toISOString())}
            </span>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleClose}
            aria-label="Close admin note"
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0 -mr-1 -mt-1 focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Title (if present) */}
        {activeNote.title ? (
          <h3
            id="admin-note-popup-title"
            className="font-display font-bold text-lg sm:text-xl text-[var(--text)] leading-snug break-words"
          >
            {activeNote.title}
          </h3>
        ) : null}

        {/* Body (line breaks preserved, strictly plain text, NEVER HTML) */}
        <div
          id="admin-note-popup-body"
          className="whitespace-pre-wrap break-words text-sm sm:text-base text-[var(--text)] leading-relaxed max-h-[50dvh] overflow-y-auto pr-1"
        >
          {activeNote.body}
        </div>

        {/* Bottom 44px action button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold text-sm sm:text-base hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer shadow-sm flex items-center justify-center"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
