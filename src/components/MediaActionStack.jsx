import { useState, useRef, useEffect, memo } from 'react';
import { CornerUpLeft, Smile, Trash2, MoreHorizontal } from 'lucide-react';
import { computeMediaButtonLayout } from '../lib/reactionHelpers';

function MediaActionStackComponent({
  renderedHeightPx = 200,
  isTouch = false,
  canDelete = false,
  onReply,
  onReact,
  onDelete,
}) {
  const [collapsedOpen, setCollapsedOpen] = useState(false);
  const menuRef = useRef(null);

  const { mode, buttonSizePx, gapPx, showReply, showReact, showDelete } =
    computeMediaButtonLayout(renderedHeightPx, isTouch, canDelete);

  useEffect(() => {
    if (!collapsedOpen) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setCollapsedOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleClickOutside);
    return () => window.removeEventListener('pointerdown', handleClickOutside);
  }, [collapsedOpen]);

  const buttonStyle = {
    width: `${buttonSizePx}px`,
    height: `${buttonSizePx}px`,
  };

  const iconClass = buttonSizePx >= 40 ? 'w-4 h-4' : 'w-3.5 h-3.5';

  if (mode === 'collapsed') {
    return (
      <div
        ref={menuRef}
        className="absolute top-2 right-2 z-20"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setCollapsedOpen((prev) => !prev);
          }}
          aria-label="Message options"
          title="More options"
          className="w-8 h-8 rounded-full bg-[var(--ksl-surface)]/90 backdrop-blur-xs border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface)] shadow-md flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)]"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {collapsedOpen ? (
          <div className="absolute right-0 top-9 w-36 bg-[var(--ksl-surface)] border border-[var(--ksl-border)] rounded-xl p-1 shadow-xl z-30 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100">
            {showReply ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedOpen(false);
                  onReply?.();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-semibold text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer text-left"
              >
                <CornerUpLeft className="w-3.5 h-3.5 text-[var(--ksl-text-muted)]" />
                <span>Reply</span>
              </button>
            ) : null}

            {showReact ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedOpen(false);
                  onReact?.();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-semibold text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer text-left"
              >
                <Smile className="w-3.5 h-3.5 text-[var(--ksl-text-muted)]" />
                <span>React</span>
              </button>
            ) : null}

            {showDelete ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedOpen(false);
                  onDelete?.();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs font-semibold text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] cursor-pointer text-left"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  // Unified sleek action pill in corner
  return (
    <div
      className={`absolute top-2 right-2 z-20 flex items-center gap-0.5 p-1 rounded-full bg-[var(--ksl-surface)]/85 backdrop-blur-md border border-[var(--ksl-border)]/80 shadow-md ${
        isTouch ? 'opacity-90' : 'opacity-0 sm:group-hover/media:opacity-100 sm:group-focus-within/media:opacity-100'
      } transition-opacity duration-150`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Reply button */}
      {showReply ? (
        <button
          type="button"
          style={buttonStyle}
          onClick={(e) => {
            e.stopPropagation();
            onReply?.();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Reply to photo"
          title="Reply"
          className="rounded-full text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)] active:scale-90"
        >
          <CornerUpLeft className={iconClass} />
        </button>
      ) : null}

      {showReply && showReact ? (
        <span className="w-px h-3.5 bg-[var(--ksl-border)]" aria-hidden="true" />
      ) : null}

      {/* Emoji reaction button */}
      {showReact ? (
        <button
          type="button"
          style={buttonStyle}
          onClick={(e) => {
            e.stopPropagation();
            onReact?.();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="React to photo"
          title="React"
          className="rounded-full text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-accent)] active:scale-90"
        >
          <Smile className={iconClass} />
        </button>
      ) : null}

      {/* Delete button (only if permitted) */}
      {showDelete ? (
        <>
          <span className="w-px h-3.5 bg-[var(--ksl-border)]" aria-hidden="true" />
          <button
            type="button"
            style={buttonStyle}
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Delete photo"
            title="Delete"
            className="rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ksl-danger-text)] active:scale-90"
          >
            <Trash2 className={iconClass} />
          </button>
        </>
      ) : null}
    </div>
  );
}

export default memo(MediaActionStackComponent);

