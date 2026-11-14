import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Flag,
  History,
  IndianRupee,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import DisputeSheet from '../components/DisputeSheet';
import ExpenseSheet from '../components/ExpenseSheet';
import SettleUpSheet from '../components/SettleUpSheet';
import {
  Badge,
  CONTROL_INPUT_CLASSES,
  Card,
  CardListSkeleton,
  EmptyState,
  SheetModal,
  SubPageHeader,
  Tabs,
  ThinButton,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import { formatRoleLabel } from '../lib/authHelpers';
import {
  MAX_EVENT_NAME_LENGTH,
  formatActivityDescription,
  formatActivityTime,
  formatEventDate,
  formatEventError,
  formatSplitTypeLabel,
} from '../lib/eventHelpers';
import { computeWhoOwesWhom, formatPaise, sumPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

function AddPeopleSheet({
  open,
  eventId,
  existingUserIds,
  onClose,
  onAdded,
}) {
  const [members, setMembers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !supabase) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setSelectedIds([]);
      setSearch('');

      try {
        const { data, error: fetchErr } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_url, role')
          .in('role', ['member', 'admin'])
          .eq('is_blocked', false)
          .order('display_name', { ascending: true });

        if (!active) return;
        if (fetchErr) {
          setError(formatEventError(fetchErr, 'Could not load KSL members.'));
          return;
        }

        const existingSet = new Set(existingUserIds);
        const candidates = (data || []).filter((m) => !existingSet.has(m.id));
        setMembers(candidates);
      } catch (err) {
        if (!active) return;
        setError(formatEventError(err, 'Could not load KSL members.'));
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [open, existingUserIds]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      String(m.display_name || 'KSL Friend')
        .toLowerCase()
        .includes(q)
    );
  }, [members, search]);

  if (!open) return null;

  function togglePick(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSave() {
    if (selectedIds.length === 0 || !supabase) return;
    setSaving(true);
    setError(null);

    try {
      const rows = selectedIds.map((uid) => ({
        event_id: eventId,
        user_id: uid,
      }));

      const { error: insertErr } = await supabase
        .from('event_participants')
        .insert(rows);

      if (insertErr) {
        setError(
          formatEventError(insertErr, 'Could not add the selected people.')
        );
        return;
      }

      onAdded();
    } catch (err) {
      setError(formatEventError(err, 'Could not add the selected people.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SheetModal
      open={open}
      titleId="add-people-title"
      title="Add people to trip"
      subtitle="Approved KSL members & admins only"
      onClose={onClose}
      closeLabel="Close add people dialog"
      closeDisabled={saving}
      maxWidthClass="sm:max-w-md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || selectedIds.length === 0}
            className={getButtonClasses({ variant: 'primary' })}
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Adding...</span>
              </>
            ) : (
              <span className="ksl-num">Add selected ({selectedIds.length})</span>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 text-sm text-[var(--ksl-danger-text)]"
          >
            <p className="font-semibold break-words">{error.message}</p>
            {error.code ? (
              <p className="text-[11px] opacity-80">Code: {error.code}</p>
            ) : null}
          </div>
        ) : null}

        <div className="relative">
          <Search
            className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search friends to add"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search friends..."
            className={`${CONTROL_INPUT_CLASSES} pl-10`}
          />
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
            <span>Loading friends...</span>
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] p-6 text-center text-sm text-[var(--ksl-text-secondary)]">
            Every approved KSL member is already in this trip.
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] p-6 text-center text-sm text-[var(--ksl-text-secondary)]">
            No friends matched &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((m) => {
              const checked = selectedIds.includes(m.id);
              const displayName = m.display_name?.trim() || 'KSL Friend';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => togglePick(m.id)}
                  className={`w-full min-h-[52px] px-3.5 py-2 rounded-2xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[var(--ksl-accent-soft)]/60 border-[var(--ksl-accent)]'
                      : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] hover:bg-[var(--ksl-surface-muted)]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                        : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="w-5 h-5" />
                  </span>
                  <Avatar src={m.avatar_url} name={displayName} sizeClass="w-9 h-9 text-xs" />
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[var(--ksl-text-primary)] truncate">
                      {displayName}
                    </p>
                    <p className="text-[11px] text-[var(--ksl-text-muted)]">
                      {formatRoleLabel(m.role)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </SheetModal>
  );
}

export default function EventDetailPage() {
  const { id: eventId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [activitySheetOpen, setActivitySheetOpen] = useState(() => {
    return searchParams.get('tab') === 'activity';
  });

  const [activeTab, setActiveTab] = useState(() => {
    const requested = searchParams.get('tab');
    return ['expenses', 'balances', 'settle', 'people'].includes(requested)
      ? requested
      : 'expenses';
  }); // 'expenses' | 'balances' | 'settle' | 'people'
  const [event, setEvent] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [activities, setActivities] = useState([]);
  const [extraNameMap, setExtraNameMap] = useState({});

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);

  // Rename inline state
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);

  // Event status toggle dialog
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  // Expense sheet (add or edit)
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);

  // Delete expense confirm
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState(null);
  const [deletingExpense, setDeletingExpense] = useState(false);

  // Settle-up sheet
  const [settleSheetState, setSettleSheetState] = useState({
    open: false,
    receiverId: '',
    amountPaise: null,
  });

  // Confirm / Cancel settlement busy id
  const [settlementActionId, setSettlementActionId] = useState(null);

  // Dispute sheet (raise / reject / resolve)
  const [disputeSheetState, setDisputeSheetState] = useState({
    open: false,
    mode: 'raise',
    expense: null,
    settlement: null,
    dispute: null,
  });

  // Activity timestamp toggle state (set of activity IDs showing exact IST)
  const [expandedTimestamps, setExpandedTimestamps] = useState({});

  // People management
  const [addPeopleOpen, setAddPeopleOpen] = useState(false);
  const [removePersonTarget, setRemovePersonTarget] = useState(null);
  const [removingPerson, setRemovingPerson] = useState(false);

  const loadEventData = useCallback(async () => {
    if (!supabase || !eventId) {
      setLoadError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setActionError(null);

    try {
      const { data: ev, error: evErr } = await supabase
        .from('events')
        .select('id, name, event_date, created_by, status, kind, created_at')
        .eq('id', eventId)
        .maybeSingle();

      if (evErr) {
        setLoadError(
          formatEventError(evErr, 'Could not load this trip right now.')
        );
        return;
      }

      if (!ev) {
        setEvent(null);
        setLoadError({
          message: 'Trip not found or you are not part of this trip.',
          code: 'NO_ACCESS',
        });
        return;
      }

      const [partRes, expRes, balRes, settleRes, dispRes, actRes] = await Promise.all([
        supabase.rpc('get_event_participants', { p_event_id: eventId }),
        supabase
          .from('expenses')
          .select(
            'id, event_id, title, amount_paise, expense_date, created_by, created_at, split_type, split_input, expense_payers(user_id, paid_paise), expense_splits(user_id, share_paise, split_type), expense_items(id, name, amount_paise, assigned_user_ids, position)'
          )
          .eq('event_id', eventId)
          .is('deleted_at', null)
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.rpc('get_event_balances', { p_event_id: eventId }),
        supabase
          .from('settlements')
          .select('id, event_id, from_user, to_user, amount_paise, method, status, reference, created_at, resolved_at')
          .eq('event_id', eventId)
          .order('created_at', { ascending: false }),
        supabase
          .from('expense_disputes')
          .select('id, event_id, expense_id, settlement_id, raised_by, reason, status, resolution_note, resolved_by, created_at, resolved_at')
          .eq('event_id', eventId)
          .order('created_at', { ascending: false }),
        supabase
          .from('event_activity')
          .select('id, event_id, actor_id, action, entity_type, entity_id, details, created_at')
          .eq('event_id', eventId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false }),
      ]);

      const firstErr =
        partRes.error ||
        expRes.error ||
        balRes.error ||
        settleRes.error ||
        dispRes.error ||
        actRes.error;

      if (firstErr) {
        setLoadError(
          formatEventError(firstErr, 'Could not load trip details right now.')
        );
        return;
      }

      const partList = Array.isArray(partRes.data) ? partRes.data : [];
      const actList = Array.isArray(actRes.data) ? actRes.data : [];
      const dispList = Array.isArray(dispRes.data) ? dispRes.data : [];

      const participantIds = new Set(partList.map((p) => p.user_id));
      const missingIds = new Set();
      for (const a of actList) {
        if (a.actor_id && !participantIds.has(a.actor_id)) {
          missingIds.add(a.actor_id);
        }
      }
      for (const d of dispList) {
        if (d.raised_by && !participantIds.has(d.raised_by)) missingIds.add(d.raised_by);
        if (d.resolved_by && !participantIds.has(d.resolved_by)) missingIds.add(d.resolved_by);
      }

      let extraNames = {};
      if (missingIds.size > 0) {
        const { data: extraProfiles } = await supabase
          .from('profiles')
          .select('id, display_name')
          .in('id', [...missingIds]);
        for (const prof of extraProfiles || []) {
          extraNames[prof.id] = prof.display_name?.trim() || 'KSL Friend';
        }
      }

      setEvent(ev);
      setRenameText(ev.name || '');
      setParticipants(partList);
      setExpenses(Array.isArray(expRes.data) ? expRes.data : []);
      setBalances(Array.isArray(balRes.data) ? balRes.data : []);
      setSettlements(Array.isArray(settleRes.data) ? settleRes.data : []);
      setDisputes(dispList);
      setActivities(actList);
      setExtraNameMap(extraNames);
    } catch (err) {
      setLoadError(
        formatEventError(
          err,
          'Could not load this trip. Check your internet connection.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadEventData();
  }, [loadEventData]);

  // Honor ?tab=settle (and other valid tab query parameters) when navigating from /settle
  useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested === 'activity') {
      setActivitySheetOpen(true);
    } else if (
      requested &&
      ['expenses', 'balances', 'settle', 'people'].includes(requested)
    ) {
      setActiveTab(requested);
    }
  }, [searchParams]);

  // Prompt adding an individual expense immediately when redirected from /expenses/new (?add=1)
  useEffect(() => {
    if (!loading && event && event.status === 'open' && searchParams.get('add') === '1') {
      setEditingExpense(null);
      setExpenseSheetOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [loading, event, searchParams, setSearchParams]);

  const participantNameMap = useMemo(() => {
    const map = {};
    for (const p of participants) {
      map[p.user_id] = p.display_name || 'KSL Friend';
    }
    return map;
  }, [participants]);

  const allKnownNameMap = useMemo(
    () => ({ ...extraNameMap, ...participantNameMap }),
    [extraNameMap, participantNameMap]
  );

  const totalEventSpendPaise = useMemo(
    () => sumPaise(expenses.map((ex) => ex.amount_paise || 0)),
    [expenses]
  );

  const whoOwesWhomState = useMemo(() => {
    try {
      const normalized = balances.map((row) => ({
        user_id: row.user_id,
        display_name: row.display_name,
        net_paise: BigInt(row.net_paise ?? 0),
      }));
      return {
        transfers: computeWhoOwesWhom(normalized),
        error: '',
      };
    } catch (err) {
      return {
        transfers: [],
        error: err?.message || 'Could not compute who owes whom.',
      };
    }
  }, [balances]);

  const myTransfers = useMemo(
    () =>
      whoOwesWhomState.transfers.filter(
        (t) => t.from_user_id === user?.id || t.to_user_id === user?.id
      ),
    [whoOwesWhomState.transfers, user?.id]
  );

  const myOutgoingTransfers = useMemo(
    () => whoOwesWhomState.transfers.filter((t) => t.from_user_id === user?.id),
    [whoOwesWhomState.transfers, user?.id]
  );

  const myIncomingTransfers = useMemo(
    () => whoOwesWhomState.transfers.filter((t) => t.to_user_id === user?.id),
    [whoOwesWhomState.transfers, user?.id]
  );

  const pendingSettlements = useMemo(
    () => settlements.filter((s) => s.status === 'pending'),
    [settlements]
  );

  const pastSettlements = useMemo(
    () => settlements.filter((s) => s.status !== 'pending'),
    [settlements]
  );

  const openDisputes = useMemo(
    () => disputes.filter((d) => d.status === 'open'),
    [disputes]
  );

  const disputesByExpense = useMemo(() => {
    const map = {};
    for (const d of disputes) {
      if (!d.expense_id) continue;
      if (!map[d.expense_id]) map[d.expense_id] = [];
      map[d.expense_id].push(d);
    }
    return map;
  }, [disputes]);

  const disputesBySettlement = useMemo(() => {
    const map = {};
    for (const d of disputes) {
      if (!d.settlement_id) continue;
      if (!map[d.settlement_id]) map[d.settlement_id] = [];
      map[d.settlement_id].push(d);
    }
    return map;
  }, [disputes]);

  const existingParticipantIds = useMemo(
    () => participants.map((p) => p.user_id),
    [participants]
  );

  const isCreator = Boolean(event && user?.id && event.created_by === user.id);
  const isDailyMiniEvent = event?.kind === 'daily';
  const isOpen = event?.status === 'open';

  const closeBlockersCount = openDisputes.length + pendingSettlements.length;

  async function handleSaveRename(e) {
    e.preventDefault();
    if (!event || !supabase) return;
    setActionError(null);

    const trimmed = renameText.trim();
    if (!trimmed || trimmed.length > MAX_EVENT_NAME_LENGTH) {
      setActionError({
        message: `Trip name must be between 1 and ${MAX_EVENT_NAME_LENGTH} characters.`,
        code: 'NAME_LEN',
      });
      return;
    }

    setRenameBusy(true);
    try {
      const { error } = await supabase
        .from('events')
        .update({ name: trimmed })
        .eq('id', event.id);

      if (error) {
        setActionError(formatEventError(error, 'Could not rename this trip.'));
        return;
      }

      setRenaming(false);
      await loadEventData();
    } catch (err) {
      setActionError(formatEventError(err, 'Could not rename this trip.'));
    } finally {
      setRenameBusy(false);
    }
  }

  async function handleToggleEventStatus() {
    if (!event || !supabase) return;
    setActionError(null);
    const nextStatus = event.status === 'open' ? 'closed' : 'open';

    setStatusBusy(true);
    try {
      const { error } = await supabase
        .from('events')
        .update({ status: nextStatus })
        .eq('id', event.id);

      if (error) {
        setActionError(
          formatEventError(
            error,
            `Could not ${nextStatus === 'closed' ? 'close' : 'reopen'} this trip.`
          )
        );
        setStatusDialogOpen(false);
        return;
      }

      setStatusDialogOpen(false);
      emitSettleUpdated();
      await loadEventData();
    } catch (err) {
      setActionError(
        formatEventError(err, 'Could not update the trip status right now.')
      );
      setStatusDialogOpen(false);
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleConfirmDeleteExpense() {
    if (!deleteExpenseTarget || !supabase) return;
    setActionError(null);
    setDeletingExpense(true);

    try {
      const { error } = await supabase.rpc('delete_expense', {
        p_expense_id: deleteExpenseTarget.id,
      });

      if (error) {
        setActionError(
          formatEventError(error, 'Could not delete this expense.')
        );
        return;
      }

      setDeleteExpenseTarget(null);
      await loadEventData();
    } catch (err) {
      setActionError(formatEventError(err, 'Could not delete this expense.'));
    } finally {
      setDeletingExpense(false);
    }
  }

  async function handleConfirmSettlement(settlementId) {
    if (!supabase) return;
    setActionError(null);
    setSettlementActionId(settlementId);

    try {
      const { error } = await supabase.rpc('confirm_settlement', {
        p_settlement_id: settlementId,
      });
      if (error) {
        setActionError(formatEventError(error, 'Could not confirm this payment.'));
        return;
      }
      emitSettleUpdated();
      await loadEventData();
    } catch (err) {
      setActionError(formatEventError(err, 'Could not confirm this payment.'));
    } finally {
      setSettlementActionId(null);
    }
  }

  async function handleCancelSettlement(settlementId) {
    if (!supabase) return;
    setActionError(null);
    setSettlementActionId(settlementId);

    try {
      const { error } = await supabase.rpc('cancel_settlement', {
        p_settlement_id: settlementId,
      });
      if (error) {
        setActionError(formatEventError(error, 'Could not cancel this payment.'));
        return;
      }
      emitSettleUpdated();
      await loadEventData();
    } catch (err) {
      setActionError(formatEventError(err, 'Could not cancel this payment.'));
    } finally {
      setSettlementActionId(null);
    }
  }

  async function handleConfirmRemovePerson() {
    if (!removePersonTarget || !event || !supabase) return;
    setActionError(null);
    setRemovingPerson(true);

    try {
      const { error } = await supabase
        .from('event_participants')
        .delete()
        .eq('event_id', event.id)
        .eq('user_id', removePersonTarget.user_id);

      if (error) {
        setActionError(
          formatEventError(error, 'Could not remove that participant.')
        );
        setRemovePersonTarget(null);
        return;
      }

      setRemovePersonTarget(null);
      await loadEventData();
    } catch (err) {
      setActionError(formatEventError(err, 'Could not remove that participant.'));
      setRemovePersonTarget(null);
    } finally {
      setRemovingPerson(false);
    }
  }

  function nameLabel(uid) {
    if (uid === user?.id) return 'You';
    return allKnownNameMap[uid] || 'KSL Friend';
  }

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="space-y-4">
        <span className="sr-only">Loading trip details...</span>
        <CardListSkeleton count={3} />
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <section className="max-w-xl mx-auto space-y-4">
        <Link to="/expenses" className={getButtonClasses({ variant: 'secondary', size: 'sm' })}>
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Back to Expenses</span>
        </Link>

        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-6 space-y-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold text-base break-words">
                {loadError?.message || 'Trip not found.'}
              </p>
              {loadError?.code ? (
                <p className="text-[11px] opacity-80">Code: {loadError.code}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={loadEventData}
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
        title={event?.name || (isDailyMiniEvent ? 'Daily expense' : 'Trip expenses')}
        fallbackPath={isDailyMiniEvent ? '/daily' : '/expenses'}
        rightSlot={
          isCreator && !isDailyMiniEvent ? (
            <div className="flex items-center gap-2">
              {!renaming ? (
                <ThinButton
                  variant="secondary"
                  size="iconThin"
                  onClick={() => {
                    setRenameText(event.name);
                    setRenaming(true);
                  }}
                  aria-label="Rename trip"
                  title="Rename trip"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </ThinButton>
              ) : null}

              <ThinButton
                variant={isOpen ? 'secondary' : 'teal'}
                onClick={() => setStatusDialogOpen(true)}
                aria-label={isOpen ? 'Close trip' : 'Reopen trip'}
                title={isOpen ? 'Close trip' : 'Reopen trip'}
              >
                {isOpen ? (
                  <>
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <LockOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Reopen</span>
                  </>
                )}
              </ThinButton>
            </div>
          ) : null
        }
      />

      {/* Trip Summary Header Card */}
      <Card variant="elevated" className="space-y-4">
        {renaming ? (
          <form onSubmit={handleSaveRename} className="space-y-3">
            <label
              htmlFor="rename-event-input"
              className="block text-xs font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]"
            >
              Rename trip / event
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="rename-event-input"
                type="text"
                maxLength={MAX_EVENT_NAME_LENGTH}
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                className={`flex-1 ${CONTROL_INPUT_CLASSES} font-bold`}
                required
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={renameBusy}
                  className={getButtonClasses({ variant: 'primary' })}
                >
                  {renameBusy ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  disabled={renameBusy}
                  onClick={() => setRenaming(false)}
                  className={getButtonClasses({ variant: 'secondary' })}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {isOpen ? (
                  <Badge variant="saffron">Open</Badge>
                ) : (
                  <Badge variant="neutral" icon={Lock}>
                    Closed
                  </Badge>
                )}

                {openDisputes.length > 0 ? (
                  <Badge variant="warn" icon={Flag} className="ksl-num">
                    {openDisputes.length} open{' '}
                    {openDisputes.length === 1 ? 'dispute' : 'disputes'}
                  </Badge>
                ) : null}

                {pendingSettlements.length > 0 ? (
                  <Badge variant="info" icon={Clock} className="ksl-num">
                    {pendingSettlements.length} pending{' '}
                    {pendingSettlements.length === 1 ? 'payment' : 'payments'}
                  </Badge>
                ) : null}
              </div>

              <h1 className="text-[clamp(1.35rem,4vw,1.85rem)] font-bold text-[var(--ksl-text-primary)] leading-tight tracking-[-0.01em] break-words">
                {event.name}
              </h1>

              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-[var(--ksl-text-secondary)] font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                  <span>{formatEventDate(event.event_date)}</span>
                </span>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5 ksl-num">
                  <Users className="w-3.5 h-3.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                  <span>{participants.length} people</span>
                </span>
              </div>
            </div>

            <div className="sm:self-center p-3 sm:p-3.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] shrink-0 flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ksl-text-muted)]">
                Total spent
              </p>
              <p className="text-xl sm:text-2xl font-bold text-[var(--ksl-text-primary)] ksl-num">
                {formatPaise(totalEventSpendPaise)}
              </p>
            </div>
          </div>
        )}

        {!isOpen ? (
          <div
            role="status"
            className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-[var(--ksl-text-secondary)]"
          >
            <Lock className="w-5 h-5 shrink-0 mt-0.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
            <p className="break-words">
              <strong className="font-bold text-[var(--ksl-text-primary)]">Closed:</strong> This trip is read-only.
              {isCreator
                ? ' Reopen it above if you need to add or edit expenses, settle up, or change people.'
                : ' Only the creator can reopen it.'}
            </p>
          </div>
        ) : null}
      </Card>

      {/* Inline Action Error Banner */}
      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 flex items-start justify-between gap-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold break-words">{actionError.message}</p>
              {actionError.code ? (
                <p className="text-[11px] opacity-80">Code: {actionError.code}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-[var(--ksl-danger-border)]/40 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      ) : null}

      {/* 4 Compact Grid Tabs */}
      <Tabs
        ariaLabel="Trip sections"
        layout="grid"
        gridCols={4}
        activeId={activeTab === 'activity' ? 'expenses' : activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'expenses', label: 'Expenses', count: expenses.length, icon: Receipt },
          { id: 'balances', label: 'Balances', count: null, icon: IndianRupee },
          {
            id: 'settle',
            label: 'Settle up',
            count: pendingSettlements.length > 0 ? pendingSettlements.length : null,
            icon: ArrowLeftRight,
          },
          { id: 'people', label: 'People', count: participants.length, icon: Users },
        ]}
      />

      {/* TAB 1: EXPENSES */}
      {activeTab === 'expenses' ? (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
              Expenses ({expenses.length})
            </h2>

            <div className="flex items-center gap-2 shrink-0">
              <ThinButton
                variant="secondary"
                onClick={() => setActivitySheetOpen(true)}
                aria-label="View trip activity log"
                title="View trip activity log"
              >
                <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Activity</span>
              </ThinButton>

              {isOpen ? (
                <ThinButton
                  variant="primary"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseSheetOpen(true);
                  }}
                  aria-label="Add individual expense"
                  title="Add individual expense"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Add expense</span>
                </ThinButton>
              ) : null}
            </div>
          </div>

          {expenses.length === 0 ? (
            <EmptyState
              illustration="ledger"
              title="No expenses added yet"
              description={
                isOpen
                  ? 'Tap "Add expense" whenever someone pays for the group.'
                  : 'No expenses were recorded before this trip was closed.'
              }
              action={
                isOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpense(null);
                      setExpenseSheetOpen(true);
                    }}
                    className={getButtonClasses({ variant: 'primary' })}
                  >
                    <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>Add first expense</span>
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="space-y-3">
              {expenses.map((ex) => {
                const isMine = ex.created_by === user?.id;
                const payers = ex.expense_payers || [];
                const splits = ex.expense_splits || [];
                const items = [...(ex.expense_items || [])].sort(
                  (a, b) => (a.position ?? 0) - (b.position ?? 0)
                );
                const mySplitRow = splits.find((s) => s.user_id === user?.id);
                const mySharePaise = mySplitRow ? mySplitRow.share_paise : 0;

                const exDisputes = disputesByExpense[ex.id] || [];
                const openExDisputes = exDisputes.filter((d) => d.status === 'open');
                const canResolveDispute = isCreator || isMine;

                const payerSummary =
                  payers.length === 1
                    ? `${
                        payers[0].user_id === user?.id
                          ? 'You'
                          : participantNameMap[payers[0].user_id] || 'Member'
                      } paid`
                    : payers
                        .map((p) => {
                          const who =
                            p.user_id === user?.id
                              ? 'You'
                              : participantNameMap[p.user_id] || 'Member';
                          return `${who} ${formatPaise(p.paid_paise)}`;
                        })
                        .join(', ');

                const splitMode = ex.split_type || 'equal';

                return (
                  <Card
                    as="article"
                    key={ex.id}
                    padding="p-4 sm:p-5"
                    className="space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] leading-snug break-words">
                            {ex.title}
                          </h3>
                          {splitMode !== 'equal' ? (
                            <Badge variant="info">{formatSplitTypeLabel(splitMode)}</Badge>
                          ) : null}
                          {openExDisputes.length > 0 ? (
                            <Badge variant="warn" icon={Flag} className="ksl-num">
                              {openExDisputes.length} open{' '}
                              {openExDisputes.length === 1 ? 'dispute' : 'disputes'}
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-xs text-[var(--ksl-text-secondary)] break-words ksl-num">
                          {formatEventDate(ex.expense_date)} &bull; {payerSummary}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
                          {formatPaise(ex.amount_paise)}
                        </p>
                      </div>
                    </div>

                    {/* Item breakdown for by_item expenses */}
                    {splitMode === 'by_item' && items.length > 0 ? (
                      <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] px-3.5 py-2.5 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                          Items
                        </p>
                        <ul className="space-y-1 text-xs text-[var(--ksl-text-primary)]">
                          {items.map((it) => {
                            const who = (it.assigned_user_ids || [])
                              .map((uid) => nameLabel(uid))
                              .join(', ');
                            return (
                              <li
                                key={it.id}
                                className="flex flex-wrap items-baseline justify-between gap-2"
                              >
                                <span className="break-words">
                                  <strong>{it.name}</strong>{' '}
                                  <span className="text-[var(--ksl-text-secondary)]">({who})</span>
                                </span>
                                <span className="font-bold shrink-0 ksl-num">
                                  {formatPaise(it.amount_paise)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ) : null}

                    {/* Attached disputes for this expense */}
                    {exDisputes.length > 0 ? (
                      <div className="space-y-2">
                        {exDisputes.map((d) => {
                          const isOpenDispute = d.status === 'open';
                          return (
                            <div
                              key={d.id}
                              className={`rounded-2xl border p-3 text-xs space-y-1.5 ${
                                isOpenDispute
                                  ? 'bg-[var(--ksl-warn-soft)] border-[var(--ksl-border-strong)] text-[var(--ksl-warn-text)]'
                                  : 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-border)] text-[var(--ksl-accent-text)]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold inline-flex items-center gap-1.5">
                                  {isOpenDispute ? (
                                    <>
                                      <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>Open concern &bull; raised by {nameLabel(d.raised_by)}</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>Resolved by {nameLabel(d.resolved_by)}</span>
                                    </>
                                  )}
                                </span>

                                {isOpenDispute && canResolveDispute ? (
                                  <ThinButton
                                    variant="secondary"
                                    onClick={() =>
                                      setDisputeSheetState({
                                        open: true,
                                        mode: 'resolve',
                                        expense: ex,
                                        settlement: null,
                                        dispute: d,
                                      })
                                    }
                                    className="text-[var(--ksl-accent-text)]"
                                  >
                                    Resolve dispute
                                  </ThinButton>
                                ) : null}
                              </div>
                              <p className="break-words text-[var(--ksl-text-primary)]">
                                &ldquo;{d.reason}&rdquo;
                              </p>
                              {!isOpenDispute && d.resolution_note ? (
                                <p className="text-[11px] font-semibold break-words">
                                  Note: {d.resolution_note}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    <div className="pt-2.5 border-t border-[var(--ksl-border)] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {mySplitRow ? (
                          <Badge variant="saffron" className="ksl-num">
                            Your share: {formatPaise(mySharePaise)}
                          </Badge>
                        ) : (
                          <Badge variant="neutral" className="ksl-num">
                            Not in this split (₹0)
                          </Badge>
                        )}
                        <span className="text-[var(--ksl-text-muted)] font-medium ksl-num">
                          {formatSplitTypeLabel(splitMode)} &bull; {splits.length}{' '}
                          {splits.length === 1 ? 'person' : 'people'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <ThinButton
                          variant="secondary"
                          size="iconThin"
                          aria-label={`Flag expense ${ex.title}`}
                          title="Flag expense"
                          onClick={() =>
                            setDisputeSheetState({
                              open: true,
                              mode: 'raise',
                              expense: ex,
                              settlement: null,
                              dispute: null,
                            })
                          }
                        >
                          <Flag className="w-3.5 h-3.5 shrink-0 text-[var(--ksl-text-secondary)]" aria-hidden="true" />
                        </ThinButton>

                        {isMine && isOpen ? (
                          <>
                            <ThinButton
                              variant="secondary"
                              onClick={() => {
                                setEditingExpense(ex);
                                setExpenseSheetOpen(true);
                              }}
                              aria-label="Edit expense"
                              title="Edit expense"
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Edit</span>
                            </ThinButton>
                            <ThinButton
                              variant="dangerSoft"
                              onClick={() => setDeleteExpenseTarget(ex)}
                              aria-label="Delete expense"
                              title="Delete expense"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Delete</span>
                            </ThinButton>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 2: BALANCES */}
      {activeTab === 'balances' ? (
        <div role="tabpanel" className="space-y-5">
          {whoOwesWhomState.error ? (
            <div
              role="alert"
              className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 text-sm text-[var(--ksl-danger-text)]"
            >
              {whoOwesWhomState.error}
            </div>
          ) : null}

          {/* Personalized "Your summary" */}
          <div className="space-y-3">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)]">
              Your summary
            </h2>

            {myTransfers.length === 0 ? (
              <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 flex items-center gap-3 text-sm font-bold text-[var(--ksl-accent-text)] shadow-ksl-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>You are all settled up for this trip.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {myTransfers.map((tr) => {
                  const youOwe = tr.from_user_id === user?.id;
                  return (
                    <div
                      key={`${tr.from_user_id}->${tr.to_user_id}`}
                      className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-2 min-w-0 ${
                        youOwe
                          ? 'bg-[var(--ksl-danger-soft)] border-[var(--ksl-danger-border)]'
                          : 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-border)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {youOwe ? (
                          <ArrowUpRight className="w-5 h-5 text-[var(--ksl-danger-text)] shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                        )}
                        <p
                          className={`text-sm sm:text-base font-semibold break-words ${
                            youOwe ? 'text-[var(--ksl-danger-text)]' : 'text-[var(--ksl-accent-text)]'
                          }`}
                        >
                          {youOwe
                            ? `You owe ${tr.to_name}`
                            : `${tr.from_name} owes you`}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-base sm:text-lg font-semibold ksl-num ${
                            youOwe ? 'text-[var(--ksl-danger-text)]' : 'text-[var(--ksl-accent-text)]'
                          }`}
                        >
                          {formatPaise(tr.amount_paise)}
                        </span>
                        {youOwe && isOpen ? (
                          <ThinButton
                            variant="primary"
                            onClick={() =>
                              setSettleSheetState({
                                open: true,
                                receiverId: tr.to_user_id,
                                amountPaise: tr.amount_paise,
                              })
                            }
                            aria-label={`Pay ${tr.to_name} ${formatPaise(tr.amount_paise)}`}
                          >
                            Pay
                          </ThinButton>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Group directional "Who owes whom" */}
          <div className="space-y-3">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)]">
              Who owes whom
            </h2>

            {whoOwesWhomState.transfers.length === 0 ? (
              <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 text-sm text-[var(--ksl-text-secondary)]">
                Everyone is settled up.
              </div>
            ) : (
              <div className="space-y-2">
                {whoOwesWhomState.transfers.map((tr) => {
                  const fromLabel =
                    tr.from_user_id === user?.id ? 'You' : tr.from_name;
                  const toLabel =
                    tr.to_user_id === user?.id ? 'You' : tr.to_name;
                  const involvesMe =
                    tr.from_user_id === user?.id || tr.to_user_id === user?.id;

                  return (
                    <div
                      key={`all-${tr.from_user_id}->${tr.to_user_id}`}
                      className={`rounded-2xl border p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2 min-w-0 ${
                        involvesMe
                          ? 'bg-[var(--ksl-accent-soft)]/50 border-[var(--ksl-accent)]'
                          : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-sm sm:text-base text-[var(--ksl-text-primary)]">
                        <span className="font-semibold break-words">{fromLabel}</span>
                        <span className="text-[var(--ksl-text-muted)] text-xs sm:text-sm inline-flex items-center gap-1">
                          <span>owes</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </span>
                        <span className="font-semibold break-words">{toLabel}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="saffron" icon={ArrowUpRight} className="ksl-num">
                          Owes {formatPaise(tr.amount_paise)}
                        </Badge>
                        {tr.from_user_id === user?.id && isOpen ? (
                          <ThinButton
                            variant="primary"
                            onClick={() =>
                              setSettleSheetState({
                                open: true,
                                receiverId: tr.to_user_id,
                                amountPaise: tr.amount_paise,
                              })
                            }
                            aria-label={`Pay ${toLabel} ${formatPaise(tr.amount_paise)}`}
                          >
                            Pay
                          </ThinButton>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Individual totals */}
          <div className="space-y-3">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)]">
              Everyone&apos;s balance
            </h2>

            {balances.map((row) => {
              const net = BigInt(row.net_paise ?? 0);
              const settledPaid = BigInt(row.settled_paid_paise ?? 0);
              const settledRec = BigInt(row.settled_received_paise ?? 0);
              const isMe = row.user_id === user?.id;

              return (
                <div
                  key={row.user_id}
                  className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 shadow-ksl-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={row.avatar_url}
                      name={row.display_name}
                      sizeClass="w-11 h-11 text-sm"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm sm:text-base text-[var(--ksl-text-primary)] truncate">
                        {row.display_name}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-xs text-[var(--ksl-text-muted)] break-words ksl-num">
                        Paid {formatPaise(row.paid_paise || 0)} &bull; Share{' '}
                        {formatPaise(row.owed_paise || 0)}
                        {settledPaid > 0n ? ` · Settled ${formatPaise(settledPaid)}` : ''}
                        {settledRec > 0n ? ` · Received ${formatPaise(settledRec)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="self-start sm:self-center shrink-0">
                    {net > 0n ? (
                      <Badge variant="teal" icon={ArrowDownLeft} className="ksl-num">
                        Gets back {formatPaise(net)}
                      </Badge>
                    ) : net < 0n ? (
                      <Badge variant="warn" icon={ArrowUpRight} className="ksl-num">
                        Owes {formatPaise(-net)}
                      </Badge>
                    ) : (
                      <Badge variant="neutral" icon={CheckCircle2}>
                        Settled
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* TAB 3: SETTLE UP */}
      {activeTab === 'settle' ? (
        <div role="tabpanel" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--ksl-text-primary)]">Settle up</h2>
              <p className="text-xs text-[var(--ksl-text-muted)]">
                Suggested payments use net balances after confirmed settlements.
              </p>
            </div>

            {isOpen && participants.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setSettleSheetState({
                    open: true,
                    receiverId: myOutgoingTransfers[0]?.to_user_id || '',
                    amountPaise: myOutgoingTransfers[0]?.amount_paise || null,
                  })
                }
                className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
              >
                <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Record a payment</span>
              </button>
            ) : null}
          </div>

          {/* Section 1: You should pay */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-[var(--ksl-text-primary)]">
              You should pay
            </h3>

            {myOutgoingTransfers.length === 0 ? (
              <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 flex items-center gap-3 text-sm font-semibold text-[var(--ksl-accent-text)]">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>You don&apos;t owe anyone right now.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {myOutgoingTransfers.map((tr) => (
                  <div
                    key={`pay-${tr.to_user_id}`}
                    className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-danger-border)] p-4 flex flex-wrap items-center justify-between gap-3 min-w-0 shadow-ksl-sm"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm sm:text-base font-semibold text-[var(--ksl-text-primary)] break-words">
                        Pay {tr.to_name}
                      </p>
                      <p className="text-base sm:text-lg font-semibold text-[var(--ksl-danger-text)] ksl-num">
                        {formatPaise(tr.amount_paise)}
                      </p>
                    </div>

                    {isOpen ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSettleSheetState({
                            open: true,
                            receiverId: tr.to_user_id,
                            amountPaise: tr.amount_paise,
                          })
                        }
                        className={getButtonClasses({ variant: 'primary', className: 'shrink-0 ksl-num' })}
                      >
                        <ArrowUpRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span>Pay {formatPaise(tr.amount_paise)}</span>
                      </button>
                    ) : (
                      <Badge variant="neutral" icon={Lock}>
                        Trip closed
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: You will receive */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-[var(--ksl-text-primary)]">
              You will receive
            </h3>

            {myIncomingTransfers.length === 0 ? (
              <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 text-sm text-[var(--ksl-text-secondary)]">
                Nobody owes you money right now.
              </div>
            ) : (
              <div className="space-y-2">
                {myIncomingTransfers.map((tr) => (
                  <div
                    key={`recv-${tr.from_user_id}`}
                    className="rounded-2xl bg-[var(--ksl-accent-soft)] border border-[var(--ksl-border)] p-4 flex flex-wrap items-center justify-between gap-2 min-w-0"
                  >
                    <p className="text-sm sm:text-base font-semibold text-[var(--ksl-text-primary)] break-words">
                      {tr.from_name} pays you
                    </p>
                    <span className="text-base sm:text-lg font-semibold text-[var(--ksl-accent-text)] shrink-0 ksl-num">
                      {formatPaise(tr.amount_paise)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Pending payments awaiting confirmation */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-[var(--ksl-text-primary)] ksl-num">
              Awaiting confirmation ({pendingSettlements.length})
            </h3>

            {pendingSettlements.length === 0 ? (
              <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 text-sm text-[var(--ksl-text-secondary)]">
                No pending payments waiting for confirmation.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingSettlements.map((s) => {
                  const iAmReceiver = s.to_user === user?.id;
                  const iAmPayer = s.from_user === user?.id;
                  const busy = settlementActionId === s.id;
                  const timeInfo = formatActivityTime(s.created_at);

                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-[var(--ksl-warn-soft)] border border-[var(--ksl-border-strong)] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="warn" icon={Clock}>
                              Pending confirmation
                            </Badge>
                            <span className="text-xs font-bold uppercase text-[var(--ksl-text-muted)]">
                              {String(s.method || 'upi').toUpperCase()}
                            </span>
                            <span className="text-xs text-[var(--ksl-text-muted)]">
                              {timeInfo.relative}
                            </span>
                          </div>
                          <p className="text-sm sm:text-base font-semibold text-[var(--ksl-text-primary)] break-words">
                            {nameLabel(s.from_user)} &rarr; {nameLabel(s.to_user)}
                          </p>
                          {s.reference ? (
                            <p className="text-xs text-[var(--ksl-text-secondary)] break-all">
                              Ref: {s.reference}
                            </p>
                          ) : null}
                        </div>

                        <p className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] shrink-0 ksl-num">
                          {formatPaise(s.amount_paise)}
                        </p>
                      </div>

                      {iAmReceiver || iAmPayer ? (
                        <div className="pt-2.5 border-t border-[var(--ksl-border)] flex flex-wrap items-center gap-2">
                          {iAmReceiver ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleConfirmSettlement(s.id)}
                                className={getButtonClasses({ variant: 'teal', size: 'sm' })}
                              >
                                {busy ? (
                                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                                )}
                                <span>Confirm received</span>
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setDisputeSheetState({
                                    open: true,
                                    mode: 'reject',
                                    expense: null,
                                    settlement: s,
                                    dispute: null,
                                  })
                                }
                                className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
                              >
                                <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                                <span>Not received</span>
                              </button>
                            </>
                          ) : null}

                          {iAmPayer ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleCancelSettlement(s.id)}
                              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                            >
                              {busy ? 'Cancelling...' : 'Cancel payment'}
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 4: Payment history (confirmed / rejected / cancelled) */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-[var(--ksl-text-primary)] ksl-num">
              Payment history ({pastSettlements.length})
            </h3>

            {pastSettlements.length === 0 ? (
              <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 text-sm text-[var(--ksl-text-secondary)]">
                Confirmed, rejected, and cancelled payments appear here.
              </div>
            ) : (
              <div className="space-y-3">
                {pastSettlements.map((s) => {
                  const linkedDisputes = disputesBySettlement[s.id] || [];
                  const timeInfo = formatActivityTime(s.resolved_at || s.created_at);

                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 space-y-3 shadow-ksl-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {s.status === 'confirmed' ? (
                              <Badge variant="teal" icon={CheckCircle2}>
                                Confirmed
                              </Badge>
                            ) : s.status === 'rejected' ? (
                              <Badge variant="danger" icon={XCircle}>
                                Not received
                              </Badge>
                            ) : (
                              <Badge variant="neutral" icon={X}>
                                Cancelled
                              </Badge>
                            )}
                            <span className="text-xs font-bold uppercase text-[var(--ksl-text-muted)]">
                              {String(s.method || 'upi').toUpperCase()}
                            </span>
                            <span className="text-xs text-[var(--ksl-text-muted)]">
                              {timeInfo.absolute || timeInfo.relative}
                            </span>
                          </div>

                          <p className="text-sm font-semibold text-[var(--ksl-text-primary)] break-words">
                            {nameLabel(s.from_user)} &rarr; {nameLabel(s.to_user)}
                          </p>
                          {s.reference ? (
                            <p className="text-xs text-[var(--ksl-text-muted)] break-all">
                              Ref: {s.reference}
                            </p>
                          ) : null}
                        </div>

                        <p className="text-base font-semibold text-[var(--ksl-text-primary)] shrink-0 ksl-num">
                          {formatPaise(s.amount_paise)}
                        </p>
                      </div>

                      {linkedDisputes.map((d) => {
                        const isOpenDispute = d.status === 'open';
                        return (
                          <div
                            key={d.id}
                            className={`rounded-xl border p-3 text-xs space-y-1 ${
                              isOpenDispute
                                ? 'bg-[var(--ksl-warn-soft)] border-[var(--ksl-border-strong)] text-[var(--ksl-warn-text)]'
                                : 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-border)] text-[var(--ksl-accent-text)]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold">
                                {isOpenDispute
                                  ? `Open dispute (${nameLabel(d.raised_by)}): "${d.reason}"`
                                  : `Resolved by ${nameLabel(d.resolved_by)}: "${d.resolution_note}"`}
                              </span>
                              {isOpenDispute && isCreator ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDisputeSheetState({
                                      open: true,
                                      mode: 'resolve',
                                      expense: null,
                                      settlement: s,
                                      dispute: d,
                                    })
                                  }
                                  className={getButtonClasses({
                                    variant: 'secondary',
                                    size: 'sm',
                                    className: 'text-[var(--ksl-accent-text)]',
                                  })}
                                >
                                  Resolve
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 4: ACTIVITY LOG */}
      {activeTab === 'activity' ? (
        <div role="tabpanel" className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
              Activity ({activities.length})
            </h2>
            <p className="text-xs text-[var(--ksl-text-muted)]">
              Newest updates first. Permanent trip history &mdash; tap any time to view exact IST timestamp.
            </p>
          </div>

          {activities.length === 0 ? (
            <EmptyState
              illustration="ledger"
              title="No activity recorded yet"
              description="Every added expense, settlement, dispute, or participant change shows up here."
            />
          ) : (
            <div className="space-y-2">
              {activities.map((act) => {
                const timeInfo = formatActivityTime(act.created_at);
                const summary = formatActivityDescription(act, {
                  currentUserId: user?.id,
                  nameMap: allKnownNameMap,
                });
                const isDailyAct =
                  isDailyMiniEvent || act.details?.event_kind === 'daily';

                return (
                  <div
                    key={act.id}
                    className="rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] px-3 py-2 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-3 min-w-0 shadow-ksl-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                      {isDailyAct ? <Badge variant="teal">Daily</Badge> : null}
                      <p className="text-xs sm:text-sm font-medium text-[var(--ksl-text-primary)] break-words min-w-0">
                        {summary}
                      </p>
                    </div>

                    <div className="text-right shrink-0 whitespace-nowrap pl-2">
                      <p className="text-xs font-semibold text-[var(--ksl-text-primary)] ksl-num">
                        {timeInfo.absolute}
                      </p>
                      <p className="text-[10px] text-[var(--ksl-text-muted)]">
                        {timeInfo.relative}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 4: PEOPLE */}
      {activeTab === 'people' ? (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
                People ({participants.length})
              </h2>
              <p className="text-xs text-[var(--ksl-text-muted)]">
                {isCreator
                  ? 'As trip creator, you can add people or remove anyone not yet part of an expense or settlement.'
                  : 'Only the trip creator can add or remove people.'}
              </p>
            </div>

            {isCreator && isOpen ? (
              <ThinButton
                variant="primary"
                onClick={() => setAddPeopleOpen(true)}
                aria-label="Add people to trip"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Add people</span>
              </ThinButton>
            ) : null}
          </div>

          <div className="space-y-2">
            {participants.map((person) => {
              const isMe = person.user_id === user?.id;
              const canTryRemove =
                isCreator && isOpen && !person.is_creator;
              const blockedByExpense = Boolean(person.has_expenses);

              return (
                <div
                  key={person.user_id}
                  className="rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-3 min-w-0 shadow-ksl-sm"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 truncate">
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name}
                      sizeClass="w-9 h-9 sm:w-10 sm:h-10 text-xs shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="font-semibold text-sm text-[var(--ksl-text-primary)] truncate">
                          {person.display_name}
                          {isMe ? ' (You)' : ''}
                        </p>
                        {person.is_creator ? (
                          <Badge variant="info">Host</Badge>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-[var(--ksl-text-muted)] truncate">
                        {formatRoleLabel(person.role)}
                        {blockedByExpense ? ' · In expenses' : ''}
                      </p>
                    </div>
                  </div>

                  {canTryRemove ? (
                    <ThinButton
                      variant={blockedByExpense ? 'secondary' : 'dangerSoft'}
                      disabled={blockedByExpense}
                      title={
                        blockedByExpense
                          ? 'Participants included in an expense or settlement cannot be removed'
                          : 'Remove participant'
                      }
                      onClick={() => setRemovePersonTarget(person)}
                    >
                      <UserMinus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{blockedByExpense ? 'In expense' : 'Remove'}</span>
                    </ThinButton>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Add / Edit Expense Full-Screen Sheet */}
      <ExpenseSheet
        open={expenseSheetOpen}
        eventId={event.id}
        eventDate={event.event_date}
        currentUserId={user?.id}
        participants={participants}
        editingExpense={editingExpense}
        onClose={() => {
          setExpenseSheetOpen(false);
          setEditingExpense(null);
        }}
        onSaved={() => {
          setExpenseSheetOpen(false);
          setEditingExpense(null);
          loadEventData();
        }}
      />

      {/* Settle Up Full-Screen Sheet */}
      <SettleUpSheet
        open={settleSheetState.open}
        eventId={event.id}
        eventName={event.name}
        currentUserId={user?.id}
        participants={participants}
        initialReceiverId={settleSheetState.receiverId}
        initialAmountPaise={settleSheetState.amountPaise}
        onClose={() =>
          setSettleSheetState({ open: false, receiverId: '', amountPaise: null })
        }
        onSaved={() => {
          setSettleSheetState({ open: false, receiverId: '', amountPaise: null });
          loadEventData();
        }}
      />

      {/* Raise / Reject / Resolve Dispute Sheet */}
      <DisputeSheet
        open={disputeSheetState.open}
        mode={disputeSheetState.mode}
        eventId={event.id}
        expense={disputeSheetState.expense}
        settlement={disputeSheetState.settlement}
        dispute={disputeSheetState.dispute}
        onClose={() =>
          setDisputeSheetState({
            open: false,
            mode: 'raise',
            expense: null,
            settlement: null,
            dispute: null,
          })
        }
        onSaved={() => {
          setDisputeSheetState({
            open: false,
            mode: 'raise',
            expense: null,
            settlement: null,
            dispute: null,
          });
          loadEventData();
        }}
      />

      {/* Add People Sheet */}
      <AddPeopleSheet
        open={addPeopleOpen}
        eventId={event.id}
        existingUserIds={existingParticipantIds}
        onClose={() => setAddPeopleOpen(false)}
        onAdded={() => {
          setAddPeopleOpen(false);
          loadEventData();
        }}
      />

      {/* Activity Log Sheet */}
      <SheetModal
        open={activitySheetOpen}
        onClose={() => setActivitySheetOpen(false)}
        title="Trip Activity"
        subtitle={`${event.name} · ${activities.length} updates`}
      >
        <div className="space-y-3 py-2">
          {activities.length === 0 ? (
            <EmptyState
              illustration="ledger"
              title="No activity recorded yet"
              description="Every added expense, settlement, dispute, or participant change shows up here."
            />
          ) : (
            <div className="space-y-2">
              {activities.map((act) => {
                const timeInfo = formatActivityTime(act.created_at);
                const summary = formatActivityDescription(act, {
                  currentUserId: user?.id,
                  nameMap: allKnownNameMap,
                });
                const isDailyAct =
                  isDailyMiniEvent || act.details?.event_kind === 'daily';

                return (
                  <div
                    key={act.id}
                    className="rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] px-3 py-2 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-3 min-w-0 shadow-ksl-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                      {isDailyAct ? <Badge variant="teal">Daily</Badge> : null}
                      <p className="text-xs sm:text-sm font-medium text-[var(--ksl-text-primary)] break-words min-w-0">
                        {summary}
                      </p>
                    </div>

                    <div className="text-right shrink-0 whitespace-nowrap pl-2">
                      <p className="text-xs font-semibold text-[var(--ksl-text-primary)] ksl-num">
                        {timeInfo.absolute}
                      </p>
                      <p className="text-[10px] text-[var(--ksl-text-muted)]">
                        {timeInfo.relative}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SheetModal>

      {/* Confirm Close / Reopen Event */}
      <ConfirmDialog
        open={statusDialogOpen}
        title={isOpen ? 'Close this trip?' : 'Reopen this trip?'}
        message={
          isOpen
            ? closeBlockersCount > 0
              ? `Before closing, please clear ${openDisputes.length} open dispute(s) and ${pendingSettlements.length} pending payment(s).`
              : 'Closing this trip marks it closed and read-only across all members\' views. No more expenses or settlements can be added until reopened, and outstanding pending balances will be cleared.'
            : 'Reopening lets participants add new expenses, record payments, and update their own expenses again.'
        }
        confirmLabel={isOpen ? 'Close trip for everyone' : 'Reopen trip'}
        destructive={false}
        busy={statusBusy}
        onCancel={() => setStatusDialogOpen(false)}
        onConfirm={handleToggleEventStatus}
      />

      {/* Confirm Delete Expense */}
      <ConfirmDialog
        open={Boolean(deleteExpenseTarget)}
        title="Delete this expense?"
        message={
          deleteExpenseTarget
            ? `Remove "${deleteExpenseTarget.title}" (${formatPaise(deleteExpenseTarget.amount_paise)}) from this trip and recalculate everyone's balance?`
            : ''
        }
        confirmLabel="Delete expense"
        destructive
        busy={deletingExpense}
        onCancel={() => setDeleteExpenseTarget(null)}
        onConfirm={handleConfirmDeleteExpense}
      />

      {/* Confirm Remove Person */}
      <ConfirmDialog
        open={Boolean(removePersonTarget)}
        title="Remove participant?"
        message={
          removePersonTarget
            ? `Remove ${removePersonTarget.display_name} from "${event.name}"? They will no longer see this trip.`
            : ''
        }
        confirmLabel="Remove"
        destructive
        busy={removingPerson}
        onCancel={() => setRemovePersonTarget(null)}
        onConfirm={handleConfirmRemovePerson}
      />
    </section>
  );
}
