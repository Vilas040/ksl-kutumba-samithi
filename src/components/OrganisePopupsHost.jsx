import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Check,
  Clock,
  Loader2,
  MapPin,
  X,
} from 'lucide-react';
import { Badge, getButtonClasses } from './ui';
import { useAuth } from '../hooks/useAuth';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  emitOrganiseUpdated,
  subscribeOrganiseUpdated,
  useServerClock,
} from '../hooks/useServerClock';
import { hasRequiredRole } from '../lib/authHelpers';
import {
  buildGoogleMapsUrl,
  evaluateReminderPopup,
  formatCountdown,
  formatIstDateTime,
  formatOrganiseError,
  getPurposeLabel,
  isAttendanceWindowOpen,
  markPopupFlagSeen,
  readSeenPopupFlags,
} from '../lib/organiseHelpers';
import { supabase } from '../lib/supabase';

const REMINDER_FLAG_MAP = {
  ten_min: 'tenMin',
  zero: 'zero',
  missed: 'missed',
};

export default function OrganisePopupsHost() {
  const { session, role, user } = useAuth();
  const isMemberOrAdmin = Boolean(session && user?.id && hasRequiredRole(role, 'member'));
  const { nowMs, synced } = useServerClock({
    enabled: isMemberOrAdmin,
    intervalMs: 1000,
  });

  const [events, setEvents] = useState([]);
  const [deferredAttendanceIds, setDeferredAttendanceIds] = useState(() => new Set());
  const [seenTick, setSeenTick] = useState(0);
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [popupError, setPopupError] = useState('');
  const [activeReminder, setActiveReminder] = useState(null); // { event, kind }
  const siteOpenedAtMsRef = useRef(null);
  const isMissingRef = useRef(false);

  const loadMyPlannedEvents = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || isMissingRef.current) {
      setEvents([]);
      return;
    }
    try {
      const { data, error } = await supabase.rpc('get_my_planned_events');
      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setEvents([]);
        return;
      }
      if (Array.isArray(data)) {
        setEvents(data);
      }
    } catch {
      // Non-blocking background monitor
    }
  }, [isMemberOrAdmin]);

  useEffect(() => {
    if (!isMemberOrAdmin) {
      setEvents([]);
      setActiveReminder(null);
      siteOpenedAtMsRef.current = null;
      return undefined;
    }

    loadMyPlannedEvents();
    const unsubBus = subscribeOrganiseUpdated(loadMyPlannedEvents);

    let channel = null;
    if (supabase && typeof supabase.channel === 'function') {
      channel = supabase
        .channel(`ksl-organise-monitor-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'events' },
          () => loadMyPlannedEvents()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'event_invites' },
          () => loadMyPlannedEvents()
        )
        .subscribe();
    }

    return () => {
      unsubBus();
      if (channel && supabase && typeof supabase.removeChannel === 'function') {
        supabase.removeChannel(channel);
      }
    };
  }, [isMemberOrAdmin, user?.id, loadMyPlannedEvents]);

  // Capture server-adjusted time when the site opened once clock sync finishes
  useEffect(() => {
    if (isMemberOrAdmin && synced && siteOpenedAtMsRef.current === null) {
      siteOpenedAtMsRef.current = nowMs;
    }
  }, [isMemberOrAdmin, synced, nowMs]);

  // Pick next unseen reminder if none is currently displayed
  useEffect(() => {
    if (!isMemberOrAdmin || !synced || activeReminder || !user?.id) return;

    const openedAt = siteOpenedAtMsRef.current ?? nowMs;
    for (const ev of events) {
      const startsAtMs = Date.parse(ev.starts_at);
      if (!Number.isFinite(startsAtMs)) continue;
      const seenFlags = readSeenPopupFlags(undefined, user.id, ev.id);
      const kind = evaluateReminderPopup({
        eventId: ev.id,
        startsAtMs,
        cancelledAt: ev.cancelled_at,
        nowMs,
        siteOpenedAtMs: openedAt,
        seenFlags,
      });
      if (kind) {
        const storageFlag = REMINDER_FLAG_MAP[kind];
        if (storageFlag) {
          markPopupFlagSeen(undefined, user.id, ev.id, storageFlag);
        }
        setActiveReminder({ event: ev, kind });
        setPopupError('');
        break;
      }
    }
  }, [isMemberOrAdmin, synced, activeReminder, events, nowMs, user?.id, seenTick]);

  // Pick next unanswered attendance prompt if no reminder modal is visible
  const activeAttendanceEvent = useMemo(() => {
    if (!isMemberOrAdmin || !synced || activeReminder || !user?.id) return null;
    return (
      events.find((ev) => {
        if (ev.created_by === user.id) return false;
        if (ev.cancelled_at) return false;
        if (ev.my_rsvp !== null && ev.my_rsvp !== undefined) return false;
        if (deferredAttendanceIds.has(ev.id)) return false;
        return isAttendanceWindowOpen(ev, nowMs);
      }) || null
    );
  }, [
    isMemberOrAdmin,
    synced,
    activeReminder,
    events,
    user?.id,
    deferredAttendanceIds,
    nowMs,
  ]);

  function dismissReminder() {
    setActiveReminder(null);
    setPopupError('');
    setSeenTick((t) => t + 1);
  }

  function deferAttendance(eventId) {
    setPopupError('');
    setDeferredAttendanceIds((prev) => {
      const next = new Set(prev);
      next.add(eventId);
      return next;
    });
  }

  async function handleRespondAttendance(eventId, rsvp) {
    if (!supabase || rsvpBusy) return;
    setPopupError('');
    setRsvpBusy(true);
    try {
      const { error } = await supabase.rpc('respond_attendance', {
        p_event_id: eventId,
        p_rsvp: rsvp,
      });
      if (error) {
        setPopupError(
          formatOrganiseError(error, 'Could not save attendance right now.').message
        );
        return;
      }
      emitOrganiseUpdated();
      await loadMyPlannedEvents();
    } catch (err) {
      setPopupError(
        formatOrganiseError(err, 'Could not save attendance right now.').message
      );
    } finally {
      setRsvpBusy(false);
    }
  }

  const hasOpenPopup = Boolean(isMemberOrAdmin && (activeReminder || activeAttendanceEvent));
  useScrollLock(hasOpenPopup);

  if (!isMemberOrAdmin) return null;

  // 1. Reminder modal (10 minutes before / zero / You missed it)
  if (activeReminder) {
    const { event, kind } = activeReminder;
    const countdown = formatCountdown(event.starts_at, nowMs);
    const mapsUrl = buildGoogleMapsUrl(event.location_lat, event.location_lng);

    const headline =
      kind === 'ten_min'
        ? 'Starting in 10 minutes!'
        : kind === 'zero'
          ? "It's time! Event is starting now"
          : 'You missed it';

    const badgeText =
      kind === 'ten_min'
        ? '10-minute alert'
        : kind === 'zero'
          ? 'Starting now'
          : 'Event time passed';

    const badgeVariant =
      kind === 'missed' ? 'warn' : kind === 'zero' ? 'tealSolid' : 'saffronSolid';

    const content = (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[var(--ksl-overlay)] safe-top safe-bottom safe-x touch-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="organise-reminder-popup-title"
        onTouchMove={(e) => {
          if (e.target === e.currentTarget) e.preventDefault();
        }}
      >
        <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-sheet p-5 sm:p-6 space-y-4 touch-auto overscroll-contain">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Badge variant={badgeVariant} icon={Bell}>
                {badgeText}
              </Badge>
              <Badge variant="saffron">{getPurposeLabel(event.purpose)}</Badge>
            </div>
            <button
              type="button"
              onClick={dismissReminder}
              aria-label="Close reminder popup"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-1.5 min-w-0">
            <h2
              id="organise-reminder-popup-title"
              className="text-xl font-semibold text-[var(--ksl-text-primary)] break-words"
            >
              {headline}
            </h2>
            <p className="text-base font-bold text-[var(--ksl-accent-text)] break-words">
              {event.name}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3.5 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 text-[var(--ksl-text-primary)] font-semibold">
              <Calendar className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              <span className="break-words">{formatIstDateTime(event.starts_at)}</span>
            </div>
            {kind === 'ten_min' ? (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--ksl-border)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--ksl-text-secondary)]">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Countdown</span>
                </span>
                <span className="ksl-num font-semibold text-[var(--ksl-accent-text)]">
                  {countdown.text}
                </span>
              </div>
            ) : null}
            {event.location_name ? (
              <div className="flex items-center gap-2 pt-1 border-t border-[var(--ksl-border)] text-[var(--ksl-text-primary)]">
                <MapPin className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                <span className="break-words">{event.location_name}</span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1">
            <Link
              to={`/organise/${event.id}`}
              onClick={dismissReminder}
              className={getButtonClasses({ variant: 'secondary' })}
            >
              Open event
            </Link>
            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={getButtonClasses({ variant: 'teal' })}
              >
                Open in Google Maps
              </a>
            ) : null}
            <button
              type="button"
              onClick={dismissReminder}
              className={getButtonClasses({ variant: 'primary' })}
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
  }

  // 2. Attendance modal ("Are you coming?")
  if (activeAttendanceEvent) {
    const ev = activeAttendanceEvent;
    const content = (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[var(--ksl-overlay)] safe-top safe-bottom safe-x touch-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="organise-attendance-popup-title"
        onTouchMove={(e) => {
          if (e.target === e.currentTarget) e.preventDefault();
        }}
      >
        <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-sheet p-5 sm:p-6 space-y-4 touch-auto overscroll-contain">
          <div className="flex items-start justify-between gap-3">
            <Badge variant="saffronSolid">{getPurposeLabel(ev.purpose)}</Badge>
            <button
              type="button"
              disabled={rsvpBusy}
              onClick={() => deferAttendance(ev.id)}
              aria-label="Ask later"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-1.5 min-w-0">
            <h2
              id="organise-attendance-popup-title"
              className="text-xl font-semibold text-[var(--ksl-text-primary)] break-words"
            >
              Are you coming?
            </h2>
            <p className="text-base font-bold text-[var(--ksl-accent-text)] break-words">
              {ev.name}
            </p>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] break-words">
              {formatIstDateTime(ev.starts_at)}
              {ev.location_name ? ` • ${ev.location_name}` : ''}
            </p>
          </div>

          {popupError ? (
            <p className="text-xs font-semibold text-[var(--ksl-danger-text)] break-words" role="alert">
              {popupError}
            </p>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={rsvpBusy}
              onClick={() => handleRespondAttendance(ev.id, 'going')}
              className={getButtonClasses({ variant: 'teal' })}
            >
              {rsvpBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-5 h-5" aria-hidden="true" />
              )}
              <span>I&apos;m there</span>
            </button>

            <button
              type="button"
              disabled={rsvpBusy}
              onClick={() => handleRespondAttendance(ev.id, 'not_going')}
              className={getButtonClasses({ variant: 'danger' })}
            >
              <X className="w-5 h-5" aria-hidden="true" />
              <span>I&apos;m not there</span>
            </button>
          </div>

          <button
            type="button"
            disabled={rsvpBusy}
            onClick={() => deferAttendance(ev.id)}
            className="w-full min-h-[44px] rounded-xl text-xs font-bold text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer"
          >
            Decide later
          </button>
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
  }

  return null;
}

