import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  Clock,
  Edit3,
  ExternalLink,
  IndianRupee,
  Loader2,
  Lock,
  MapPin,
  Receipt,
  Users,
  X,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import LocationPickerMap from '../components/LocationPickerMap';
import OrganiseEventSheet from '../components/OrganiseEventSheet';
import {
  Badge,
  Card,
  CardListSkeleton,
  SubPageHeader,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import {
  emitOrganiseUpdated,
  subscribeOrganiseUpdated,
  useServerClock,
} from '../hooks/useServerClock';
import {
  buildGoogleMapsUrl,
  canEditPlannedEvent,
  formatCountdown,
  formatIstDateTime,
  formatOrganiseError,
  getAttendanceWindowStatus,
  getPlannedEventState,
  getPurposeLabel,
} from '../lib/organiseHelpers';
import { supabase } from '../lib/supabase';

const STATE_BADGE_CONFIG = {
  upcoming: { variant: 'info', label: 'Upcoming' },
  today: { variant: 'saffronSolid', label: 'Today' },
  past: { variant: 'neutral', label: 'Past' },
  cancelled: { variant: 'danger', label: 'Cancelled' },
};

function AttendanceGroupCard({
  title,
  badgeVariant,
  members,
  emptyText,
  nameColorClass = 'text-[var(--ksl-text-primary)]',
}) {
  return (
    <Card variant="default" padding="p-4" className="space-y-3 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)]">{title}</h3>
        <Badge variant={badgeVariant} className="ksl-num">
          {members.length}
        </Badge>
      </div>

      {members.length === 0 ? (
        <p className="text-xs text-[var(--ksl-text-secondary)] py-2">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {members.map((m) => (
            <li
              key={m.user_id}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] min-w-0"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={m.avatar_url}
                  name={m.display_name}
                  sizeClass="w-8 h-8 text-xs"
                />
                <span className={`text-sm font-bold truncate ${nameColorClass}`}>
                  {m.display_name}
                  {m.isSelf ? ' (You)' : ''}
                </span>
              </div>
              {m.isCreator ? <Badge variant="saffron">Host</Badge> : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function OrganiseEventDetailPage() {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { nowMs } = useServerClock({ enabled: true, intervalMs: 1000 });

  const [event, setEvent] = useState(null);
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [splitBusy, setSplitBusy] = useState(false);

  const loadDetail = useCallback(
    async ({ silent = false } = {}) => {
      if (!supabase || !eventId) {
        setLoadError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
        setLoading(false);
        return;
      }

      if (!silent) {
        setLoading(true);
      }
      setLoadError(null);
      setActionError(null);

      try {
        const { data, error } = await supabase.rpc('get_planned_event_detail', {
          p_event_id: eventId,
        });

        if (error || !data?.event) {
          setLoadError(
            formatOrganiseError(
              error,
              'Event not found or you were not invited to this event.'
            )
          );
          setEvent(null);
          return;
        }

        setEvent(data.event);
        setInvites(Array.isArray(data.invites) ? data.invites : []);
      } catch (err) {
        setLoadError(
          formatOrganiseError(
            err,
            'Could not load event details right now.'
          )
        );
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [eventId]
  );

  useEffect(() => {
    loadDetail();
    return subscribeOrganiseUpdated(() => loadDetail({ silent: true }));
  }, [loadDetail]);

  const isCreator = Boolean(event?.created_by && user?.id === event.created_by);
  const eventState = getPlannedEventState(event, nowMs);
  const badgeCfg = STATE_BADGE_CONFIG[eventState] || STATE_BADGE_CONFIG.upcoming;
  const canEdit = canEditPlannedEvent(event, user?.id, nowMs);
  const canCancel = Boolean(isCreator && event && !event.cancelled_at);
  const countdown = formatCountdown(event?.starts_at, nowMs);
  const mapsUrl = buildGoogleMapsUrl(event?.location_lat, event?.location_lng);
  const hasExpensesTab = Boolean(event?.expense_event_id);
  const canOpenExpenses =
    hasExpensesTab && (isCreator || Boolean(event?.is_expense_participant));

  const myInvite = useMemo(
    () => invites.find((i) => i.user_id === user?.id) || null,
    [invites, user?.id]
  );

  const attendanceStatus =
    event && !isCreator && myInvite && !event.cancelled_at
      ? getAttendanceWindowStatus(event, nowMs)
      : 'unavailable';
  const showAttendanceControls = attendanceStatus === 'open';
  const showLockedAttendance = attendanceStatus === 'before_window';

  const attendanceGroups = useMemo(() => {
    if (!event) return { going: [], notGoing: [], noAnswer: [] };

    const hostEntry = {
      user_id: event.created_by,
      display_name: event.creator_name || 'KSL Friend',
      avatar_url: event.creator_avatar_url,
      isCreator: true,
      isSelf: event.created_by === user?.id,
    };

    const going = [hostEntry];
    const notGoing = [];
    const noAnswer = [];

    for (const inv of invites) {
      const entry = {
        ...inv,
        isCreator: false,
        isSelf: inv.user_id === user?.id,
      };
      if (inv.rsvp === 'going') going.push(entry);
      else if (inv.rsvp === 'not_going') notGoing.push(entry);
      else noAnswer.push(entry);
    }

    return { going, notGoing, noAnswer };
  }, [event, invites, user?.id]);

  async function handleRespondAttendance(answer) {
    if (!supabase || rsvpBusy || !event) return;
    setActionError(null);
    setRsvpBusy(true);
    try {
      const { error } = await supabase.rpc('respond_attendance', {
        p_event_id: event.id,
        p_rsvp: answer,
      });
      if (error) {
        setActionError(
          formatOrganiseError(error, 'Could not update your answer.')
        );
        return;
      }
      emitOrganiseUpdated();
      await loadDetail({ silent: true });
    } catch (err) {
      setActionError(
        formatOrganiseError(err, 'Could not update your answer.')
      );
    } finally {
      setRsvpBusy(false);
    }
  }

  async function handleConfirmCancel() {
    if (!supabase || cancelling || !event) return;
    setActionError(null);
    setCancelling(true);
    try {
      const { error } = await supabase.rpc('cancel_planned_event', {
        p_event_id: event.id,
      });
      if (error) {
        setActionError(
          formatOrganiseError(error, 'Could not cancel this event.')
        );
        setCancelDialogOpen(false);
        return;
      }
      setCancelDialogOpen(false);
      emitOrganiseUpdated();
      await loadDetail({ silent: true });
    } catch (err) {
      setActionError(
        formatOrganiseError(err, 'Could not cancel this event.')
      );
      setCancelDialogOpen(false);
    } finally {
      setCancelling(false);
    }
  }

  async function handleSplitExpenses() {
    if (!supabase || splitBusy || !event) return;
    setActionError(null);
    setSplitBusy(true);
    try {
      const { error } = await supabase.rpc('create_expense_tab_for_event', {
        p_event_id: event.id,
      });
      if (error) {
        setActionError(
          formatOrganiseError(error, 'Could not start expense splitting.')
        );
        return;
      }
      emitOrganiseUpdated();
      await loadDetail({ silent: true });
    } catch (err) {
      setActionError(
        formatOrganiseError(err, 'Could not start expense splitting.')
      );
    } finally {
      setSplitBusy(false);
    }
  }

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="space-y-4">
        <span className="sr-only">Loading event details...</span>
        <CardListSkeleton count={3} />
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <section className="max-w-xl mx-auto space-y-4">
        <Link to="/organise" className={getButtonClasses({ variant: 'secondary', size: 'sm' })}>
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Back to Organise</span>
        </Link>

        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-6 space-y-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold text-base break-words">
                {loadError?.message || 'Event not found.'}
              </p>
              {loadError?.code ? (
                <p className="text-[11px] opacity-80">Code: {loadError.code}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDetail()}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {/* Top Bar */}
      <SubPageHeader
        title={event?.name || 'Planned event'}
        fallbackPath="/organise"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
              >
                <Edit3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Edit</span>
              </button>
            ) : null}

            {canCancel ? (
              <button
                type="button"
                onClick={() => setCancelDialogOpen(true)}
                className={getButtonClasses({ variant: 'danger', size: 'sm' })}
              >
                <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            ) : null}
          </div>
        }
      />

      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-semibold break-words">{actionError.message}</p>
        </div>
      ) : null}

      {/* Header Summary Card */}
      <Card variant="elevated" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="saffron">{getPurposeLabel(event.purpose)}</Badge>
          <Badge variant={badgeCfg.variant}>{badgeCfg.label}</Badge>
          <Badge variant="neutral" icon={Users}>
            {event.invite_scope === 'selected' ? 'Selected friends' : 'All members'}
          </Badge>
        </div>

        <div className="space-y-2 min-w-0">
          <h1 className="text-[clamp(1.4rem,4vw,2rem)] font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
            {event.name}
          </h1>
          <div className="flex items-center gap-2 text-sm text-[var(--ksl-text-secondary)]">
            <Avatar
              src={event.creator_avatar_url}
              name={event.creator_name}
              sizeClass="w-7 h-7 text-xs"
            />
            <span>
              Hosted by{' '}
              <strong className="text-[var(--ksl-text-primary)]">
                {isCreator ? 'You' : event.creator_name || 'KSL Friend'}
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              Date &amp; time (IST)
            </p>
            <p className="text-sm font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              <span className="break-words">{formatIstDateTime(event.starts_at)}</span>
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              {eventState === 'cancelled'
                ? 'Status'
                : countdown.isZeroOrPast
                  ? 'Countdown'
                  : 'Starts in'}
            </p>
            <p className="text-base font-semibold text-[var(--ksl-accent-text)] ksl-num inline-flex items-center gap-2">
              <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {eventState === 'cancelled' ? 'Cancelled' : countdown.text}
              </span>
            </p>
          </div>
        </div>

        {event.notes ? (
          <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-bg)] p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              Notes
            </p>
            <p className="text-sm text-[var(--ksl-text-primary)] whitespace-pre-wrap break-words">
              {event.notes}
            </p>
          </div>
        ) : null}

        {/* Attendance switcher (window open -> can change answer until end of IST day) */}
        {showAttendanceControls ? (
          <div className="rounded-2xl border border-[var(--ksl-accent)] bg-[var(--ksl-accent-soft)]/50 p-4 space-y-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[var(--ksl-text-primary)]">
                Are you coming?
              </p>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                You can update your answer until the end of today (IST).
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={rsvpBusy}
                onClick={() => handleRespondAttendance('going')}
                className={getButtonClasses({
                  variant: myInvite.rsvp === 'going' ? 'teal' : 'secondary',
                })}
              >
                {rsvpBusy ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="w-5 h-5" aria-hidden="true" />
                )}
                <span>I&apos;m coming</span>
              </button>

              <button
                type="button"
                disabled={rsvpBusy}
                onClick={() => handleRespondAttendance('not_going')}
                className={getButtonClasses({
                  variant: myInvite.rsvp === 'not_going' ? 'danger' : 'secondary',
                })}
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>I can&apos;t</span>
              </button>
            </div>
          </div>
        ) : null}

        {showLockedAttendance ? (
          <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] p-4 space-y-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[var(--ksl-text-primary)]">
                Are you coming?
              </p>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Attendance opens today. You&apos;ll be able to respond until the end of the day (IST).
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled
                aria-label="I'm coming"
                className={getButtonClasses({ variant: 'secondary' })}
              >
                <Lock className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>I&apos;m coming</span>
              </button>

              <button
                type="button"
                disabled
                aria-label="I can't"
                className={getButtonClasses({ variant: 'secondary' })}
              >
                <X className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>I can&apos;t</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Split Expenses / Open Expenses Action */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {isCreator && eventState !== 'cancelled' && !hasExpensesTab ? (
            <button
              type="button"
              disabled={splitBusy}
              onClick={handleSplitExpenses}
              className={getButtonClasses({ variant: 'primary' })}
            >
              {splitBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <IndianRupee className="w-5 h-5 shrink-0" aria-hidden="true" />
              )}
              <span>Split {event.name} expenses</span>
            </button>
          ) : null}

          {canOpenExpenses ? (
            <button
              type="button"
              onClick={() => navigate(`/expenses/${event.expense_event_id}`)}
              className={getButtonClasses({ variant: 'teal' })}
            >
              <Receipt className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Open expenses</span>
            </button>
          ) : null}
        </div>
      </Card>

      {/* Optional Location Map + Google Maps Link */}
      {event.location_name || mapsUrl ? (
        <Card variant="default" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--ksl-text-primary)] break-words">
                {event.location_name || 'Event location'}
              </h2>
            </div>

            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={getButtonClasses({ variant: 'teal', size: 'sm' })}
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-5 h-5 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {mapsUrl ? (
            <LocationPickerMap
              readOnly
              locationName={event.location_name || ''}
              lat={event.location_lat}
              lng={event.location_lng}
              heightClass="h-52 sm:h-64"
            />
          ) : null}
        </Card>
      ) : null}

      {/* Attendance Breakdown: Who are coming / Who are not / No answer */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ksl-text-primary)]">
          Attendance
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <AttendanceGroupCard
            title="Who are coming"
            badgeVariant="teal"
            nameColorClass="text-[var(--ksl-accent-green-text)]"
            members={attendanceGroups.going}
            emptyText="Nobody confirmed yet."
          />
          <AttendanceGroupCard
            title="Who are not"
            badgeVariant="danger"
            nameColorClass="text-[var(--ksl-accent-red-text)]"
            members={attendanceGroups.notGoing}
            emptyText="Nobody opted out."
          />
          <AttendanceGroupCard
            title="No answer"
            badgeVariant="neutral"
            nameColorClass="text-[var(--ksl-text-primary)]"
            members={attendanceGroups.noAnswer}
            emptyText="Everyone has answered."
          />
        </div>
      </div>

      <OrganiseEventSheet
        open={editOpen}
        initialEvent={event}
        initialInvitedIds={invites.map((i) => i.user_id)}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          loadDetail({ silent: true });
        }}
      />

      <ConfirmDialog
        open={cancelDialogOpen}
        title="Cancel this event?"
        message={`All invited friends will see "${event.name}" as cancelled, and attendance/countdown reminders will stop.`}
        confirmLabel="Cancel event"
        cancelLabel="Keep event"
        destructive
        busy={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => {
          if (!cancelling) setCancelDialogOpen(false);
        }}
      />
    </section>
  );
}

