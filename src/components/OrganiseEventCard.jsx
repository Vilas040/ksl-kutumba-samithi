import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  IndianRupee,
  Loader2,
  Lock,
  MapPin,
  Receipt,
  Users,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import { Badge, Card, getButtonClasses } from './ui';
import { emitOrganiseUpdated } from '../hooks/useServerClock';
import {
  buildGoogleMapsUrl,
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

export default function OrganiseEventCard({
  event,
  currentUserId,
  nowMs,
  onUpdated,
}) {
  const navigate = useNavigate();
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [splitBusy, setSplitBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const isCreator = Boolean(event?.created_by && currentUserId === event.created_by);
  const eventState = getPlannedEventState(event, nowMs);
  const badgeCfg = STATE_BADGE_CONFIG[eventState] || STATE_BADGE_CONFIG.upcoming;
  const countdown = formatCountdown(event.starts_at, nowMs);
  const attendanceStatus =
    !isCreator && eventState !== 'cancelled'
      ? getAttendanceWindowStatus(event, nowMs)
      : 'unavailable';
  const showAttendanceControls = attendanceStatus === 'open';
  const showLockedAttendance = attendanceStatus === 'before_window';

  const mapsUrl = buildGoogleMapsUrl(event.location_lat, event.location_lng);
  const hasExpensesTab = Boolean(event.expense_event_id);
  const canOpenExpenses =
    hasExpensesTab && (isCreator || Boolean(event.is_expense_participant));

  async function handleRsvp(answer) {
    if (!supabase || rsvpBusy) return;
    setActionError('');
    setRsvpBusy(true);
    try {
      const { error } = await supabase.rpc('respond_attendance', {
        p_event_id: event.id,
        p_rsvp: answer,
      });
      if (error) {
        setActionError(
          formatOrganiseError(error, 'Could not save attendance.').message
        );
        return;
      }
      emitOrganiseUpdated();
      onUpdated?.();
    } catch (err) {
      setActionError(
        formatOrganiseError(err, 'Could not save attendance.').message
      );
    } finally {
      setRsvpBusy(false);
    }
  }

  async function handleCreateExpensesTab() {
    if (!supabase || splitBusy) return;
    setActionError('');
    setSplitBusy(true);
    try {
      const { error } = await supabase.rpc('create_expense_tab_for_event', {
        p_event_id: event.id,
      });
      if (error) {
        setActionError(
          formatOrganiseError(error, 'Could not create expenses tab.').message
        );
        return;
      }
      emitOrganiseUpdated();
      onUpdated?.();
    } catch (err) {
      setActionError(
        formatOrganiseError(err, 'Could not create expenses tab.').message
      );
    } finally {
      setSplitBusy(false);
    }
  }

  return (
    <Card
      variant="default"
      padding="p-4 sm:p-5"
      className="flex flex-col justify-between gap-4 min-w-0"
    >
      <div className="space-y-3 min-w-0">
        {/* Top row: Purpose + State */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <Badge variant="saffron">{getPurposeLabel(event.purpose)}</Badge>
            <Badge variant={badgeCfg.variant}>{badgeCfg.label}</Badge>
          </div>
          <Link
            to={`/organise/${event.id}`}
            className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1 text-xs font-semibold text-[var(--ksl-accent-text)] hover:bg-[var(--ksl-accent-soft)] transition-colors shrink-0"
          >
            <span>Details</span>
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </Link>
        </div>

        {/* Title & Host */}
        <div className="space-y-1.5 min-w-0">
          <Link
            to={`/organise/${event.id}`}
            className="min-h-[44px] inline-flex items-center py-1 text-lg font-semibold text-[var(--ksl-text-primary)] hover:text-[var(--ksl-accent-text)] leading-snug break-words transition-colors"
          >
            {event.name}
          </Link>
          <div className="flex items-center gap-2 min-w-0 text-xs text-[var(--ksl-text-secondary)]">
            <Avatar
              src={event.creator_avatar_url}
              name={event.creator_name}
              sizeClass="w-6 h-6 text-[10px]"
            />
            <span className="truncate">
              Organised by{' '}
              <strong className="text-[var(--ksl-text-primary)]">
                {isCreator ? 'You' : event.creator_name || 'KSL Friend'}
              </strong>
            </span>
          </div>
        </div>

        {/* Date / Time in IST & Live Countdown */}
        <div className="space-y-2 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--ksl-text-primary)] min-w-0">
            <Calendar
              className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0"
              aria-hidden="true"
            />
            <span className="break-words">{formatIstDateTime(event.starts_at)}</span>
          </div>

          {eventState !== 'cancelled' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--ksl-border)]">
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ksl-text-secondary)]">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{countdown.isZeroOrPast ? 'Started' : 'Starts in'}</span>
              </span>
              <span
                className="ksl-num text-sm font-semibold text-[var(--ksl-accent-text)]"
                aria-label={`Countdown ${countdown.text}`}
              >
                {countdown.text}
              </span>
            </div>
          ) : null}
        </div>

        {/* Optional Location */}
        {event.location_name || mapsUrl ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[var(--ksl-text-primary)] font-semibold min-w-0">
              <MapPin
                className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0"
                aria-hidden="true"
              />
              <span className="break-words">{event.location_name || 'Pinned location'}</span>
            </span>

            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1 text-xs font-semibold text-[var(--ksl-accent-text)] hover:bg-[var(--ksl-accent-soft)] transition-colors shrink-0"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : null}

        {/* Attendance Summary */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ksl-text-secondary)] ksl-num">
          <span className="inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{Number(event.total_invited || 0) + 1} total</span>
          </span>
          <span>&bull;</span>
          <span className="text-[var(--ksl-accent-text)] font-bold">
            {Number(event.going_count || 0) + 1} There
          </span>
          <span>&bull;</span>
          <span>{Number(event.not_going_count || 0)} Not there</span>
          <span>&bull;</span>
          <span>{Number(event.no_answer_count || 0)} No answer</span>
        </div>

        {actionError ? (
          <p className="text-xs font-semibold text-[var(--ksl-danger-text)] break-words" role="alert">
            {actionError}
          </p>
        ) : null}
      </div>

      {/* Interactive Actions */}
      <div className="pt-3 border-t border-[var(--ksl-border)] flex flex-wrap items-center gap-2">
        {showAttendanceControls ? (
          <>
            <button
              type="button"
              disabled={rsvpBusy}
              onClick={() => handleRsvp('going')}
              className={getButtonClasses({
                variant: event.my_rsvp === 'going' ? 'teal' : 'secondary',
                size: 'sm',
              })}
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
              onClick={() => handleRsvp('not_going')}
              className={getButtonClasses({
                variant: event.my_rsvp === 'not_going' ? 'danger' : 'secondary',
                size: 'sm',
              })}
            >
              <X className="w-5 h-5" aria-hidden="true" />
              <span>I&apos;m not there</span>
            </button>
          </>
        ) : null}

        {showLockedAttendance ? (
          <div className="w-full space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled
                aria-label="I'm there (opens 30 minutes prior to the event time)"
                className={getButtonClasses({
                  variant: 'secondary',
                  size: 'sm',
                })}
              >
                <Lock className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>I&apos;m there</span>
              </button>

              <button
                type="button"
                disabled
                aria-label="I'm not there (opens 30 minutes prior to the event time)"
                className={getButtonClasses({
                  variant: 'secondary',
                  size: 'sm',
                })}
              >
                <X className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>I&apos;m not there</span>
              </button>
            </div>
            <p className="text-xs font-semibold text-[var(--ksl-text-secondary)] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0 text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>Opens 30 mins prior to the event time</span>
            </p>
          </div>
        ) : null}

        {isCreator && eventState !== 'cancelled' && !hasExpensesTab ? (
          <button
            type="button"
            disabled={splitBusy}
            onClick={handleCreateExpensesTab}
            className={getButtonClasses({ variant: 'primary', size: 'sm' })}
          >
            {splitBusy ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : (
              <IndianRupee className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate max-w-[14rem]">
              Split {event.name} expenses
            </span>
          </button>
        ) : null}

        {canOpenExpenses ? (
          <button
            type="button"
            onClick={() => navigate(`/expenses/${event.expense_event_id}`)}
            className={getButtonClasses({ variant: 'teal', size: 'sm' })}
          >
            <Receipt className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Open expenses</span>
          </button>
        ) : null}
      </div>
    </Card>
  );
}

