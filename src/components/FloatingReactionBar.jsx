import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Copy, CornerUpLeft, Trash2, Check } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';

export default function FloatingReactionBar({
  isOpen,
  onClose,
  targetRect,
  message,
  quickReactions = ['😂', '😭', '❤️', '😮'],
  myEmoji = null,
  onReact,
  onOpenMorePicker,
  onReply,
  onRequestDelete,
  canDelete = false,
}) {
  useScrollLock(isOpen);
  const [copied, setCopied] = useState(false);
  const barRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !targetRect) return null;

  // Calculate coordinates relative to viewport
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 360;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 640;

  // Measure pill width ~ 270px, height ~ 54px
  const pillWidth = 270;
  const pillHeight = 54;
  const margin = 12;

  // Center horizontally over target, clamped to viewport margins
  let left = targetRect.left + targetRect.width / 2 - pillWidth / 2;
  left = Math.max(margin, Math.min(viewportWidth - pillWidth - margin, left));

  // Position above bubble by default; if < 70px from top, place below bubble
  let isAbove = true;
  let top = targetRect.top - pillHeight - 10;
  if (top < 60) {
    isAbove = false;
    top = targetRect.bottom + 10;
  }

  // Action menu position: opposite side or under pill
  const menuTop = isAbove
    ? Math.min(viewportHeight - 160, targetRect.bottom + 10)
    : Math.min(viewportHeight - 160, top + pillHeight + 10);

  let menuLeft = targetRect.left;
  menuLeft = Math.max(margin, Math.min(viewportWidth - 200 - margin, menuLeft));

  const handleCopyText = async () => {
    if (!message?.body) return;
    try {
      await navigator.clipboard.writeText(message.body);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        onClose();
      }, 600);
    } catch {
      onClose();
    }
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reaction and message actions"
      className="fixed inset-0 z-50 flex items-center justify-center select-none"
    >
      {/* Dim backdrop / scrim */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-200 animate-in fade-in"
        onClick={onClose}
      />

      {/* Floating Reaction Pill */}
      <div
        ref={barRef}
        style={{
          position: 'fixed',
          top: `${top}px`,
          left: `${left}px`,
          width: `${pillWidth}px`,
        }}
        className="z-50 bg-[var(--ksl-surface)] border border-[var(--ksl-border)] rounded-full px-2.5 py-1.5 shadow-2xl flex items-center justify-between gap-1 animate-in zoom-in-95 duration-150 ease-out"
        onClick={(e) => e.stopPropagation()}
      >
        {quickReactions.map((emoji, idx) => {
          const isMine = myEmoji === emoji;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                onReact?.(emoji);
                onClose();
              }}
              style={{
                animationDelay: `${idx * 30}ms`,
              }}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-2xl transition-all active:scale-85 hover:scale-115 hover:bg-[var(--ksl-surface-muted)] cursor-pointer animate-in zoom-in-75 duration-200 ${
                isMine
                  ? 'bg-[var(--ksl-accent)]/15 ring-2 ring-[var(--ksl-accent)]'
                  : ''
              }`}
              title={emoji}
              aria-label={`React with ${emoji}${isMine ? ' (currently reacted, tap to remove)' : ''}`}
            >
              <span>{emoji}</span>
            </button>
          );
        })}

        {/* Plus button to open full emoji picker */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenMorePicker?.();
          }}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--ksl-surface-muted)] hover:bg-[var(--ksl-border)]/50 text-[var(--ksl-text-primary)] flex items-center justify-center transition-all active:scale-90 cursor-pointer"
          title="More reactions"
          aria-label="Open full emoji picker"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Action list below bubble (Copy, Reply, Delete) */}
      <div
        style={{
          position: 'fixed',
          top: `${menuTop}px`,
          left: `${menuLeft}px`,
          minWidth: '170px',
        }}
        className="z-50 bg-[var(--ksl-surface)] border border-[var(--ksl-border)] rounded-2xl p-1.5 shadow-2xl flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Reply Action */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onReply?.(message);
          }}
          className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer text-left"
        >
          <CornerUpLeft className="w-4 h-4 text-[var(--ksl-text-muted)]" />
          <span>Reply</span>
        </button>

        {/* Copy Text Action (for text messages) */}
        {message?.kind === 'text' && message?.body ? (
          <button
            type="button"
            onClick={handleCopyText}
            className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer text-left"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[var(--ksl-accent)]" />
                <span className="text-[var(--ksl-accent)]">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[var(--ksl-text-muted)]" />
                <span>Copy text</span>
              </>
            )}
          </button>
        ) : null}

        {/* Delete Action (if allowed) */}
        {canDelete ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestDelete?.(message);
            }}
            className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors cursor-pointer text-left"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete message</span>
          </button>
        ) : null}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(content, document.body);
  }
  return content;
}
