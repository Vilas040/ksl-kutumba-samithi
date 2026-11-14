import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  ChevronRight,
  HandCoins,
  Loader2,
  Mail,
  Shield,
  TrendingDown,
  X,
} from 'lucide-react';
import { useAdminNotesContext } from '../context/AdminNotesContext';
import { useAuth } from '../hooks/useAuth';
import { useScrollLock } from '../hooks/useScrollLock';
import { computeDailyPairNetting } from '../lib/settleHelpers';
import { formatIstDateTime } from '../lib/organiseHelpers';
import { formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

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
  const { user } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('notifications'); // 'notifications' | 'admin_notes'
  const [unreadSnapshot, setUnreadSnapshot] = useState(() => new Set());
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifications, setNotifications] = useState({
    eventInvites: [],
    moneyReminders: [],
    saalaRequests: [],
  });

  // Touch drag-down tracking for mobile
  const touchStartYRef = useRef(0);
  const touchCurrentYRef = useRef(0);
  const sheetContentRef = useRef(null);

  // Fetch contextual user notifications when sheet opens
  const fetchNotifications = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setNotifLoading(true);

    try {
      const [eventsRes, pairRes, saalaRes] = await Promise.allSettled([
        supabase.rpc('get_my_planned_events'),
        supabase.rpc('get_my_daily_pair_entries'),
        supabase.rpc('get_saala_feed'),
      ]);

      // 1. Event Invites (events created by someone else that are not cancelled)
      let invites = [];
      if (eventsRes.status === 'fulfilled' && Array.isArray(eventsRes.value.data)) {
        invites = eventsRes.value.data
          .filter((ev) => ev.created_by !== user.id && !ev.cancelled_at)
          .slice(0, 10);
      }

      // 2. Money Owed Reminders
      let moneyReminders = [];
      if (pairRes.status === 'fulfilled' && Array.isArray(pairRes.value.data)) {
        const dailyNetting = computeDailyPairNetting(pairRes.value.data, user.id);
        if (Array.isArray(dailyNetting?.youOwe)) {
          moneyReminders = dailyNetting.youOwe.map((item) => ({
            id: `owe-${item.other_user_id}`,
            otherName: item.display_name,
            amountPaise: item.net_paise,
          }));
        }
      }

      // 3. Open Saala Requests from friends
      let saalaReqs = [];
      if (saalaRes.status === 'fulfilled' && Array.isArray(saalaRes.value.data)) {
        saalaReqs = saalaRes.value.data
          .filter((req) => req.status === 'open' && !req.is_borrower)
          .slice(0, 5);
      }

      setNotifications({
        eventInvites: invites,
        moneyReminders,
        saalaRequests: saalaReqs,
      });
    } catch {
      // Non-fatal
    } finally {
      setNotifLoading(false);
    }
  }, [user?.id]);

  // When sheet opens: snapshot unread admin notes and fetch notifications
  useEffect(() => {
    if (sheetOpen) {
      const unread = new Set(notes.filter((n) => !n.read_at).map((n) => n.id));
      setUnreadSnapshot(unread);
      markAllRead();
      fetchNotifications();
    }
  }, [sheetOpen, fetchNotifications]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );

  const totalNotifsCount =
    notifications.eventInvites.length +
    notifications.moneyReminders.length +
    notifications.saalaRequests.length;

  const handleTouchStart = (e) => {
    touchStartYRef.current = e.touches[0].clientY;
    touchCurrentYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    touchCurrentYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    const deltaY = touchCurrentYRef.current - touchStartYRef.current;
    if (deltaY > 60) {
      setSheetOpen(false);
    }
  };

  const content = (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4 safe-bottom touch-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-center-title"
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
        className="w-full sm:max-w-lg max-h-[85dvh] bg-[var(--surface)] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[var(--border)] flex flex-col overflow-hidden shadow-ksl-lg safe-x touch-auto overscroll-contain"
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
              <Bell className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="notification-center-title"
                className="text-base sm:text-lg font-bold text-[var(--text)] truncate font-display"
              >
                Notifications &amp; Notes
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            aria-label="Close notifications"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0 -mr-1"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* 2 Tabs: Notifications | Admin notes */}
        <div className="shrink-0 px-4 pt-2.5 pb-1 border-b border-[var(--border)] bg-[var(--surface)] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Notifications</span>
            {totalNotifsCount > 0 ? (
              <span
                className={`ksl-num text-[10px] px-1.5 py-0.2 rounded-full ${
                  activeTab === 'notifications'
                    ? 'bg-black/20 text-white'
                    : 'bg-[var(--surface-2)] text-[var(--text)]'
                }`}
              >
                {totalNotifsCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('admin_notes')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'admin_notes'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin notes</span>
            {sortedNotes.length > 0 ? (
              <span
                className={`ksl-num text-[10px] px-1.5 py-0.2 rounded-full ${
                  activeTab === 'admin_notes'
                    ? 'bg-black/20 text-white'
                    : 'bg-[var(--surface-2)] text-[var(--text)]'
                }`}
              >
                {sortedNotes.length}
              </span>
            ) : null}
          </button>
        </div>

        {/* Scrollable list for Active Tab */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {activeTab === 'notifications' ? (
            notifLoading ? (
              <div className="py-12 flex items-center justify-center gap-3 text-sm text-[var(--muted)]">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" />
                <span>Checking notifications...</span>
              </div>
            ) : totalNotifsCount === 0 ? (
              <div className="py-12 px-4 text-center flex flex-col items-center justify-center gap-3">
                <div className="w-12 h-12 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
                  <Bell className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-[var(--muted)]">
                  No new reminders or invites right now.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Event Invites */}
                {notifications.eventInvites.map((ev) => (
                  <button
                    key={`inv-${ev.id}`}
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      navigate(`/organise/${ev.id}`, { state: { from: '/' } });
                    }}
                    className="w-full text-left p-3.5 rounded-2xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-[var(--border)] flex items-start justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0 mt-0.5">
                        <Calendar className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text)] break-words">
                          {ev.creator_name || 'A friend'} invited you to {ev.name}
                        </p>
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          {formatIstDateTime(ev.starts_at)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0 mt-2" aria-hidden="true" />
                  </button>
                ))}

                {/* Money Owed Reminders */}
                {notifications.moneyReminders.map((rem) => (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      navigate('/settle', { state: { from: '/' } });
                    }}
                    className="w-full text-left p-3.5 rounded-2xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-[var(--border)] flex items-start justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-[var(--accent-red)]/15 text-[var(--accent-red-text)] flex items-center justify-center shrink-0 mt-0.5">
                        <TrendingDown className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text)] break-words">
                          Reminder: You owe {formatPaise(rem.amountPaise)} to {rem.otherName}
                        </p>
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          Tap to view and settle up
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0 mt-2" aria-hidden="true" />
                  </button>
                ))}

                {/* Saala Requests */}
                {notifications.saalaRequests.map((req) => (
                  <button
                    key={`saala-${req.id}`}
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      navigate(`/saala?request=${req.id}`, { state: { from: '/' } });
                    }}
                    className="w-full text-left p-3.5 rounded-2xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-[var(--border)] flex items-start justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0 mt-0.5">
                        <HandCoins className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text)] break-words">
                          {req.borrower_name || 'A friend'} asked for {formatPaise(req.amount_paise)} on Saala
                        </p>
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          Tap to view details
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0 mt-2" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )
          ) : (
            /* Admin Notes Tab */
            sortedNotes.length === 0 ? (
              <div className="py-12 px-4 text-center flex flex-col items-center justify-center gap-3">
                <div className="w-12 h-12 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
                  <Shield className="w-6 h-6" aria-hidden="true" />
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
            )
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
