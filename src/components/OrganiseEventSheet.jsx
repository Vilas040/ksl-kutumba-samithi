import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Search,
  Users,
} from 'lucide-react';
import Avatar from './Avatar';
import LocationPickerMap from './LocationPickerMap';
import {
  Badge,
  CONTROL_INPUT_CLASSES,
  SheetModal,
  getButtonClasses,
} from './ui';
import { emitOrganiseUpdated } from '../hooks/useServerClock';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';
import { MAX_EVENT_NAME_LENGTH, todayIsoDateIndia } from '../lib/eventHelpers';
import {
  EVENT_PURPOSES,
  MAX_PLANNED_EVENT_NOTES_LENGTH,
  buildIstTimestamp,
  formatOrganiseError,
  splitIsoToIstInputs,
} from '../lib/organiseHelpers';
import { supabase } from '../lib/supabase';

const EMPTY_IDS = [];

export default function OrganiseEventSheet({
  open,
  initialEvent = null,
  initialInvitedIds = EMPTY_IDS,
  onClose,
  onSaved,
}) {
  const { user } = useAuth();
  const isEditing = Boolean(initialEvent?.id);
  const wasOpenRef = useRef(false);

  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('hangout');
  const [dateStr, setDateStr] = useState(todayIsoDateIndia);
  const [timeStr, setTimeStr] = useState('19:00');
  const [inviteScope, setInviteScope] = useState('all'); // 'all' | 'selected'
  const [selectedIds, setSelectedIds] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [notes, setNotes] = useState('');

  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [locationName, setLocationName] = useState('');
  const [locationLat, setLocationLat] = useState(null);
  const [locationLng, setLocationLng] = useState(null);

  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersError, setMembersError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const loadMembers = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setLoadingMembers(true);
    setMembersError(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url, role')
        .in('role', ['member', 'admin'])
        .eq('is_blocked', false)
        .neq('id', user.id)
        .order('display_name', { ascending: true });

      if (error) {
        setMembersError(formatOrganiseError(error, 'Could not load members.'));
        return;
      }
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      setMembersError(formatOrganiseError(err, 'Could not load members.'));
    } finally {
      setLoadingMembers(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const openedNow = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (!openedNow) return;

    setSubmitError(null);
    setMemberSearch('');

    if (initialEvent) {
      const istParts = splitIsoToIstInputs(initialEvent.starts_at);
      setName(initialEvent.name || '');
      setPurpose(initialEvent.purpose || 'hangout');
      setDateStr(istParts.dateStr || todayIsoDateIndia());
      setTimeStr(istParts.timeStr || '19:00');
      setInviteScope(initialEvent.invite_scope === 'selected' ? 'selected' : 'all');
      setSelectedIds(Array.isArray(initialInvitedIds) ? initialInvitedIds : []);
      setNotes(initialEvent.notes || '');
      const hasLoc =
        Boolean(initialEvent.location_name) ||
        (initialEvent.location_lat != null && initialEvent.location_lng != null);
      setShowLocationPicker(hasLoc);
      setLocationName(initialEvent.location_name || '');
      setLocationLat(initialEvent.location_lat ?? null);
      setLocationLng(initialEvent.location_lng ?? null);
    } else {
      setName('');
      setPurpose('hangout');
      setDateStr(todayIsoDateIndia());
      setTimeStr('19:00');
      setInviteScope('all');
      setSelectedIds([]);
      setNotes('');
      setShowLocationPicker(false);
      setLocationName('');
      setLocationLat(null);
      setLocationLng(null);
    }

    loadMembers();
  }, [open, initialEvent, initialInvitedIds, loadMembers]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      String(m.display_name || 'KSL Friend').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  function toggleInvite(uid) {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError({ message: 'Give your event a title.', code: 'TITLE_REQ' });
      return;
    }
    if (trimmedName.length > MAX_EVENT_NAME_LENGTH) {
      setSubmitError({
        message: `Title must be ${MAX_EVENT_NAME_LENGTH} characters or less.`,
        code: 'TITLE_LEN',
      });
      return;
    }

    const startsAtIso = buildIstTimestamp(dateStr, timeStr);
    if (!startsAtIso) {
      setSubmitError({
        message: 'Pick a valid event date and time.',
        code: 'TIME_REQ',
      });
      return;
    }

    if (inviteScope === 'selected' && selectedIds.length === 0) {
      setSubmitError({
        message: 'Pick at least one friend to invite, or choose "All members".',
        code: 'INVITES_REQ',
      });
      return;
    }

    const trimmedNotes = notes.trim() || null;
    const trimmedLocName = locationName.trim() || null;
    const hasCoords = locationLat !== null && locationLng !== null;
    if (!supabase) {
      setSubmitError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      return;
    }

    setSubmitting(true);
    try {
      const rpcName = isEditing ? 'update_planned_event' : 'create_planned_event';
      const params = {
        ...(isEditing ? { p_event_id: initialEvent.id } : {}),
        p_name: trimmedName,
        p_purpose: purpose,
        p_starts_at: startsAtIso,
        p_invite_scope: inviteScope,
        p_invited_user_ids: inviteScope === 'selected' ? selectedIds : null,
        p_notes: trimmedNotes,
        p_location_name: hasCoords ? trimmedLocName || 'Pinned location' : trimmedLocName,
        p_location_lat: hasCoords ? Number(locationLat) : null,
        p_location_lng: hasCoords ? Number(locationLng) : null,
      };

      const { data, error } = await supabase.rpc(rpcName, params);
      if (error) {
        setSubmitError(
          formatOrganiseError(
            error,
            isEditing ? 'Could not update event.' : 'Could not create event.'
          )
        );
        return;
      }

      emitOrganiseUpdated();
      onSaved?.(data || initialEvent?.id);
    } catch (err) {
      setSubmitError(
        formatOrganiseError(
          err,
          isEditing ? 'Could not update event.' : 'Could not create event.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SheetModal
      open={open}
      titleId="organise-event-sheet-title"
      title={isEditing ? 'Edit event' : 'Organise an event'}
      subtitle="All times shown and saved in Asia/Kolkata (IST)"
      onClose={onClose}
      closeLabel="Close event form"
      closeDisabled={submitting}
      maxWidthClass="sm:max-w-xl"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="organise-event-form"
            disabled={submitting}
            className={getButtonClasses({ variant: 'primary' })}
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>{isEditing ? 'Saving...' : 'Creating...'}</span>
              </>
            ) : (
              <span>{isEditing ? 'Save changes' : 'Create event'}</span>
            )}
          </button>
        </div>
      }
    >
      <form id="organise-event-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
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

        {/* Title */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="organise-title" className="text-sm font-bold text-[var(--ksl-text-primary)]">
              Event title
            </label>
            <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
              {name.length}/{MAX_EVENT_NAME_LENGTH}
            </span>
          </div>
          <input
            id="organise-title"
            type="text"
            maxLength={MAX_EVENT_NAME_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Saturday Filter Kaapi & Walk"
            required
            className={CONTROL_INPUT_CLASSES}
          />
        </div>

        {/* Purpose */}
        <div className="space-y-2">
          <span className="block text-sm font-bold text-[var(--ksl-text-primary)]">
            Purpose
          </span>
          <div className="flex flex-wrap gap-2">
            {EVENT_PURPOSES.map((p) => {
              const active = purpose === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPurpose(p.key)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                      : 'bg-[var(--ksl-surface-muted)] border-[var(--ksl-border)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-hover)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date & Time in IST */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <label htmlFor="organise-date" className="block text-sm font-bold text-[var(--ksl-text-primary)]">
              Date (IST)
            </label>
            <input
              id="organise-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              required
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <label htmlFor="organise-time" className="block text-sm font-bold text-[var(--ksl-text-primary)]">
              Start time (IST)
            </label>
            <input
              id="organise-time"
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              required
              className={CONTROL_INPUT_CLASSES}
            />
          </div>
        </div>

        {/* Invited Members */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5">
              <Users className="w-5 h-5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>Who is invited?</span>
            </span>
            <Badge variant="neutral">Only invited see it</Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setInviteScope('all')}
              aria-pressed={inviteScope === 'all'}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                inviteScope === 'all'
                  ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-accent-text)]'
                  : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] text-[var(--ksl-text-primary)]'
              }`}
            >
              <p className="text-sm font-semibold">All KSL members</p>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Every active member right now
              </p>
            </button>

            <button
              type="button"
              onClick={() => setInviteScope('selected')}
              aria-pressed={inviteScope === 'selected'}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                inviteScope === 'selected'
                  ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-accent-text)]'
                  : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] text-[var(--ksl-text-primary)]'
              }`}
            >
              <p className="text-sm font-semibold">Selected friends</p>
              <p className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
                {selectedIds.length} picked
              </p>
            </button>
          </div>

          {inviteScope === 'selected' ? (
            <div className="space-y-3 pt-1">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search friends to invite"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search friends..."
                  className={`${CONTROL_INPUT_CLASSES} pl-10`}
                />
              </div>

              {loadingMembers ? (
                <div className="rounded-2xl border border-[var(--ksl-border)] p-4 flex items-center justify-center gap-2 text-sm text-[var(--ksl-text-secondary)]">
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Loading friends...</span>
                </div>
              ) : membersError ? (
                <div className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 text-sm text-[var(--ksl-danger-text)] space-y-2">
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
                <p className="text-xs text-[var(--ksl-text-secondary)] p-3 text-center border border-[var(--ksl-border)] rounded-2xl">
                  No matching friends found.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {filteredMembers.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    const display = m.display_name?.trim() || 'KSL Friend';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleInvite(m.id)}
                        className={`w-full min-h-[50px] px-3 py-2 rounded-2xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[var(--ksl-accent-soft)]/60 border-[var(--ksl-accent)]'
                            : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] hover:bg-[var(--ksl-surface-muted)]'
                        }`}
                      >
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
                        <Avatar src={m.avatar_url} name={display} sizeClass="w-8 h-8 text-xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[var(--ksl-text-primary)] truncate">
                            {display}
                          </p>
                          <p className="text-[11px] text-[var(--ksl-text-secondary)]">
                            {formatRoleLabel(m.role)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Optional Notes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="organise-notes" className="text-sm font-bold text-[var(--ksl-text-primary)]">
              Notes (optional)
            </label>
            <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
              {notes.length}/{MAX_PLANNED_EVENT_NOTES_LENGTH}
            </span>
          </div>
          <textarea
            id="organise-notes"
            rows={2}
            maxLength={MAX_PLANNED_EVENT_NOTES_LENGTH}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Dress code, meetup spot, what to carry..."
            className={`${CONTROL_INPUT_CLASSES} min-h-[76px] py-2.5`}
          />
        </div>

        {/* Optional Location Picker (OpenStreetMap + Leaflet + Nominatim) */}
        <div className="space-y-3 rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)]/50 p-3.5">
          <button
            type="button"
            onClick={() => setShowLocationPicker((v) => !v)}
            aria-expanded={showLocationPicker}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <MapPin
                className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0"
                aria-hidden="true"
              />
              <span className="text-sm font-bold text-[var(--ksl-text-primary)] truncate">
                {locationName
                  ? `Location: ${locationName}`
                  : 'Add location on map (optional)'}
              </span>
            </span>
            {showLocationPicker ? (
              <ChevronUp className="w-5 h-5 shrink-0 text-[var(--ksl-text-secondary)]" />
            ) : (
              <ChevronDown className="w-5 h-5 shrink-0 text-[var(--ksl-text-secondary)]" />
            )}
          </button>

          {showLocationPicker ? (
            <LocationPickerMap
              locationName={locationName}
              lat={locationLat}
              lng={locationLng}
              onChange={({ locationName: n, lat: la, lng: ln }) => {
                setLocationName(n);
                setLocationLat(la);
                setLocationLng(ln);
              }}
            />
          ) : null}
        </div>
      </form>
    </SheetModal>
  );
}
