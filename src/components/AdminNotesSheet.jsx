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

export default function AdminNotesSheet() {
  const { notes, sheetOpen, setSheetOpen, markAllRead } = useAdminNotesContext();
  const [unreadSnapshot, setUnreadSnapshot] = useState(() => new Set());

  // Touch drag-down tracking for mobile
  const touchStartYRef = useRef(0);
  const touchCurrentYRef = useRef(0);
  const sheetContentRef = useRef(null);

  // When sheet opens: snapshot which note IDs were unread, then call markAllRead
  useEffect(() => {
    if (sheetOpen) {
      const unread = new Set(notes.filter((n) => !n.read_at).map((n) => n.id));
      setUnreadSnapshot(unread);
      markAllRead();
    }
  }, [sheetOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useScrollLock(sheetOpen);

  // Escape key closes sheet
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setSheetOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sheetOpen, setSheetOpen]);

  if (!sheetOpen) return null;

  // Notes ordered newest first
  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );

  const handleTouchStart = (e) => {
    touchStartYRef.current = e.touches[0].clientY;
    touchCurrentYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    touchCurrentYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    const deltaY = touchCurrentYRef.current - touchStartYRef.current;
    // If dragged downward by more than 60px from the header area, close
    if (deltaY > 60) {
      setSheetOpen(false);
    }
  };

  const content = (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4 safe-bottom touch-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-notes-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setSheetOpen(false);
        }
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div
        ref={sheetContentRef}
        className="w-full sm:max-w-lg max-h-[80dvh] bg-[var(--surface)] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[var(--border)] flex flex-col overflow-hidden shadow-ksl-lg safe-x touch-auto overscroll-contain"
      >
        {/* Mobile drag handle / touch target */}
        <div
          className="shrink-0 pt-2.5 pb-1 flex justify-center sm:hidden cursor-grab active:cursor-grabbing"
          aria-hidden="true"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <span className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Sheet Header */}
        <div
          className="shrink-0 px-4 py-3 sm:px-5 border-b border-[var(--border)] flex items-center justify-between gap-3 bg-[var(--surface)]"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-notes-sheet-title"
                className="text-base sm:text-lg font-bold text-[var(--text)] truncate font-display"
              >
                Admin notes
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            aria-label="Close admin notes"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0 -mr-1"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable list */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {sortedNotes.length === 0 ? (
            <div className="py-12 px-4 text-center flex flex-col items-center justify-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
                <Mail className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[var(--muted)]">
                No notes from admin.
              </p>
            </div>
          ) : (
            sortedNotes.map((note) => {
              const isUnread = unreadSnapshot.has(note.id);
              return (
                <article
                  key={note.id}
                  className={`rounded-2xl p-4 bg-[var(--surface-2)] border transition-colors ${
                    isUnread
                      ? 'border-[var(--accent-red)]/40 shadow-sm'
                      : 'border-[var(--border)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5 mb-1.5 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      {note.title ? (
                        <h3 className="font-semibold text-sm sm:text-base text-[var(--text)] break-words font-display">
                          {note.title}
                        </h3>
                      ) : null}
                      {isUnread ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-red)]/15 text-[var(--accent-red-text)]">
                          New
                        </span>
                      ) : null}
                    </div>

                    <time
                      dateTime={note.created_at}
                      className="text-xs text-[var(--muted)] shrink-0 whitespace-nowrap ml-auto"
                    >
                      {formatNoteDate(note.created_at)}
                    </time>
                  </div>

                  <div className="whitespace-pre-wrap break-words text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {note.body}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

