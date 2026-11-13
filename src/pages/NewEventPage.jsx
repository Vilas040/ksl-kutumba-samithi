import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarPlus,
  Check,
  Loader2,
  Search,
  Shield,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import {
  Badge,
  Card,
  CONTROL_INPUT_CLASSES,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';
import {
  MAX_EVENT_NAME_LENGTH,
  formatEventError,
  todayIsoDateIndia,
} from '../lib/eventHelpers';
import { supabase } from '../lib/supabase';

export default function NewEventPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState(todayIsoDateIndia);
  const [search, setSearch] = useState('');

  const [members, setMembers] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() =>
    user?.id ? [user.id] : []
  );

  const [loadingMembers, setLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const loadMembers = useCallback(async () => {
    if (!supabase) {
      setMembersError({
        message: 'App is not connected right now.',
        code: 'NO_CLIENT',
      });
      setLoadingMembers(false);
      return;
    }

    setLoadingMembers(true);
    setMembersError(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url, role')
        .in('role', ['member', 'admin'])
        .eq('is_blocked', false)
        .order('display_name', { ascending: true });

      if (error) {
        setMembersError(
          formatEventError(error, 'Could not load KSL members list.')
        );
        return;
      }

      setMembers(Array.isArray(data) ? data : []);
      if (user?.id) {
        setSelectedIds((prev) =>
          prev.includes(user.id) ? prev : [user.id, ...prev]
        );
      }
    } catch (err) {
      setMembersError(
        formatEventError(
          err,
          'Could not load KSL members list. Check your connection.'
        )
      );
    } finally {
      setLoadingMembers(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = members.filter((m) => {
      if (!q) return true;
      const display = String(m.display_name || 'KSL Friend').toLowerCase();
      return display.includes(q);
    });

    // Put creator ("You") first for clarity
    return [...list].sort((a, b) => {
      if (a.id === user?.id) return -1;
      if (b.id === user?.id) return 1;
      return String(a.display_name || '').localeCompare(
        String(b.display_name || '')
      );
    });
  }, [members, search, user?.id]);

  function toggleMember(memberId) {
    if (memberId === user?.id) return; // creator always stays included
    setSelectedIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError({ message: 'Give your event a name.', code: 'NAME_REQ' });
      return;
    }
    if (trimmedName.length > MAX_EVENT_NAME_LENGTH) {
      setSubmitError({
        message: `Event name must be ${MAX_EVENT_NAME_LENGTH} characters or less.`,
        code: 'NAME_LEN',
      });
      return;
    }
    if (!eventDate) {
      setSubmitError({ message: 'Pick an event date.', code: 'DATE_REQ' });
      return;
    }
    if (!supabase || !user?.id) {
      setSubmitError({ message: 'Session unavailable. Please refresh.', code: 'NO_AUTH' });
      return;
    }

    setSubmitting(true);
    try {
      const { data: created, error: createErr } = await supabase
        .from('events')
        .insert({
          name: trimmedName,
          event_date: eventDate,
          created_by: user.id,
        })
        .select('id')
        .single();

      if (createErr || !created?.id) {
        setSubmitError(
          formatEventError(createErr, 'Could not create the event right now.')
        );
        return;
      }

      const extraParticipantIds = selectedIds.filter((id) => id && id !== user.id);
      if (extraParticipantIds.length > 0) {
        const rows = extraParticipantIds.map((uid) => ({
          event_id: created.id,
          user_id: uid,
        }));
        const { error: partErr } = await supabase
          .from('event_participants')
          .insert(rows);

        if (partErr) {
          setSubmitError(
            formatEventError(
              partErr,
              'Trip created, but some friends could not be added.'
            )
          );
          navigate(`/expenses/${created.id}?add=1`, { replace: true });
          return;
        }
      }

      navigate(`/expenses/${created.id}?add=1`, { replace: true });
    } catch (err) {
      setSubmitError(
        formatEventError(err, 'Could not start this trip right now.')
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link to="/expenses" className={getButtonClasses({ variant: 'secondary', size: 'sm' })}>
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Back to Expenses</span>
        </Link>
      </div>

      <Card as="form" onSubmit={handleSubmit} noValidate variant="elevated" padding="p-5 sm:p-7" className="space-y-6">
        <div className="space-y-2">
          <Badge variant="saffron" icon={CalendarPlus}>
            Step 1 of 2 &bull; Trip &amp; Members
          </Badge>
          <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-semibold text-[var(--ksl-text-primary)]">
            Add a trip or group expense
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)]">
            Enter the trip name and pick everyone involved. Next, you&apos;ll add individual bills with how much each person paid.
          </p>
        </div>

        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold break-words">{submitError.message}</p>
              {submitError.code ? (
                <p className="text-[11px] opacity-80">Code: {submitError.code}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="event-name"
                className="text-sm font-bold text-[var(--ksl-text-primary)]"
              >
                Name of the trip or outing
              </label>
              <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
                {name.length}/{MAX_EVENT_NAME_LENGTH}
              </span>
            </div>
            <input
              id="event-name"
              type="text"
              maxLength={MAX_EVENT_NAME_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Gokarna Trip or Sunday Breakfast"
              required
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="event-date"
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Date
            </label>
            <input
              id="event-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              required
              className={CONTROL_INPUT_CLASSES}
            />
          </div>
        </div>

        {/* Participant Picker */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--ksl-text-primary)] ksl-num">
                Total members involved ({selectedIds.length} selected)
              </h2>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Pick everyone in this trip or hangout. You are included automatically.
              </p>
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search members to invite"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search friends by name..."
              className={`${CONTROL_INPUT_CLASSES} pl-10`}
            />
          </div>

          {loadingMembers ? (
            <div className="rounded-2xl border border-[var(--ksl-border)] p-6 flex items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>Loading friends list...</span>
            </div>
          ) : membersError ? (
            <div className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 space-y-2 text-sm text-[var(--ksl-danger-text)]">
              <p className="font-semibold">{membersError.message}</p>
              <button
                type="button"
                onClick={loadMembers}
                className={getButtonClasses({ variant: 'danger', size: 'sm' })}
              >
                Retry
              </button>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="rounded-2xl border border-[var(--ksl-border)] p-5 text-center text-sm text-[var(--ksl-text-secondary)]">
              No friends matched "{search}".
            </div>
          ) : (
            <div className="space-y-2 max-h-[40dvh] overflow-y-auto pr-0.5">
              {filteredMembers.map((member) => {
                const isCreator = member.id === user?.id;
                const checked = isCreator || selectedIds.includes(member.id);
                const displayName = member.display_name?.trim() || 'KSL Friend';

                return (
                  <button
                    key={member.id}
                    type="button"
                    disabled={isCreator}
                    onClick={() => toggleMember(member.id)}
                    className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors ${
                      checked
                        ? 'bg-[var(--ksl-accent-soft)]/60 border-[var(--ksl-accent)]'
                        : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] hover:border-[var(--ksl-border-strong)]'
                    } ${isCreator ? 'cursor-default' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                            : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="w-5 h-5" />
                      </span>
                      <Avatar
                        src={member.avatar_url}
                        name={displayName}
                        sizeClass="w-9 h-9 text-xs"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[var(--ksl-text-primary)] truncate">
                          {displayName}
                          {isCreator ? ' (You)' : ''}
                        </p>
                        <p className="text-[11px] text-[var(--ksl-text-secondary)] inline-flex items-center gap-1">
                          <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            {isCreator ? 'Creator' : formatRoleLabel(member.role)}
                          </span>
                        </p>
                      </div>
                    </div>

                    {isCreator ? <Badge variant="info">Required</Badge> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <Link to="/expenses" className={getButtonClasses({ variant: 'secondary' })}>
            Cancel
          </Link>

          <button
            type="submit"
            disabled={submitting || loadingMembers}
            className={getButtonClasses({ variant: 'primary' })}
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Starting trip...</span>
              </>
            ) : (
              <span>Next: Add individual expenses</span>
            )}
          </button>
        </div>
      </Card>
    </section>
  );
}
