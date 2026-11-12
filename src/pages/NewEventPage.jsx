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
        <Link
          to="/expenses"
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Back to Expenses</span>
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-7 shadow-xs space-y-6"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDE8DC] text-[#C94F1D] text-xs font-bold">
            <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Step 1 of 2 &bull; Trip &amp; Members</span>
          </div>
          <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-extrabold text-[#231B15]">
            Add a trip or group expense
          </h1>
          <p className="text-sm text-[#5C4B3E]">
            Enter the trip name and pick everyone involved. Next, you&apos;ll add individual bills with how much each person paid.
          </p>
        </div>

        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start gap-2.5 text-sm text-[#DC2626]"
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
                className="text-sm font-bold text-[#231B15]"
              >
                Name of the trip or outing
              </label>
              <span className="text-xs text-[#7A5438]">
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
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="event-date"
              className="block text-sm font-bold text-[#231B15]"
            >
              Date
            </label>
            <input
              id="event-date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15]"
            />
          </div>
        </div>

        {/* Participant Picker */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#231B15]">
                Total members involved ({selectedIds.length} selected)
              </h2>
              <p className="text-xs text-[#7A5438]">
                Pick everyone in this trip or hangout. You are included automatically.
              </p>
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7A5438] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search members to invite"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search friends by name..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15]"
            />
          </div>

          {loadingMembers ? (
            <div className="rounded-2xl border border-[#EADFD2] p-6 flex items-center justify-center gap-2.5 text-sm text-[#5C4B3E]">
              <Loader2 className="w-4 h-4 animate-spin text-[#E86A33]" aria-hidden="true" />
              <span>Loading friends list...</span>
            </div>
          ) : membersError ? (
            <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2 text-sm text-[#DC2626]">
              <p className="font-semibold">{membersError.message}</p>
              <button
                type="button"
                onClick={loadMembers}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#231B15] text-white text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="rounded-2xl border border-[#EADFD2] p-5 text-center text-sm text-[#5C4B3E]">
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
                        ? 'bg-[#FFF7EC] border-[#E86A33]'
                        : 'bg-white border-[#EADFD2] hover:border-[#D8C7B6]'
                    } ${isCreator ? 'cursor-default' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#E86A33] border-[#E86A33] text-white'
                            : 'bg-white border-[#C8B5A2] text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="w-4 h-4" />
                      </span>
                      <Avatar
                        src={member.avatar_url}
                        name={displayName}
                        sizeClass="w-9 h-9 text-xs"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#231B15] truncate">
                          {displayName}
                          {isCreator ? ' (You)' : ''}
                        </p>
                        <p className="text-[11px] text-[#7A5438] inline-flex items-center gap-1">
                          <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            {isCreator ? 'Creator' : formatRoleLabel(member.role)}
                          </span>
                        </p>
                      </div>
                    </div>

                    {isCreator ? (
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#E5ECFA] text-[#2B54A3] shrink-0">
                        Required
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <Link
            to="/expenses"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-[#231B15] font-semibold text-sm inline-flex items-center justify-center"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={submitting || loadingMembers}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Starting trip...</span>
              </>
            ) : (
              <span>Next: Add individual expenses</span>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}

