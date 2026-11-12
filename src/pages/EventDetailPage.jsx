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
import { useAuth } from '../hooks/useAuth';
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
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-people-title"
    >
      <div className="w-full sm:max-w-md min-h-dvh max-h-dvh sm:min-h-0 sm:max-h-[85dvh] bg-[#FFFBF5] sm:bg-white sm:rounded-3xl border-0 sm:border border-[#EADFD2] shadow-xl flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-[#EADFD2] bg-[#FFF7EC] sm:bg-white flex items-center justify-between gap-3 safe-top safe-x">
          <div className="min-w-0">
            <h2
              id="add-people-title"
              className="text-lg font-extrabold text-[#231B15] truncate"
            >
              Add people to trip
            </h2>
            <p className="text-xs text-[#7A5438] truncate">
              Approved KSL members &amp; admins only
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close add people dialog"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5C4B3E] hover:bg-[#F7EFE4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 safe-x">
          {error ? (
            <div
              role="alert"
              className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm text-[#DC2626]"
            >
              <p className="font-semibold break-words">{error.message}</p>
              {error.code ? (
                <p className="text-[11px] opacity-80">Code: {error.code}</p>
              ) : null}
            </div>
          ) : null}

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7A5438] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search friends to add"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search friends..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base text-[#231B15]"
            />
          </div>

          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2.5 text-sm text-[#5C4B3E]">
              <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
              <span>Loading friends...</span>
            </div>
          ) : members.length === 0 ? (
            <div className="rounded-2xl border border-[#EADFD2] bg-white p-6 text-center text-sm text-[#5C4B3E]">
              Every approved KSL member is already in this trip.
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#EADFD2] bg-white p-6 text-center text-sm text-[#5C4B3E]">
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
                        ? 'bg-[#FFF7EC] border-[#E86A33]'
                        : 'bg-white border-[#EADFD2]'
                    }`}
                  >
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
                    <Avatar src={m.avatar_url} name={displayName} sizeClass="w-9 h-9 text-xs" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#231B15] truncate">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-[#7A5438]">
                        {formatRoleLabel(m.role)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-[#EADFD2] bg-[#FFF7EC] sm:bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 safe-bottom safe-x">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || selectedIds.length === 0}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Adding...</span>
              </>
            ) : (
              <span>Add selected ({selectedIds.length})</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EventDetailPage() {
  const { id: eventId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState('expenses'); // 'expenses' | 'balances' | 'settle' | 'activity' | 'people'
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
        .select('id, name, event_date, created_by, status, created_at')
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
      <div
        role="status"
        aria-live="polite"
        className="rounded-3xl bg-white border border-[#EADFD2] p-8 flex items-center justify-center gap-3 text-[#5C4B3E]"
      >
        <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
        <span className="text-sm font-medium">Loading trip details...</span>
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <section className="max-w-xl mx-auto space-y-4">
        <Link
          to="/expenses"
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Back to Expenses</span>
        </Link>

        <div
          role="alert"
          className="rounded-3xl bg-[#FEF2F2] border border-[#FECACA] p-6 space-y-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-start gap-2.5">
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
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#231B15] text-white font-semibold text-sm cursor-pointer"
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/expenses"
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>All Expenses</span>
        </Link>

        {isCreator ? (
          <div className="flex flex-wrap items-center gap-2">
            {!renaming ? (
              <button
                type="button"
                onClick={() => {
                  setRenameText(event.name);
                  setRenaming(true);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Rename</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setStatusDialogOpen(true)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                isOpen
                  ? 'bg-white border-[#D8C7B6] hover:bg-[#F7EFE4] text-[#231B15]'
                  : 'bg-[#DCF2E6] border-[#B7E1CA] hover:bg-[#CBEBD9] text-[#2D6A4F]'
              }`}
            >
              {isOpen ? (
                <>
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Close trip</span>
                </>
              ) : (
                <>
                  <LockOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Reopen trip</span>
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>

      {/* Trip Summary Header Card */}
      <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-6 shadow-xs space-y-4">
        {renaming ? (
          <form onSubmit={handleSaveRename} className="space-y-3">
            <label
              htmlFor="rename-event-input"
              className="block text-xs font-bold uppercase tracking-wide text-[#7A5438]"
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
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-none text-base font-bold text-[#231B15]"
                required
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={renameBusy}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold cursor-pointer"
                >
                  {renameBusy ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  disabled={renameBusy}
                  onClick={() => setRenaming(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] text-sm font-semibold text-[#231B15] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {isOpen ? (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFF2DF] text-[#B45309] text-xs font-bold">
                    Open
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFECE8] text-[#231B15] text-xs font-extrabold border border-[#D8C7B6]">
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Closed</span>
                  </span>
                )}

                {openDisputes.length > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-xs font-bold">
                    <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {openDisputes.length} open{' '}
                      {openDisputes.length === 1 ? 'dispute' : 'disputes'}
                    </span>
                  </span>
                ) : null}

                {pendingSettlements.length > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E5ECFA] text-[#2B54A3] text-xs font-bold">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {pendingSettlements.length} pending{' '}
                      {pendingSettlements.length === 1 ? 'payment' : 'payments'}
                    </span>
                  </span>
                ) : null}

                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5C4B3E]">
                  <Calendar className="w-3.5 h-3.5 text-[#7A5438]" aria-hidden="true" />
                  <span>{formatEventDate(event.event_date)}</span>
                </span>

                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5C4B3E]">
                  <Users className="w-3.5 h-3.5 text-[#7A5438]" aria-hidden="true" />
                  <span>{participants.length} people</span>
                </span>
              </div>

              <h1 className="text-[clamp(1.4rem,4vw,2rem)] font-extrabold text-[#231B15] leading-tight break-words">
                {event.name}
              </h1>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5438]">
                Total spent
              </p>
              <p className="text-xl sm:text-2xl font-extrabold text-[#231B15]">
                {formatPaise(totalEventSpendPaise)}
              </p>
            </div>
          </div>
        )}

        {!isOpen ? (
          <div
            role="status"
            className="rounded-2xl bg-[#F7EFE4] border border-[#EADFD2] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#4A3A2E]"
          >
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#7A5438]" aria-hidden="true" />
            <p className="break-words">
              <strong className="font-bold">Closed:</strong> This trip is read-only.
              {isCreator
                ? ' Reopen it above if you need to add or edit expenses, settle up, or change people.'
                : ' Only the creator can reopen it.'}
            </p>
          </div>
        ) : null}
      </div>

      {/* Inline Action Error Banner */}
      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start justify-between gap-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-start gap-2.5 min-w-0">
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
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-[#FEE2E2] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* 5 Scrollable Tabs (fits 320px+ with zero horizontal page overflow) */}
      <div
        role="tablist"
        aria-label="Trip sections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar p-1.5 rounded-2xl bg-[#F7EFE4] border border-[#EADFD2] max-w-full"
      >
        {[
          { id: 'expenses', label: 'Expenses', count: expenses.length, icon: Receipt },
          { id: 'balances', label: 'Balances', count: null, icon: IndianRupee },
          {
            id: 'settle',
            label: 'Settle up',
            count: pendingSettlements.length > 0 ? pendingSettlements.length : null,
            icon: ArrowLeftRight,
          },
          { id: 'activity', label: 'Activity', count: null, icon: History },
          { id: 'people', label: 'People', count: participants.length, icon: Users },
        ].map(({ id, label, count, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`shrink-0 min-h-[44px] px-3 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E86A33] text-white shadow-xs'
                  : 'text-[#4A3A2E] hover:bg-white/70'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              {count !== null ? (
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full font-extrabold ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-[#7A5438]'
                  }`}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXPENSES */}
      {activeTab === 'expenses' ? (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-[#231B15]">
              Expenses ({expenses.length})
            </h2>

            {isOpen ? (
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseSheetOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Add expense</span>
              </button>
            ) : null}
          </div>

          {expenses.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FDE8DC] text-[#C94F1D] flex items-center justify-center mx-auto">
                <Receipt className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <p className="font-extrabold text-[#231B15]">No expenses added yet</p>
                <p className="text-sm text-[#5C4B3E]">
                  {isOpen
                    ? 'Tap "Add expense" whenever someone pays for the group.'
                    : 'No expenses were recorded before this trip was closed.'}
                </p>
              </div>
              {isOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseSheetOpen(true);
                  }}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Add first expense</span>
                </button>
              ) : null}
            </div>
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
                  <article
                    key={ex.id}
                    className="rounded-3xl bg-white/95 border border-[#EADFD2] p-4 sm:p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-extrabold text-[#231B15] leading-snug break-words">
                            {ex.title}
                          </h3>
                          {splitMode !== 'equal' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3] text-[11px] font-bold">
                              {formatSplitTypeLabel(splitMode)}
                            </span>
                          ) : null}
                          {openExDisputes.length > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-[11px] font-bold">
                              <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                {openExDisputes.length} open{' '}
                                {openExDisputes.length === 1 ? 'dispute' : 'disputes'}
                              </span>
                            </span>
                          ) : null}
                        </div>

                        <p className="text-xs text-[#7A5438] flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>{formatEventDate(ex.expense_date)}</span>
                          <span>&bull;</span>
                          <span className="break-words">{payerSummary}</span>
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-base sm:text-lg font-extrabold text-[#231B15]">
                          {formatPaise(ex.amount_paise)}
                        </p>
                      </div>
                    </div>

                    {/* Item breakdown for by_item expenses */}
                    {splitMode === 'by_item' && items.length > 0 ? (
                      <div className="rounded-2xl bg-[#FAF5EE] border border-[#EADFD2] px-3 py-2.5 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#7A5438]">
                          Items
                        </p>
                        <ul className="space-y-1 text-xs text-[#231B15]">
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
                                  <span className="text-[#7A5438]">({who})</span>
                                </span>
                                <span className="font-bold shrink-0">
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
                                  ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#78350F]'
                                  : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-extrabold inline-flex items-center gap-1.5">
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
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDisputeSheetState({
                                        open: true,
                                        mode: 'resolve',
                                        expense: ex,
                                        settlement: null,
                                        dispute: d,
                                      })
                                    }
                                    className="min-h-[44px] px-3 py-1 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-xs font-bold text-[#2D6A4F] cursor-pointer"
                                  >
                                    Resolve dispute
                                  </button>
                                ) : null}
                              </div>
                              <p className="break-words">&ldquo;{d.reason}&rdquo;</p>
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

                    <div className="pt-2.5 border-t border-[#F2E9DF] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {mySplitRow ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFF7EC] border border-[#EADFD2] font-bold text-[#231B15]">
                            Your share: {formatPaise(mySharePaise)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F7EFE4] text-[#5C4B3E] font-medium">
                            Not in this split (₹0)
                          </span>
                        )}
                        <span className="text-[#7A5438]">
                          {formatSplitTypeLabel(splitMode)} &bull; {splits.length}{' '}
                          {splits.length === 1 ? 'person' : 'people'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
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
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#FFFBEB] hover:border-[#F59E0B]/60 text-[#7A5438] hover:text-[#B45309] inline-flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
                        </button>

                        {isMine && isOpen ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExpense(ex);
                                setExpenseSheetOpen(true);
                              }}
                              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-xs font-bold text-[#231B15] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteExpenseTarget(ex)}
                              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-xs font-bold text-[#DC2626] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 2: BALANCES */}
      {activeTab === 'balances' ? (
        <div role="tabpanel" className="space-y-5">
          <div className="rounded-3xl bg-[#FFF7EC] border border-[#EADFD2] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[#7A5438]">
                Total spent on trip
              </p>
              <p className="text-2xl font-extrabold text-[#231B15]">
                {formatPaise(totalEventSpendPaise)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-xs text-[#5C4B3E] max-w-xs break-words">
                Balances reflect confirmed payments only. Pending payments wait until receiver confirms.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('settle')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Go to Settle up</span>
              </button>
            </div>
          </div>

          {whoOwesWhomState.error ? (
            <div
              role="alert"
              className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm text-[#DC2626]"
            >
              {whoOwesWhomState.error}
            </div>
          ) : null}

          {/* Personalized "Your summary" */}
          <div className="space-y-2.5">
            <h2 className="text-base sm:text-lg font-extrabold text-[#231B15]">
              Your summary
            </h2>

            {myTransfers.length === 0 ? (
              <div className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 flex items-center gap-3 text-sm font-bold text-[#2D6A4F]">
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
                          ? 'bg-[#FEF2F2] border-[#FECACA]'
                          : 'bg-[#DCF2E6]/60 border-[#B7E1CA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {youOwe ? (
                          <ArrowUpRight className="w-5 h-5 text-[#DC2626] shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft className="w-5 h-5 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                        )}
                        <p
                          className={`text-sm sm:text-base font-extrabold break-words ${
                            youOwe ? 'text-[#B91C1C]' : 'text-[#2D6A4F]'
                          }`}
                        >
                          {youOwe
                            ? `You owe ${tr.to_name}`
                            : `${tr.from_name} owes you`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`text-base sm:text-lg font-extrabold ${
                            youOwe ? 'text-[#DC2626]' : 'text-[#2D6A4F]'
                          }`}
                        >
                          {formatPaise(tr.amount_paise)}
                        </span>
                        {youOwe && isOpen ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSettleSheetState({
                                open: true,
                                receiverId: tr.to_user_id,
                                amountPaise: tr.amount_paise,
                              })
                            }
                            className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-xs font-bold cursor-pointer"
                          >
                            Pay
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Group directional "Who owes whom" */}
          <div className="space-y-2.5">
            <h2 className="text-base sm:text-lg font-extrabold text-[#231B15]">
              Who owes whom
            </h2>

            {whoOwesWhomState.transfers.length === 0 ? (
              <div className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 text-sm text-[#5C4B3E]">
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
                          ? 'bg-[#FFF7EC] border-[#E86A33]/60'
                          : 'bg-white/95 border-[#EADFD2]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-sm sm:text-base text-[#231B15]">
                        <span className="font-extrabold break-words">{fromLabel}</span>
                        <span className="text-[#7A5438] text-xs sm:text-sm inline-flex items-center gap-1">
                          <span>owes</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </span>
                        <span className="font-extrabold break-words">{toLabel}</span>
                      </div>

                      <span className="text-sm sm:text-base font-extrabold text-[#C94F1D] shrink-0">
                        {formatPaise(tr.amount_paise)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Individual totals */}
          <div className="space-y-2.5">
            <h2 className="text-base sm:text-lg font-extrabold text-[#231B15]">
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
                  className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={row.avatar_url}
                      name={row.display_name}
                      sizeClass="w-11 h-11 text-sm"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm sm:text-base text-[#231B15] truncate">
                        {row.display_name}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-xs text-[#7A5438] break-words">
                        Paid {formatPaise(row.paid_paise || 0)} &bull; Share{' '}
                        {formatPaise(row.owed_paise || 0)}
                        {settledPaid > 0n ? ` · Settled ${formatPaise(settledPaid)}` : ''}
                        {settledRec > 0n ? ` · Received ${formatPaise(settledRec)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="self-start sm:self-center shrink-0">
                    {net > 0n ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#DCF2E6] text-[#2D6A4F] text-xs sm:text-sm font-extrabold">
                        <ArrowDownLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>gets back {formatPaise(net)}</span>
                      </span>
                    ) : net < 0n ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FEF2F2] text-[#DC2626] text-xs sm:text-sm font-extrabold">
                        <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>owes {formatPaise(-net)}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7EFE4] text-[#5C4B3E] text-xs sm:text-sm font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>settled</span>
                      </span>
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
              <h2 className="text-lg font-extrabold text-[#231B15]">Settle up</h2>
              <p className="text-xs text-[#7A5438]">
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
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-xs sm:text-sm font-bold text-[#231B15] inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Record a payment</span>
              </button>
            ) : null}
          </div>

          {/* Section 1: You should pay */}
          <div className="space-y-2.5">
            <h3 className="text-base font-extrabold text-[#231B15]">
              You should pay
            </h3>

            {myOutgoingTransfers.length === 0 ? (
              <div className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 flex items-center gap-3 text-sm font-semibold text-[#2D6A4F]">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>You don&apos;t owe anyone right now.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {myOutgoingTransfers.map((tr) => (
                  <div
                    key={`pay-${tr.to_user_id}`}
                    className="rounded-2xl bg-white/95 border border-[#FECACA] p-4 flex flex-wrap items-center justify-between gap-3 min-w-0"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm sm:text-base font-extrabold text-[#231B15] break-words">
                        Pay {tr.to_name}
                      </p>
                      <p className="text-base sm:text-lg font-extrabold text-[#DC2626]">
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
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Pay {formatPaise(tr.amount_paise)}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-[#7A5438]">
                        Trip closed
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: You will receive */}
          <div className="space-y-2.5">
            <h3 className="text-base font-extrabold text-[#231B15]">
              You will receive
            </h3>

            {myIncomingTransfers.length === 0 ? (
              <div className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 text-sm text-[#5C4B3E]">
                Nobody owes you money right now.
              </div>
            ) : (
              <div className="space-y-2">
                {myIncomingTransfers.map((tr) => (
                  <div
                    key={`recv-${tr.from_user_id}`}
                    className="rounded-2xl bg-[#DCF2E6]/50 border border-[#B7E1CA] p-4 flex flex-wrap items-center justify-between gap-2 min-w-0"
                  >
                    <p className="text-sm sm:text-base font-extrabold text-[#231B15] break-words">
                      {tr.from_name} pays you
                    </p>
                    <span className="text-base sm:text-lg font-extrabold text-[#2D6A4F] shrink-0">
                      {formatPaise(tr.amount_paise)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Pending payments awaiting confirmation */}
          <div className="space-y-2.5">
            <h3 className="text-base font-extrabold text-[#231B15]">
              Awaiting confirmation ({pendingSettlements.length})
            </h3>

            {pendingSettlements.length === 0 ? (
              <div className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 text-sm text-[#5C4B3E]">
                No pending payments waiting for confirmation.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingSettlements.map((s) => {
                  const iAmReceiver = s.to_user === user?.id;
                  const iAmPayer = s.from_user === user?.id;
                  const busy = settlementActionId === s.id;
                  const timeInfo = formatActivityTime(s.created_at);

                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-extrabold">
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Pending confirmation</span>
                            </span>
                            <span className="text-xs font-bold uppercase text-[#7A5438]">
                              {String(s.method || 'upi').toUpperCase()}
                            </span>
                            <span className="text-xs text-[#7A5438]">
                              {timeInfo.relative}
                            </span>
                          </div>
                          <p className="text-sm sm:text-base font-extrabold text-[#231B15] break-words">
                            {nameLabel(s.from_user)} &rarr; {nameLabel(s.to_user)}
                          </p>
                          {s.reference ? (
                            <p className="text-xs text-[#5C4B3E] break-all">
                              Ref: {s.reference}
                            </p>
                          ) : null}
                        </div>

                        <p className="text-base sm:text-lg font-extrabold text-[#231B15] shrink-0">
                          {formatPaise(s.amount_paise)}
                        </p>
                      </div>

                      {iAmReceiver || iAmPayer ? (
                        <div className="pt-2 border-t border-[#FDE68A] flex flex-wrap items-center gap-2">
                          {iAmReceiver ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleConfirmSettlement(s.id)}
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#24553F] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                {busy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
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
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] disabled:opacity-60 text-[#DC2626] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>Not received</span>
                              </button>
                            </>
                          ) : null}

                          {iAmPayer ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleCancelSettlement(s.id)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] disabled:opacity-60 text-[#231B15] text-xs sm:text-sm font-bold cursor-pointer"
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
          <div className="space-y-2.5">
            <h3 className="text-base font-extrabold text-[#231B15]">
              Payment history ({pastSettlements.length})
            </h3>

            {pastSettlements.length === 0 ? (
              <div className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 text-sm text-[#5C4B3E]">
                Confirmed, rejected, and cancelled payments appear here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pastSettlements.map((s) => {
                  const linkedDisputes = disputesBySettlement[s.id] || [];
                  const timeInfo = formatActivityTime(s.resolved_at || s.created_at);

                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {s.status === 'confirmed' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCF2E6] text-[#2D6A4F] text-xs font-extrabold">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Confirmed</span>
                              </span>
                            ) : s.status === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] text-xs font-extrabold">
                                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Not received</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFECE8] text-[#5C4B3E] text-xs font-bold">
                                <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Cancelled</span>
                              </span>
                            )}
                            <span className="text-xs font-bold uppercase text-[#7A5438]">
                              {String(s.method || 'upi').toUpperCase()}
                            </span>
                            <span className="text-xs text-[#7A5438]">
                              {timeInfo.absolute || timeInfo.relative}
                            </span>
                          </div>

                          <p className="text-sm font-extrabold text-[#231B15] break-words">
                            {nameLabel(s.from_user)} &rarr; {nameLabel(s.to_user)}
                          </p>
                          {s.reference ? (
                            <p className="text-xs text-[#7A5438] break-all">
                              Ref: {s.reference}
                            </p>
                          ) : null}
                        </div>

                        <p className="text-base font-extrabold text-[#231B15] shrink-0">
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
                                ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#78350F]'
                                : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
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
                                  className="min-h-[44px] px-3 py-1 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-xs font-bold text-[#2D6A4F] cursor-pointer"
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
            <h2 className="text-lg font-extrabold text-[#231B15]">
              Activity ({activities.length})
            </h2>
            <p className="text-xs text-[#7A5438]">
              Newest updates first. Permanent trip history &mdash; tap any time to view exact IST timestamp.
            </p>
          </div>

          {activities.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 text-center text-sm text-[#5C4B3E]">
              No activity recorded yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {activities.map((act) => {
                const timeInfo = formatActivityTime(act.created_at);
                const showExact = Boolean(expandedTimestamps[act.id]);
                const summary = formatActivityDescription(act, {
                  currentUserId: user?.id,
                  nameMap: allKnownNameMap,
                });

                return (
                  <div
                    key={act.id}
                    className="rounded-2xl bg-white/95 border border-[#EADFD2] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0"
                  >
                    <p className="text-sm font-semibold text-[#231B15] break-words min-w-0">
                      {summary}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTimestamps((prev) => ({
                          ...prev,
                          [act.id]: !prev[act.id],
                        }))
                      }
                      aria-expanded={showExact}
                      className="min-h-[44px] px-2.5 py-1 rounded-xl bg-[#FAF5EE] hover:bg-[#F3E9DB] text-xs font-semibold text-[#7A5438] self-start sm:self-center shrink-0 cursor-pointer"
                    >
                      {showExact ? timeInfo.absolute : timeInfo.relative}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 5: PEOPLE */}
      {activeTab === 'people' ? (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#231B15]">
                People ({participants.length})
              </h2>
              <p className="text-xs text-[#7A5438]">
                {isCreator
                  ? 'As trip creator, you can add people or remove anyone not yet part of an expense or settlement.'
                  : 'Only the trip creator can add or remove people.'}
              </p>
            </div>

            {isCreator && isOpen ? (
              <button
                type="button"
                onClick={() => setAddPeopleOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Add people</span>
              </button>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {participants.map((person) => {
              const isMe = person.user_id === user?.id;
              const canTryRemove =
                isCreator && isOpen && !person.is_creator;
              const blockedByExpense = Boolean(person.has_expenses);

              return (
                <div
                  key={person.user_id}
                  className="rounded-2xl bg-white/95 border border-[#EADFD2] p-4 flex flex-wrap items-center justify-between gap-3 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name}
                      sizeClass="w-11 h-11 text-sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-extrabold text-sm sm:text-base text-[#231B15] truncate">
                          {person.display_name}
                          {isMe ? ' (You)' : ''}
                        </p>
                        {person.is_creator ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3]">
                            Creator
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#7A5438]">
                        {formatRoleLabel(person.role)}
                        {blockedByExpense ? ' · Has expenses or payments' : ''}
                      </p>
                    </div>
                  </div>

                  {canTryRemove ? (
                    <button
                      type="button"
                      disabled={blockedByExpense}
                      title={
                        blockedByExpense
                          ? 'Participants included in an expense or settlement cannot be removed'
                          : 'Remove participant'
                      }
                      onClick={() => setRemovePersonTarget(person)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 ${
                        blockedByExpense
                          ? 'bg-[#F7EFE4] border-[#EADFD2] text-[#8C7461] cursor-not-allowed'
                          : 'bg-[#FEF2F2] border-[#FECACA] hover:bg-[#FEE2E2] text-[#DC2626] cursor-pointer'
                      }`}
                    >
                      <UserMinus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{blockedByExpense ? 'In expense' : 'Remove'}</span>
                    </button>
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

      {/* Confirm Close / Reopen Event */}
      <ConfirmDialog
        open={statusDialogOpen}
        title={isOpen ? 'Close this trip?' : 'Reopen this trip?'}
        message={
          isOpen
            ? closeBlockersCount > 0
              ? `Before closing, please clear ${openDisputes.length} open dispute(s) and ${pendingSettlements.length} pending payment(s).`
              : 'Closing marks this trip as read-only so no one can add, edit, or settle expenses until you reopen it.'
            : 'Reopening lets participants add new expenses, record payments, and update their own expenses again.'
        }
        confirmLabel={isOpen ? 'Close trip' : 'Reopen trip'}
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
