import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Flag,
  History,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import Avatar from './Avatar';
import ConfirmDialog from './ConfirmDialog';
import DisputeSheet from './DisputeSheet';
import SettleUpSheet from './SettleUpSheet';
import { Badge, SheetModal, getButtonClasses } from './ui';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import {
  formatDailyError,
  formatIstTimeLabel,
} from '../lib/dailyHelpers';
import { getDailyTemplate } from '../lib/dailyTemplates';
import {
  formatActivityDescription,
  formatActivityTime,
  formatEventDate,
  formatSplitTypeLabel,
} from '../lib/eventHelpers';
import { computeWhoOwesWhom, formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

export default function DailyDetailSheet({
  open,
  entry, // timeline entry { expense_id, event_id, title, category, spent_at, amount_paise, ... }
  currentUserId,
  onClose,
  onEdit, // (fullExpenseWithParticipants) => void
  onChanged, // () => void after delete / settle / dispute mutation
}) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [participants, setParticipants] = useState([]);
  const [expense, setExpense] = useState(null);
  const [balances, setBalances] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [activities, setActivities] = useState([]);
  const [extraNameMap, setExtraNameMap] = useState({});
  const [expandedTimestamps, setExpandedTimestamps] = useState({});

  const [settlementActionId, setSettlementActionId] = useState(null);
  const [settleSheetState, setSettleSheetState] = useState({
    open: false,
    receiverId: '',
    amountPaise: null,
  });
  const [disputeSheetState, setDisputeSheetState] = useState({
    open: false,
    mode: 'raise',
    expense: null,
    settlement: null,
    batch: null,
    dispute: null,
  });
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!open || !entry?.event_id || !supabase) return;
    setLoading(true);
    setLoadError(null);
    setActionError(null);

    try {
      const [partRes, expRes, balRes, settleRes, dispRes, actRes] = await Promise.all([
        supabase.rpc('get_event_participants', { p_event_id: entry.event_id }),
        supabase
          .from('expenses')
          .select(
            'id, event_id, title, category, note, spent_at, amount_paise, expense_date, created_by, created_at, split_type, split_input, expense_payers(user_id, paid_paise), expense_splits(user_id, share_paise, split_type), expense_items(id, name, amount_paise, assigned_user_ids, position)'
          )
          .eq('event_id', entry.event_id)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(1),
        supabase.rpc('get_event_balances', { p_event_id: entry.event_id }),
        supabase
          .from('settlements')
          .select('id, event_id, batch_id, from_user, to_user, amount_paise, method, status, reference, created_at, resolved_at')
          .eq('event_id', entry.event_id)
          .order('created_at', { ascending: false }),
        supabase
          .from('expense_disputes')
          .select('id, event_id, expense_id, settlement_id, raised_by, reason, status, resolution_note, resolved_by, created_at, resolved_at')
          .eq('event_id', entry.event_id)
          .order('created_at', { ascending: false }),
        supabase
          .from('event_activity')
          .select('id, event_id, actor_id, action, entity_type, entity_id, details, created_at')
          .eq('event_id', entry.event_id)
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
        setLoadError(formatDailyError(firstErr, 'Could not load entry details.'));
        return;
      }

      const partList = Array.isArray(partRes.data) ? partRes.data : [];
      const actList = Array.isArray(actRes.data) ? actRes.data : [];
      const dispList = Array.isArray(dispRes.data) ? dispRes.data : [];
      const expRow = Array.isArray(expRes.data) ? expRes.data[0] || null : null;

      if (!expRow) {
        setLoadError({
          message: 'This daily expense was deleted or is no longer available.',
          code: 'NOT_FOUND',
        });
        return;
      }

      const participantIds = new Set(partList.map((p) => p.user_id));
      const missingIds = new Set();
      for (const a of actList) {
        if (a.actor_id && !participantIds.has(a.actor_id)) missingIds.add(a.actor_id);
      }
      for (const d of dispList) {
        if (d.raised_by && !participantIds.has(d.raised_by)) missingIds.add(d.raised_by);
        if (d.resolved_by && !participantIds.has(d.resolved_by)) missingIds.add(d.resolved_by);
      }

      const extraNames = {};
      if (missingIds.size > 0) {
        const { data: extraProfiles } = await supabase
          .from('profiles')
          .select('id, display_name')
          .in('id', [...missingIds]);
        for (const prof of extraProfiles || []) {
          extraNames[prof.id] = prof.display_name?.trim() || 'KSL Friend';
        }
      }

      setParticipants(partList);
      setExpense(expRow);
      setBalances(Array.isArray(balRes.data) ? balRes.data : []);
      setSettlements(Array.isArray(settleRes.data) ? settleRes.data : []);
      setDisputes(dispList);
      setActivities(actList);
      setExtraNameMap(extraNames);
    } catch (err) {
      setLoadError(formatDailyError(err, 'Could not load entry details.'));
    } finally {
      setLoading(false);
    }
  }, [open, entry?.event_id]);

  useEffect(() => {
    if (open) {
      loadDetail();
    }
  }, [open, loadDetail]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (
        e.key === 'Escape' &&
        !deleting &&
        !settleSheetState.open &&
        !disputeSheetState.open &&
        !deleteConfirmOpen
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    open,
    deleting,
    settleSheetState.open,
    disputeSheetState.open,
    deleteConfirmOpen,
    onClose,
  ]);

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

  const myOutgoingTransfers = useMemo(
    () => whoOwesWhomState.transfers.filter((t) => t.from_user_id === currentUserId),
    [whoOwesWhomState.transfers, currentUserId]
  );

  const pendingSettlements = useMemo(
    () => settlements.filter((s) => s.status === 'pending'),
    [settlements]
  );
  const pastSettlements = useMemo(
    () => settlements.filter((s) => s.status !== 'pending'),
    [settlements]
  );

  const disputesBySettlement = useMemo(() => {
    const map = {};
    for (const d of disputes) {
      if (!d.settlement_id) continue;
      if (!map[d.settlement_id]) map[d.settlement_id] = [];
      map[d.settlement_id].push(d);
    }
    return map;
  }, [disputes]);

  if (!open || !entry) return null;

  const tpl = getDailyTemplate(expense?.category || entry.category);
  const CategoryIcon = tpl.icon;
  const isCreator = Boolean(expense && currentUserId && expense.created_by === currentUserId);

  function nameLabel(uid) {
    if (uid === currentUserId) return 'You';
    return allKnownNameMap[uid] || 'KSL Friend';
  }

  async function handleConfirmSettlement(settlementRow) {
    if (!supabase || !settlementRow) return;
    setActionError(null);
    setSettlementActionId(settlementRow.id);
    try {
      const { error } = settlementRow.batch_id
        ? await supabase.rpc('confirm_batch', {
            p_batch_id: settlementRow.batch_id,
          })
        : await supabase.rpc('confirm_settlement', {
            p_settlement_id: settlementRow.id,
          });
      if (error) {
        setActionError(formatDailyError(error, 'Could not confirm this payment.'));
        return;
      }
      emitSettleUpdated();
      await loadDetail();
      onChanged?.();
    } catch (err) {
      setActionError(formatDailyError(err, 'Could not confirm this payment.'));
    } finally {
      setSettlementActionId(null);
    }
  }

  async function handleCancelSettlement(settlementRow) {
    if (!supabase || !settlementRow) return;
    setActionError(null);
    setSettlementActionId(settlementRow.id);
    try {
      const { error } = settlementRow.batch_id
        ? await supabase.rpc('cancel_batch', {
            p_batch_id: settlementRow.batch_id,
          })
        : await supabase.rpc('cancel_settlement', {
            p_settlement_id: settlementRow.id,
          });
      if (error) {
        setActionError(formatDailyError(error, 'Could not cancel this payment.'));
        return;
      }
      emitSettleUpdated();
      await loadDetail();
      onChanged?.();
    } catch (err) {
      setActionError(formatDailyError(err, 'Could not cancel this payment.'));
    } finally {
      setSettlementActionId(null);
    }
  }

  async function handleDeleteConfirmed() {
    if (!expense?.id || !supabase) return;
    setDeleting(true);
    setActionError(null);
    try {
      const { error } = await supabase.rpc('delete_expense', {
        p_expense_id: expense.id,
      });
      if (error) {
        setActionError(formatDailyError(error, 'Could not delete this entry.'));
        setDeleteConfirmOpen(false);
        return;
      }
      setDeleteConfirmOpen(false);
      onChanged?.();
      onClose();
    } catch (err) {
      setActionError(formatDailyError(err, 'Could not delete this entry.'));
      setDeleteConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  const paidByMap = new Map(
    (expense?.expense_payers || []).map((p) => [p.user_id, p.paid_paise])
  );
  const splitShareMap = new Map(
    (expense?.expense_splits || []).map((s) => [s.user_id, s.share_paise])
  );
  const expenseItems = [...(expense?.expense_items || [])].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0)
  );

  return (
    <>
      <SheetModal
        open={open}
        titleId="daily-detail-sheet-title"
        title={
          <span className="inline-flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0">
              <CategoryIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="truncate">{expense?.title || entry.title}</span>
          </span>
        }
        subtitle={`${formatIstTimeLabel(expense?.spent_at || entry.spent_at)} IST · ${formatEventDate(
          expense?.expense_date
        )}`}
        onClose={onClose}
        closeLabel="Close daily expense details"
        maxWidthClass="sm:max-w-2xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
            >
              Close
            </button>

            {!loading && expense ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDisputeSheetState({
                      open: true,
                      mode: 'raise',
                      expense,
                      settlement: null,
                      dispute: null,
                    })
                  }
                  className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  <Flag className="w-5 h-5 shrink-0 text-[var(--ksl-warn-text)]" aria-hidden="true" />
                  <span>Raise concern</span>
                </button>

                {isCreator ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit({ ...expense, participants })}
                      className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                    >
                      <Pencil className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmOpen(true)}
                      className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
                    >
                      <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        }
      >
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
            <span>Loading daily expense...</span>
          </div>
        ) : loadError || !expense ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 space-y-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="font-semibold break-words">
                {loadError?.message || 'Entry could not be loaded.'}
              </p>
            </div>
            <button
              type="button"
              onClick={loadDetail}
              className={getButtonClasses({ variant: 'danger', size: 'sm' })}
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {actionError ? (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start justify-between gap-2 text-sm text-[var(--ksl-danger-text)]"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="font-semibold break-words">{actionError.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Dismiss error"
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ) : null}

            {/* Summary Header */}
            <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="saffron">{tpl.label}</Badge>
                    <Badge variant="info">{formatSplitTypeLabel(expense.split_type)}</Badge>
                    <Badge variant="neutral" icon={Users} className="ksl-num">
                      {participants.length} {participants.length === 1 ? 'person' : 'people'}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--ksl-text-secondary)] break-words">
                    With {participants.map((p) => nameLabel(p.user_id)).join(', ')}
                  </p>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                    Total bill
                  </p>
                  <p className="text-2xl font-semibold text-[var(--ksl-text-primary)] ksl-num">
                    {formatPaise(expense.amount_paise)}
                  </p>
                </div>
              </div>

              {expense.note ? (
                <p className="text-sm text-[var(--ksl-text-primary)] bg-[var(--ksl-surface)] border border-[var(--ksl-border)] rounded-xl px-3 py-2 break-words">
                  {expense.note}
                </p>
              ) : null}
            </div>

            {/* By-item breakdown if split by item */}
            {expense.split_type === 'by_item' && expenseItems.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)]">Items</h3>
                <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] divide-y divide-[var(--ksl-border)]">
                  {expenseItems.map((it) => (
                    <div
                      key={it.id}
                      className="px-3.5 py-2.5 flex items-baseline justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[var(--ksl-text-primary)] break-words">
                          {it.name}
                        </span>{' '}
                        <span className="text-[var(--ksl-text-secondary)] break-words">
                          ({(it.assigned_user_ids || []).map((uid) => nameLabel(uid)).join(', ')})
                        </span>
                      </div>
                      <span className="font-semibold text-[var(--ksl-text-primary)] shrink-0 ksl-num">
                        {formatPaise(it.amount_paise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Who owes whom + Settle actions (reuses computeWhoOwesWhom + SettleUpSheet) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)]">
                  Who pays whom
                </h3>

                {participants.length > 1 ? (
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
                    <span>Record payment</span>
                  </button>
                ) : null}
              </div>

              {whoOwesWhomState.error ? (
                <p className="text-xs text-[var(--ksl-danger-text)]">
                  {whoOwesWhomState.error}
                </p>
              ) : null}

              {whoOwesWhomState.transfers.length === 0 ? (
                <div className="rounded-2xl bg-[var(--ksl-accent-soft)] border border-[var(--ksl-border)] px-4 py-3 flex items-center gap-3 text-sm font-bold text-[var(--ksl-accent-text)]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>All settled up for this entry.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {whoOwesWhomState.transfers.map((tr) => {
                    const youOwe = tr.from_user_id === currentUserId;
                    const owedToYou = tr.to_user_id === currentUserId;

                    return (
                      <div
                        key={`${tr.from_user_id}->${tr.to_user_id}`}
                        className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                          youOwe
                            ? 'bg-[var(--ksl-danger-soft)] border-[var(--ksl-danger-border)]'
                            : owedToYou
                              ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-border)]'
                              : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-sm min-w-0">
                          {youOwe ? (
                            <ArrowUpRight className="w-5 h-5 text-[var(--ksl-danger-text)] shrink-0" aria-hidden="true" />
                          ) : owedToYou ? (
                            <ArrowDownLeft className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                          ) : null}
                          <span className="font-semibold text-[var(--ksl-text-primary)] break-words">
                            {youOwe ? 'You' : tr.from_name}
                          </span>
                          <span className="text-xs text-[var(--ksl-text-secondary)] inline-flex items-center gap-1">
                            <span>{youOwe ? 'owe' : 'owes'}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </span>
                          <span className="font-semibold text-[var(--ksl-text-primary)] break-words">
                            {owedToYou ? 'You' : tr.to_name}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-semibold text-[var(--ksl-text-primary)] ksl-num">
                            {formatPaise(tr.amount_paise)}
                          </span>
                          {youOwe ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSettleSheetState({
                                  open: true,
                                  receiverId: tr.to_user_id,
                                  amountPaise: tr.amount_paise,
                                })
                              }
                              className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                            >
                              Settle / Pay
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pending & Past Settlements */}
            {pendingSettlements.length > 0 || pastSettlements.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)]">
                  Payments ({settlements.length})
                </h3>

                <div className="space-y-2">
                  {pendingSettlements.map((s) => {
                    const iAmReceiver = s.to_user === currentUserId;
                    const iAmPayer = s.from_user === currentUserId;
                    const busy = settlementActionId === s.id;
                    return (
                      <div
                        key={s.id}
                        className="rounded-2xl bg-[var(--ksl-warn-soft)] border border-[var(--ksl-border-strong)] p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="warn" icon={Clock}>
                                Pending
                              </Badge>
                              {s.batch_id ? <Badge variant="info">Batch</Badge> : null}
                              <span className="text-xs font-bold uppercase text-[var(--ksl-text-muted)]">
                                {String(s.method || 'upi').toUpperCase()}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-[var(--ksl-text-primary)] break-words">
                              {nameLabel(s.from_user)} &rarr; {nameLabel(s.to_user)}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-[var(--ksl-text-primary)] ksl-num">
                            {formatPaise(s.amount_paise)}
                          </span>
                        </div>

                        {iAmReceiver || iAmPayer ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {iAmReceiver ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleConfirmSettlement(s)}
                                  className={getButtonClasses({ variant: 'teal', size: 'sm' })}
                                >
                                  <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                                  <span>{s.batch_id ? 'Confirm batch' : 'Confirm received'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setDisputeSheetState({
                                      open: true,
                                      mode: 'reject',
                                      expense: null,
                                      settlement: s.batch_id ? null : s,
                                      batch: s.batch_id
                                        ? { id: s.batch_id, amount_paise: s.amount_paise }
                                        : null,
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
                                onClick={() => handleCancelSettlement(s)}
                                className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                              >
                                {busy
                                  ? 'Cancelling...'
                                  : s.batch_id
                                    ? 'Cancel batch'
                                    : 'Cancel payment'}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  {pastSettlements.map((s) => {
                    const linkedDisputes = disputesBySettlement[s.id] || [];
                    return (
                      <div
                        key={s.id}
                        className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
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
                            </div>
                            <p className="text-sm font-bold text-[var(--ksl-text-primary)] break-words">
                              {nameLabel(s.from_user)} &rarr; {nameLabel(s.to_user)}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-[var(--ksl-text-primary)] ksl-num">
                            {formatPaise(s.amount_paise)}
                          </span>
                        </div>
                        {linkedDisputes.map((d) => (
                          <p key={d.id} className="text-xs text-[var(--ksl-warn-text)] break-words">
                            {d.status === 'open'
                              ? `Dispute (${nameLabel(d.raised_by)}): "${d.reason}"`
                              : `Resolved: "${d.resolution_note}"`}
                          </p>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Disputes on this entry */}
            {disputes.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)]">
                  Concerns &amp; disputes ({disputes.length})
                </h3>
                {disputes.map((d) => {
                  const isOpenDispute = d.status === 'open';
                  return (
                    <div
                      key={d.id}
                      className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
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
                              <span>Open &bull; raised by {nameLabel(d.raised_by)}</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Resolved by {nameLabel(d.resolved_by)}</span>
                            </>
                          )}
                        </span>

                        {isOpenDispute && isCreator ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDisputeSheetState({
                                open: true,
                                mode: 'resolve',
                                expense,
                                settlement: null,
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
                      <p className="text-sm text-[var(--ksl-text-primary)] break-words">
                        &ldquo;{d.reason}&rdquo;
                      </p>
                      {!isOpenDispute && d.resolution_note ? (
                        <p className="font-semibold break-words">Note: {d.resolution_note}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* Paid & Share per participant */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)]">
                People in this entry
              </h3>
              <div className="space-y-2">
                {participants.map((p) => {
                  const paid = paidByMap.get(p.user_id) || 0;
                  const share = splitShareMap.get(p.user_id) || 0;
                  const label = nameLabel(p.user_id);

                  return (
                    <div
                      key={p.user_id}
                      className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={p.avatar_url} name={p.display_name} sizeClass="w-9 h-9 text-xs" />
                        <span className="font-bold text-sm text-[var(--ksl-text-primary)] truncate">
                          {label}
                        </span>
                      </div>
                      <div className="text-right text-xs ksl-num shrink-0">
                        <p className="font-bold text-[var(--ksl-text-primary)]">
                          Share {formatPaise(share)}
                        </p>
                        {paid > 0 ? (
                          <p className="font-semibold text-[var(--ksl-accent-text)]">
                            Paid {formatPaise(paid)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Activity Log with explicit "Daily" badge */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5">
                <History className="w-5 h-5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                <span>Activity log ({activities.length})</span>
              </h3>

              {activities.length === 0 ? (
                <p className="text-xs text-[var(--ksl-text-secondary)]">No activity yet.</p>
              ) : (
                <div className="space-y-2">
                  {activities.map((act) => {
                    const timeInfo = formatActivityTime(act.created_at);
                    const showExact = Boolean(expandedTimestamps[act.id]);
                    const summary = formatActivityDescription(act, {
                      currentUserId,
                      nameMap: allKnownNameMap,
                    });

                    return (
                      <div
                        key={act.id}
                        className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <Badge variant="teal">Daily</Badge>
                          <p className="text-xs sm:text-sm font-semibold text-[var(--ksl-text-primary)] break-words min-w-0">
                            {summary}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTimestamps((prev) => ({
                              ...prev,
                              [act.id]: !prev[act.id],
                            }))
                          }
                          aria-expanded={showExact}
                          className="min-h-[44px] px-3 py-1 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-xs font-semibold text-[var(--ksl-text-secondary)] self-start sm:self-center shrink-0 cursor-pointer ksl-num"
                        >
                          {showExact ? timeInfo.absolute : timeInfo.relative}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </SheetModal>

      {/* Reused Settle Up Sheet */}
      {expense ? (
        <SettleUpSheet
          open={settleSheetState.open}
          eventId={entry.event_id}
          eventName={expense.title}
          currentUserId={currentUserId}
          participants={participants}
          initialReceiverId={settleSheetState.receiverId}
          initialAmountPaise={settleSheetState.amountPaise}
          onClose={() =>
            setSettleSheetState({ open: false, receiverId: '', amountPaise: null })
          }
          onSaved={() => {
            setSettleSheetState({ open: false, receiverId: '', amountPaise: null });
            loadDetail();
            onChanged?.();
          }}
        />
      ) : null}

      {/* Reused Dispute Sheet */}
      <DisputeSheet
        open={disputeSheetState.open}
        mode={disputeSheetState.mode}
        eventId={entry.event_id}
        expense={disputeSheetState.expense}
        settlement={disputeSheetState.settlement}
        batch={disputeSheetState.batch}
        dispute={disputeSheetState.dispute}
        onClose={() =>
          setDisputeSheetState({
            open: false,
            mode: 'raise',
            expense: null,
            settlement: null,
            batch: null,
            dispute: null,
          })
        }
        onSaved={() => {
          setDisputeSheetState({
            open: false,
            mode: 'raise',
            expense: null,
            settlement: null,
            batch: null,
            dispute: null,
          });
          loadDetail();
          onChanged?.();
        }}
      />

      {/* Delete Daily Entry Confirmation */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete this daily expense?"
        message={
          expense
            ? `Remove "${expense.title}" (${formatPaise(
                expense.amount_paise
              )}) from today's timeline and recalculate everyone's balance?`
            : ''
        }
        confirmLabel="Delete entry"
        destructive
        busy={deleting}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteConfirmed}
      />
    </>
  );
}

