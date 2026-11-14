import { Bell } from 'lucide-react';
import { useAdminNotesContext } from '../context/AdminNotesContext';

export default function AdminNotesHeaderButton() {
  const { unreadCount, setSheetOpen } = useAdminNotesContext();

  const accessibleLabel =
    unreadCount > 0
      ? unreadCount > 1
        ? `${unreadCount} unread notifications`
        : 'unread notification'
      : 'Notifications';

  return (
    <button
      type="button"
      data-admin-notes-trigger="true"
      onClick={() => setSheetOpen(true)}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      className="relative min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--ksl-accent)]"
    >
      <Bell className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span className="sr-only">{accessibleLabel}</span>

      {unreadCount > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[var(--accent-red)] ring-2 ring-[var(--surface)]"
        />
      ) : null}
    </button>
  );
}
