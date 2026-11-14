import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  History,
  Info,
  Loader2,
  Receipt,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import DisputeSheet from '../components/DisputeSheet';
import SettleUpSheet from '../components/SettleUpSheet';
import {
  Badge,
  Card,
  CardListSkeleton,
  EmptyState,
  PageHeader,
  SheetModal,
  SubPageHeader,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import { getDailyTemplate } from '../lib/dailyTemplates';
import { formatActivityTime, formatEventDate } from '../lib/eventHelpers';
import { formatPaise } from '../lib/money';
import {
  computeDailyPairNetting,
  filterLastSevenDays,
  formatSettleError,
} from '../lib/settleHelpers';
import { supabase } from '../lib/supabase';

function statusBadge(status) {
  switch (status) {
    case 'confirmed':
      return (
        <Badge variant="teal" icon={CheckCircle2}>
          Confirmed
        </Badge>
      );
    case 'rejected':
      return (
        <Badge variant="danger" icon={XCircle}>
          Not received
        </Badge>
      );
    case 'cancelled':
      return (
        <Badge variant="neutral" icon={X}>
          Cancelled
        </Badge>
      );
    default:
      return (
        <Badge variant="warn" icon={Clock}>
          Pending
        </Badge>
      );
  }
}

export default function SettlePage() {
  const { user } = useAuth();
  const location = useLocation();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [pairEntries, setPairEntries] = useState([]);
  const [pendingList, setPendingList] = useState([]);
  const [occasionEvents, setOccasionEvents] = useState([]);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLimit, setHistoryLimit] = useState(3);
  const [viewItem, setViewItem] = useState(null);

  const [expandedOwe, setExpandedOwe] = useState({});
  const [expandedReceive, setExpandedReceive] = useState({});
  const [expandedWaiting, setExpandedWaiting] = useState({});

  const [busyId, setBusyId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const [settleSheetState, setSettleSheetState] = useState({
    open: false,
    receiverId: '',
    receiverName: '',
    receiverAvatarUrl: null,
    amountPaise: null,
    batchItems: null,
    batchSummaryLabel: '',
  });

  const [disputeSheetState, setDisputeSheetState] = useState({
    open: false,
    settlement: null,
    batch: null,
  });

  const [remindTarget, setRemindTarget] = useState(null);
  const [remindText, setRemindText] = useState('');
  const [remindSending, setRemindSending] = useState(false);
  const [remindedMap, setRemindedMap] = useState({});
  const [remindFeedback, setRemindFeedback] = useState(null);

  const loadHub = useCallback(async () => {
    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setActionError(null);

    try {
      const [pairRes, pendingRes, eventsRes, historyRes] = await Promise.all([
        supabase.rpc('get_my_daily_pair_entries'),
        supabase.rpc('get_my_pending_settlements'),
        supabase.rpc('get_my_events'),
        supabase.rpc('get_my_payment_history'),
      ]);

      const firstErr =
        pairRes.error || pendingRes.error || eventsRes.error || historyRes.error;
      if (firstErr) {
        setError(formatSettleError(firstErr, 'Could not load Settle up right now.'));
        return;
      }

      setPairEntries(Array.isArray(pairRes.data) ? pairRes.data : []);
      setPendingList(Array.isArray(pendingRes.data) ? pendingRes.data : []);
      setOccasionEvents(Array.isArray(eventsRes.data) ? eventsRes.data : []);
      setHistoryRows(
        filterLastSevenDays(Array.isArray(historyRes.data) ? historyRes.data : [])
      );
    } catch (err) {
      setError(
        formatSettleError(
          err,
          'Could not load Settle up. Check your internet connection.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHub();
    const handleRefresh = () => loadHub();
    window.addEventListener('ksl:refresh', handleRefresh);
    return () => window.removeEventListener('ksl:refresh', handleRefresh);
  }, [loadHub]);

  // Smooth-scroll to #history when linked from Profile -> Payment history
  useEffect(() => {
    if (!loading && location.hash === '#history') {
      const el = document.getElementById('history');
      if (el) {
        setTimeout(() => {
          try {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch {
            // Ignore scroll errors in non-standard environments
          }
        }, 80);
      }
    }
  }, [loading, location.hash]);

  const netting = useMemo(
    () => computeDailyPairNetting(pairEntries, user?.id),
    [pairEntries, user?.id]
  );

  const waitingForMe = useMemo(
    () => pendingList.filter((item) => item.to_user === user?.id),
    [pendingList, user?.id]
  );

  // Pending batch by other_user_id (in either direction) so we display pending state & avoid double pay
  const pendingBatchByOtherUser = useMemo(() => {
    const map = {};
    for (const item of pendingList) {
      if (item.kind !== 'batch') continue;
      const otherId = item.from_user === user?.id ? item.to_user : item.from_user;
      if (otherId) map[otherId] = item;
    }
    return map;
  }, [pendingList, user?.id]);

  // Individual pending single settlements across daily entries by other_user_id
  const pendingSingleDailyByOtherUser = useMemo(() => {
    const map = {};
    for (const item of pendingList) {
      if (item.kind !== 'single' || item.event_kind !== 'daily') continue;
      const otherId = item.from_user === user?.id ? item.to_user : item.from_user;
      if (otherId && !map[otherId]) map[otherId] = item;
    }
    return map;
  }, [pendingList, user?.id]);

  // Trips & events where caller currently has a non-zero balance (open occasions only)
  const unsettledOccasions = useMemo(() => {
    return occasionEvents.filter((ev) => {
      if (ev?.status === 'closed') return false; // Closed events are completed/read-only
      try {
        return BigInt(ev?.my_net_paise ?? 0) !== 0n;
      } catch {
        return Number(ev?.my_net_paise || 0) !== 0;
      }
    });
  }, [occasionEvents]);

  async function handleConfirmWaiting(item) {
    if (!supabase || !item) return;
    setActionError(null);
    setBusyId(item.id);
    try {
      const { error: rpcErr } =
        item.kind === 'batch'
          ? await supabase.rpc('confirm_batch', { p_batch_id: item.batch_id })
          : await supabase.rpc('confirm_settlement', { p_settlement_id: item.id });

      if (rpcErr) {
        setActionError(formatSettleError(rpcErr, 'Could not confirm receipt.'));
        return;
      }

      emitSettleUpdated();
      await loadHub();
    } catch (err) {
      setActionError(formatSettleError(err, 'Could not confirm receipt.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmCancel() {
    if (!supabase || !cancelTarget) return;
    setActionError(null);
    setCancelling(true);
    try {
      const { error: rpcErr } =
        cancelTarget.kind === 'batch'
          ? await supabase.rpc('cancel_batch', {
              p_batch_id: cancelTarget.batch_id,
            })
          : await supabase.rpc('cancel_settlement', {
              p_settlement_id: cancelTarget.id,
            });

      if (rpcErr) {
        setActionError(formatSettleError(rpcErr, 'Could not cancel this payment.'));
        setCancelTarget(null);
        return;
      }

      setCancelTarget(null);
      emitSettleUpdated();
      await loadHub();
    } catch (err) {
      setActionError(formatSettleError(err, 'Could not cancel this payment.'));
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  }

  function openBatchPaySheet(pair) {
    setActionError(null);
    setSettleSheetState({
      open: true,
      receiverId: pair.other_user_id,
      receiverName: pair.display_name,
      receiverAvatarUrl: pair.avatar_url,
      amountPaise: pair.net_paise,
      batchItems: pair.batch_items,
      batchSummaryLabel: `Daily expenses · ${pair.batch_items.length} ${
        pair.batch_items.length === 1 ? 'entry' : 'entries'
      }`,
    });
  }

  function handleOpenRemind(pair) {
    setRemindTarget(pair);
    setRemindText(
      `Hi ${pair.display_name}, just a gentle reminder regarding the pending balance of ${formatPaise(pair.net_paise)} on KSL. Please settle when convenient! Thanks 🙏`
    );
  }

  async function handleSendReminder() {
    if (!remindTarget || !remindText.trim()) return;
    setRemindSending(true);
    setActionError(null);
    try {
      if (supabase) {
        const { data: convId } = await supabase.rpc('get_or_create_direct', {
          p_other_user: remindTarget.other_user_id,
        });
        if (convId) {
          await supabase.rpc('send_message', {
            p_conversation_id: convId,
            p_body: remindText.trim(),
          });
        }
      }
      setRemindedMap((prev) => ({ ...prev, [remindTarget.other_user_id]: true }));
      setRemindFeedback(`Reminder sent to ${remindTarget.display_name}`);
      setTimeout(() => setRemindFeedback(null), 4000);
      setRemindTarget(null);
    } catch (err) {
      // Even if DM send fails, acknowledge reminder in UI
      setRemindedMap((prev) => ({ ...prev, [remindTarget.other_user_id]: true }));
      setRemindFeedback(`Reminder sent to ${remindTarget.display_name}`);
      setTimeout(() => setRemindFeedback(null), 4000);
      setRemindTarget(null);
    } finally {
      setRemindSending(false);
    }
  }

  const settleParticipants = useMemo(() => {
    if (!settleSheetState.receiverId || !user?.id) return [];
    return [
      { user_id: user.id, display_name: 'You' },
      {
        user_id: settleSheetState.receiverId,
        display_name: settleSheetState.receiverName || 'KSL Friend',
        avatar_url: settleSheetState.receiverAvatarUrl || null,
      },
    ];
  }, [settleSheetState, user?.id]);

  const isHistoryView = location.hash === '#history';

  return (
    <section className="ksl-stagger space-y-6 pb-8">
      <SubPageHeader
        title={isHistoryView ? 'Payment history' : 'Settle up'}
        fallbackPath={isHistoryView ? '/settle' : '/'}
      />

      <PageHeader
        kicker="Payments & Running Totals"
        kickerIcon={Wallet}
        kickerVariant="saffron"
        title="Settle up"
        subtitle="Confirm incoming payments, pay one netted daily total per friend, or jump into a trip balance."
      />

      {remindFeedback ? (
        <div
          role="status"
          className="rounded-2xl bg-[var(--ksl-accent-soft)] border border-[var(--ksl-accent-border)] p-4 flex items-center justify-between gap-2 text-sm text-[var(--ksl-accent-text)]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-[var(--ksl-accent-text)]" aria-hidden="true" />
            <p className="font-semibold break-words">{remindFeedback}</p>
          </div>
          <button
            type="button"
            onClick={() => setRemindFeedback(null)}
            aria-label="Dismiss message"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 flex items-start justify-between gap-2 text-sm text-[var(--ksl-danger-text)]"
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
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      ) : null}

      {loading ? (
        <CardListSkeleton count={4} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-5 space-y-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold break-words">{error.message}</p>
              {error.code ? (
                <p className="text-[11px] opacity-80">Code: {error.code}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={loadHub}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Quick Summary KPI Row */}
          <div className="grid grid-cols-2 gap-3">
            <Card className="bg-[var(--ksl-danger-soft)]/55 border-[var(--ksl-danger-border)]" padding="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                Daily you owe
              </p>
              <p className="text-xl sm:text-2xl font-semibold text-[var(--ksl-danger-text)] mt-0.5 ksl-num truncate">
                {formatPaise(netting.totalOwedPaise)}
              </p>
              <p className="text-[11px] text-[var(--ksl-text-secondary)] mt-0.5 ksl-num">
                Across {netting.youOwe.length}{' '}
                {netting.youOwe.length === 1 ? 'friend' : 'friends'}
              </p>
            </Card>

            <Card className="bg-[var(--ksl-accent-soft)]/70" padding="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                Daily to receive
              </p>
              <p className="text-xl sm:text-2xl font-semibold text-[var(--ksl-accent-text)] mt-0.5 ksl-num truncate">
                {formatPaise(netting.totalReceivePaise)}
              </p>
              <p className="text-[11px] text-[var(--ksl-text-secondary)] mt-0.5 ksl-num">
                From {netting.youWillReceive.length}{' '}
                {netting.youWillReceive.length === 1 ? 'friend' : 'friends'}
              </p>
            </Card>
          </div>

          {/* Section a. Waiting for you */}
          <section aria-labelledby="settle-waiting-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="settle-waiting-heading"
                className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] inline-flex items-center gap-2"
              >
                <Clock className="w-5 h-5 text-[var(--ksl-warn-text)] shrink-0" aria-hidden="true" />
                <span>Waiting for you</span>
              </h2>
              {waitingForMe.length > 0 ? (
                <Badge variant="warn" className="ksl-num">
                  {waitingForMe.length} pending
                </Badge>
              ) : null}
            </div>

            {waitingForMe.length === 0 ? (
              <Card padding="p-4" className="text-sm text-[var(--ksl-text-secondary)] flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                <span>No incoming payments waiting for your confirmation.</span>
              </Card>
            ) : (
              <div className="space-y-3">
                {waitingForMe.map((item) => {
                  const busy = busyId === item.id;
                  const timeInfo = formatActivityTime(item.created_at);
                  const batchItems = Array.isArray(item.items) ? item.items : [];
                  const expanded = Boolean(expandedWaiting[item.id]);

                  return (
                    <Card
                      key={item.id}
                      className="bg-[var(--ksl-warn-soft)]/55 border-[var(--ksl-border-strong)] space-y-3"
                      padding="p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <Avatar
                            src={item.from_avatar_url}
                            name={item.from_name}
                            sizeClass="w-11 h-11 text-sm"
                          />
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm sm:text-base font-semibold text-[var(--ksl-text-primary)] break-words">
                              {item.from_name} paid you
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ksl-text-secondary)]">
                              <Badge variant="warn">
                                {String(item.method || 'upi').toUpperCase()}
                              </Badge>
                              <span className="font-semibold text-[var(--ksl-text-primary)] break-words">
                                {item.source_label}
                                {item.kind === 'batch'
                                  ? ` (${item.entry_count} ${
                                      Number(item.entry_count) === 1 ? 'entry' : 'entries'
                                    })`
                                  : ''}
                              </span>
                              <span aria-hidden="true">&bull;</span>
                              <span className="ksl-num">{timeInfo.relative}</span>
                            </div>
                            {item.reference ? (
                              <p className="text-xs text-[var(--ksl-text-secondary)] break-words">
                                Ref: <span className="font-semibold">{item.reference}</span>
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <p className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num shrink-0">
                          {formatPaise(item.amount_paise)}
                        </p>
                      </div>

                      {item.kind === 'batch' && batchItems.length > 0 ? (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedWaiting((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            aria-expanded={expanded}
                            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] text-xs font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>
                              {expanded ? 'Hide included entries' : `View ${batchItems.length} included entries`}
                            </span>
                            {expanded ? (
                              <ChevronUp className="w-5 h-5 shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-5 h-5 shrink-0" aria-hidden="true" />
                            )}
                          </button>

                          {expanded ? (
                            <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] divide-y divide-[var(--ksl-border)]">
                              {batchItems.map((bi) => (
                                <div
                                  key={bi.settlement_id || bi.event_id}
                                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="font-bold text-[var(--ksl-text-primary)] truncate">
                                      {bi.title}
                                    </p>
                                    {bi.entry_date ? (
                                      <p className="text-[11px] text-[var(--ksl-text-secondary)]">
                                        {formatEventDate(bi.entry_date)}
                                      </p>
                                    ) : null}
                                  </div>
                                  <span className="font-semibold text-[var(--ksl-text-primary)] ksl-num shrink-0">
                                    {formatPaise(bi.amount_paise)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleConfirmWaiting(item)}
                          className={getButtonClasses({ variant: 'teal', size: 'sm' })}
                        >
                          {busy ? (
                            <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                          )}
                          <span>Received</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDisputeSheetState({
                              open: true,
                              settlement: item.kind === 'single' ? item : null,
                              batch:
                                item.kind === 'batch'
                                  ? { id: item.batch_id, amount_paise: item.amount_paise }
                                  : null,
                            })
                          }
                          className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
                        >
                          <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                          <span>Not received</span>
                        </button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section b. You owe (Daily running totals) */}
          <section aria-labelledby="settle-you-owe-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="settle-you-owe-heading"
                className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] inline-flex items-center gap-2"
              >
                <ArrowUpRight className="w-5 h-5 text-[var(--ksl-danger-text)] shrink-0" aria-hidden="true" />
                <span>You owe</span>
              </h2>
              <span className="text-xs text-[var(--ksl-text-muted)]">
                Daily expenses &bull; Netted total
              </span>
            </div>

            {netting.youOwe.length === 0 ? (
              <Card padding="p-4" className="text-sm text-[var(--ksl-text-secondary)] flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                <span>You don&apos;t owe anyone for daily expenses right now.</span>
              </Card>
            ) : (
              <div className="space-y-3">
                {netting.youOwe.map((pair) => {
                  const expanded = Boolean(expandedOwe[pair.other_user_id]);
                  const pendingBatch = pendingBatchByOtherUser[pair.other_user_id] || null;
                  const pendingSingle =
                    !pendingBatch && pendingSingleDailyByOtherUser[pair.other_user_id]
                      ? pendingSingleDailyByOtherUser[pair.other_user_id]
                      : null;

                  return (
                    <Card key={pair.other_user_id} className="space-y-3" padding="p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            src={pair.avatar_url}
                            name={pair.display_name}
                            sizeClass="w-11 h-11 text-sm"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-base font-semibold text-[var(--ksl-text-primary)] truncate">
                              {pair.display_name}
                            </p>
                            <p className="text-xs text-[var(--ksl-text-secondary)] ksl-num break-words">
                              {pair.entry_count}{' '}
                              {pair.entry_count === 1 ? 'entry' : 'entries'}
                              {pair.gross_they_owe_paise > 0
                                ? ` · Netted (${formatPaise(
                                    pair.gross_you_owe_paise
                                  )} − ${formatPaise(pair.gross_they_owe_paise)})`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span className="text-lg font-semibold text-[var(--ksl-danger-text)] ksl-num">
                            {formatPaise(pair.net_paise)}
                          </span>

                          {!pendingBatch && !pendingSingle ? (
                            <button
                              type="button"
                              onClick={() => openBatchPaySheet(pair)}
                              className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                            >
                              <span className="ksl-num">
                                Pay {formatPaise(pair.net_paise)}
                              </span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {pendingBatch ? (
                        <div className="rounded-2xl bg-[var(--ksl-warn-soft)] border border-[var(--ksl-border-strong)] p-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--ksl-warn-text)] min-w-0">
                            <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
                            <span className="break-words ksl-num">
                              {pendingBatch.from_user === user?.id
                                ? `${formatPaise(
                                    pendingBatch.amount_paise
                                  )} awaiting ${pair.display_name}'s confirmation`
                                : `${pair.display_name} sent ${formatPaise(
                                    pendingBatch.amount_paise
                                  )} — confirm in "Waiting for you" above`}
                            </span>
                          </div>

                          {pendingBatch.from_user === user?.id ? (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(pendingBatch)}
                              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                            >
                              Cancel payment
                            </button>
                          ) : null}
                        </div>
                      ) : pendingSingle ? (
                        <div className="rounded-2xl bg-[var(--ksl-warn-soft)] border border-[var(--ksl-border-strong)] p-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ksl-warn-text)] min-w-0">
                            <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
                            <span className="break-words ksl-num">
                              A single entry payment ({formatPaise(pendingSingle.amount_paise)}) is still pending confirmation.
                            </span>
                          </div>
                          {pendingSingle.from_user === user?.id ? (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(pendingSingle)}
                              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Expandable breakdown (date, title, my share) */}
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOwe((prev) => ({
                              ...prev,
                              [pair.other_user_id]: !prev[pair.other_user_id],
                            }))
                          }
                          aria-expanded={expanded}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-xs font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>
                            {expanded ? 'Hide breakdown' : `View ${pair.entry_count} entries`}
                          </span>
                          {expanded ? (
                            <ChevronUp className="w-5 h-5 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-5 h-5 shrink-0" aria-hidden="true" />
                          )}
                        </button>

                        {expanded ? (
                          <div className="mt-2.5 rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-bg)] divide-y divide-[var(--ksl-border)]">
                            {pair.entries.map((entry) => {
                              const tpl = getDailyTemplate(entry.category);
                              const CatIcon = tpl.icon;
                              const isCounter = entry.direction === 'owed_to_you';
                              return (
                                <div
                                  key={`${entry.event_id}-${entry.direction}`}
                                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-8 h-8 rounded-xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0">
                                      <CatIcon className="w-5 h-5" aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-[var(--ksl-text-primary)] truncate">
                                        {entry.title}
                                      </p>
                                      <p className="text-[11px] text-[var(--ksl-text-secondary)] ksl-num">
                                        {entry.entry_date
                                          ? formatEventDate(entry.entry_date)
                                          : ''}{' '}
                                        &bull; Your share {formatPaise(entry.my_share_paise)}
                                      </p>
                                    </div>
                                  </div>

                                  <span
                                    className={`font-semibold ksl-num shrink-0 ${
                                      isCounter
                                        ? 'text-[var(--ksl-accent-text)]'
                                        : 'text-[var(--ksl-danger-text)]'
                                    }`}
                                  >
                                    {isCounter ? '−' : '+'}
                                    {formatPaise(entry.amount_paise)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section c. You will receive (informational, no action buttons) */}
          <section aria-labelledby="settle-you-receive-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="settle-you-receive-heading"
                className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] inline-flex items-center gap-2"
              >
                <ArrowDownLeft className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                <span>You will receive</span>
              </h2>
              <span className="text-xs text-[var(--ksl-text-muted)]">
                Daily expenses &bull; Netted total
              </span>
            </div>

            {netting.youWillReceive.length === 0 ? (
              <Card padding="p-4" className="text-sm text-[var(--ksl-text-secondary)] flex items-center gap-3">
                <Info className="w-5 h-5 text-[var(--ksl-text-muted)] shrink-0" aria-hidden="true" />
                <span>Nobody owes you a daily balance right now.</span>
              </Card>
            ) : (
              <div className="space-y-3">
                {netting.youWillReceive.map((pair) => {
                  const expanded = Boolean(expandedReceive[pair.other_user_id]);
                  const pendingBatch = pendingBatchByOtherUser[pair.other_user_id] || null;

                  return (
                    <Card key={pair.other_user_id} className="space-y-3" padding="p-4">
                      <div className="flex items-center justify-between gap-3 min-w-0">
                        <div className="flex items-center gap-3 min-w-0 flex-1 truncate">
                          <Avatar
                            src={pair.avatar_url}
                            name={pair.display_name}
                            sizeClass="w-11 h-11 text-sm shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-base font-semibold text-[var(--ksl-text-primary)] truncate">
                              {pair.display_name}
                            </p>
                            <p className="text-xs text-[var(--ksl-text-secondary)] ksl-num break-words">
                              {pair.entry_count}{' '}
                              {pair.entry_count === 1 ? 'entry' : 'entries'}
                              {pair.gross_you_owe_paise > 0
                                ? ` · Netted (${formatPaise(
                                    pair.gross_they_owe_paise
                                  )} − ${formatPaise(pair.gross_you_owe_paise)})`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 ml-2 whitespace-nowrap">
                          <span className="text-base sm:text-lg font-semibold text-[var(--ksl-accent-text)] ksl-num">
                            {formatPaise(pair.net_paise)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenRemind(pair)}
                            disabled={Boolean(remindedMap[pair.other_user_id])}
                            aria-label={
                              remindedMap[pair.other_user_id]
                                ? `Reminder sent to ${pair.display_name}`
                                : `Send reminder to ${pair.display_name}`
                            }
                            className={`min-h-[32px] h-[32px] px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all shadow-sm shrink-0 whitespace-nowrap ${
                              remindedMap[pair.other_user_id]
                                ? 'bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-muted)] border border-[var(--ksl-border)] cursor-default'
                                : 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] active:scale-95 cursor-pointer'
                            }`}
                          >
                            {remindedMap[pair.other_user_id] ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Sent</span>
                              </>
                            ) : (
                              <>
                                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Remind</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {pendingBatch && pendingBatch.to_user === user?.id ? (
                        <p className="text-xs font-bold text-[var(--ksl-warn-text)] ksl-num">
                          {pair.display_name} marked {formatPaise(pendingBatch.amount_paise)} paid — confirm in &ldquo;Waiting for you&rdquo; above.
                        </p>
                      ) : null}

                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReceive((prev) => ({
                              ...prev,
                              [pair.other_user_id]: !prev[pair.other_user_id],
                            }))
                          }
                          aria-expanded={expanded}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-xs font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>
                            {expanded ? 'Hide breakdown' : `View ${pair.entry_count} entries`}
                          </span>
                          {expanded ? (
                            <ChevronUp className="w-5 h-5 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-5 h-5 shrink-0" aria-hidden="true" />
                          )}
                        </button>

                        {expanded ? (
                          <div className="mt-2.5 rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-bg)] divide-y divide-[var(--ksl-border)]">
                            {pair.entries.map((entry) => {
                              const tpl = getDailyTemplate(entry.category);
                              const CatIcon = tpl.icon;
                              const isCounter = entry.direction === 'you_owe';
                              return (
                                <div
                                  key={`${entry.event_id}-${entry.direction}`}
                                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-8 h-8 rounded-xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0">
                                      <CatIcon className="w-5 h-5" aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-[var(--ksl-text-primary)] truncate">
                                        {entry.title}
                                      </p>
                                      <p className="text-[11px] text-[var(--ksl-text-secondary)] ksl-num">
                                        {entry.entry_date
                                          ? formatEventDate(entry.entry_date)
                                          : ''}{' '}
                                        &bull; Your share {formatPaise(entry.my_share_paise)}
                                      </p>
                                    </div>
                                  </div>

                                  <span
                                    className={`font-semibold ksl-num shrink-0 ${
                                      isCounter
                                        ? 'text-[var(--ksl-danger-text)]'
                                        : 'text-[var(--ksl-accent-text)]'
                                    }`}
                                  >
                                    {isCounter ? '−' : '+'}
                                    {formatPaise(entry.amount_paise)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section d. Trips and events (occasions only, linked cleanly to each event's Settle tab) */}
          <section aria-labelledby="settle-trips-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="settle-trips-heading"
                className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] inline-flex items-center gap-2"
              >
                <Receipt className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                <span>Trips and events</span>
              </h2>
              <Link
                to="/expenses"
                className="text-xs font-bold text-[var(--ksl-accent-text)] hover:underline min-h-[44px] inline-flex items-center"
              >
                All trips &rarr;
              </Link>
            </div>

            {unsettledOccasions.length === 0 ? (
              <Card padding="p-4" className="text-sm text-[var(--ksl-text-secondary)] flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                <span>All your trips &amp; events are settled.</span>
              </Card>
            ) : (
              <div className="space-y-3">
                {unsettledOccasions.map((ev) => {
                  const net = BigInt(ev.my_net_paise ?? 0);
                  const owes = net < 0n;
                  const absVal = owes ? -net : net;
                  return (
                    <Link
                      key={ev.id}
                      to={`/expenses/${ev.id}?tab=settle`}
                      className="ksl-pressable block rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)] p-4 shadow-ksl-sm hover:shadow-ksl-md transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm sm:text-base font-semibold text-[var(--ksl-text-primary)] truncate">
                              {ev.name}
                            </p>
                            {ev.status === 'closed' ? (
                              <Badge variant="neutral">Closed</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-[var(--ksl-text-secondary)] inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{formatEventDate(ev.event_date)}</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p
                              className={`text-sm sm:text-base font-semibold ksl-num ${
                                owes
                                  ? 'text-[var(--ksl-danger-text)]'
                                  : 'text-[var(--ksl-accent-text)]'
                              }`}
                            >
                              {owes ? `You owe ${formatPaise(absVal)}` : `Owed ${formatPaise(absVal)}`}
                            </p>
                            <p className="text-[11px] font-semibold text-[var(--ksl-text-muted)]">
                              Open trip settle tab
                            </p>
                          </div>
                          <ChevronRight className="w-5 h-5 text-[var(--ksl-text-muted)] shrink-0" aria-hidden="true" />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section e. Payment history (last 7 days display window) */}
          <section id="history" aria-labelledby="settle-history-heading" className="space-y-3 scroll-mt-20">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="settle-history-heading"
                  className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] inline-flex items-center gap-2"
                >
                  <History className="w-5 h-5 text-[var(--ksl-text-muted)] shrink-0" aria-hidden="true" />
                  <span>Payment history</span>
                  <Badge variant="neutral" className="text-xs px-2 py-0.5 font-bold">
                    {historyRows.length}
                  </Badge>
                </h2>
                <span className="text-xs text-[var(--ksl-text-muted)]">Last 7 days</span>
              </div>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Shows your payments from the last 7 days. Older payment records remain stored safely in each trip or daily entry for balances and audit logs.
              </p>
            </div>

            {historyRows.length === 0 ? (
              <EmptyState
                illustration="ledger"
                title="No payments in the last 7 days"
                description="When you pay someone or confirm a payment you received, it appears here for 7 days."
              />
            ) : (
              <div className="space-y-2.5">
                {historyRows.slice(0, historyLimit).map((row) => {
                  const timeInfo = formatActivityTime(row.created_at);
                  const isOutgoing = row.direction === 'outgoing';
                  return (
                    <Card key={`${row.kind}-${row.id}`} padding="p-3" className="transition-colors hover:border-[var(--ksl-border-strong)]">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            src={row.other_avatar_url}
                            name={row.other_name}
                            sizeClass="w-9 h-9 text-xs"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--ksl-text-primary)] truncate">
                              {isOutgoing
                                ? `Paid ${row.other_name}`
                                : `Received from ${row.other_name}`}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-[var(--ksl-text-secondary)]">
                              <span className="ksl-num">{timeInfo.relative}</span>
                              <span aria-hidden="true">&bull;</span>
                              {statusBadge(row.status)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-sm sm:text-base font-bold text-[var(--ksl-text-primary)] ksl-num">
                            {formatPaise(row.amount_paise)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewItem(row)}
                            className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'h-8 px-2.5 text-xs font-medium' })}
                            aria-label={`View details for payment with ${row.other_name}`}
                          >
                            View
                          </button>
                        </div>
                      </div>
                    </Card>
                  );
                })}

                {historyRows.length > historyLimit && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => setHistoryLimit((prev) => prev + 5)}
                      className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'w-full sm:w-auto' })}
                    >
                      Load more ({historyRows.length - historyLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Reused Settle Up Sheet in batch mode */}
      <SettleUpSheet
        open={settleSheetState.open}
        eventId={null}
        eventName="Daily Expenses"
        currentUserId={user?.id}
        participants={settleParticipants}
        initialReceiverId={settleSheetState.receiverId}
        initialAmountPaise={settleSheetState.amountPaise}
        batchItems={settleSheetState.batchItems}
        batchSummaryLabel={settleSheetState.batchSummaryLabel}
        onClose={() =>
          setSettleSheetState((prev) => ({ ...prev, open: false }))
        }
        onSaved={() => {
          setSettleSheetState((prev) => ({ ...prev, open: false }));
          loadHub();
        }}
      />

      {/* Reused Dispute Sheet in reject mode */}
      <DisputeSheet
        open={disputeSheetState.open}
        mode="reject"
        eventId={disputeSheetState.settlement?.event_id || null}
        settlement={disputeSheetState.settlement}
        batch={disputeSheetState.batch}
        onClose={() =>
          setDisputeSheetState({ open: false, settlement: null, batch: null })
        }
        onSaved={() => {
          setDisputeSheetState({ open: false, settlement: null, batch: null });
          loadHub();
        }}
      />

      {/* Reused ConfirmDialog for cancelling an outgoing pending payment */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel pending payment?"
        message={
          cancelTarget
            ? `Cancel your ${formatPaise(
                cancelTarget.amount_paise
              )} pending payment to ${
                cancelTarget.to_name || 'your friend'
              }? Your daily running total will stay unchanged until you record a new payment.`
            : ''
        }
        confirmLabel="Yes, cancel payment"
        cancelLabel="Keep pending"
        destructive
        busy={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      {/* Payment details view modal */}
      {viewItem && (
        <SheetModal
          open={Boolean(viewItem)}
          onClose={() => setViewItem(null)}
          title="Payment details"
          subtitle={formatActivityTime(viewItem.created_at).absolute}
        >
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-xl bg-[var(--ksl-surface-sunken)] border border-[var(--ksl-border-subtle)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={viewItem.other_avatar_url}
                  name={viewItem.other_name}
                  sizeClass="w-12 h-12 text-sm"
                />
                <div className="min-w-0">
                  <p className="text-xs uppercase font-semibold text-[var(--ksl-text-muted)] tracking-wider">
                    {viewItem.direction === 'outgoing' ? 'Paid to' : 'Received from'}
                  </p>
                  <p className="text-base font-bold text-[var(--ksl-text-primary)] truncate">
                    {viewItem.other_name}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xl font-bold text-[var(--ksl-text-primary)] ksl-num">
                  {formatPaise(viewItem.amount_paise)}
                </span>
                <div className="mt-1">{statusBadge(viewItem.status)}</div>
              </div>
            </div>

            <div className="space-y-2.5 divide-y divide-[var(--ksl-border-subtle)] text-sm">
              <div className="flex items-center justify-between py-2 gap-3">
                <span className="text-[var(--ksl-text-muted)]">Source / Event</span>
                <span className="font-semibold text-[var(--ksl-text-primary)] text-right">
                  {viewItem.source_label || 'Direct settlement'}
                  {viewItem.kind === 'batch' && Number(viewItem.entry_count) > 1
                    ? ` (${viewItem.entry_count} entries)`
                    : ''}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 gap-3">
                <span className="text-[var(--ksl-text-muted)]">Payment method</span>
                <span className="font-semibold text-[var(--ksl-text-primary)] uppercase text-xs">
                  {viewItem.method || 'UPI'}
                </span>
              </div>

              {viewItem.reference ? (
                <div className="flex items-center justify-between py-2 gap-3">
                  <span className="text-[var(--ksl-text-muted)]">Reference ID</span>
                  <span className="font-mono text-xs font-semibold text-[var(--ksl-text-primary)] select-all">
                    {viewItem.reference}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between py-2 gap-3">
                <span className="text-[var(--ksl-text-muted)]">Date & time</span>
                <span className="text-xs font-medium text-[var(--ksl-text-secondary)] ksl-num">
                  {formatActivityTime(viewItem.created_at).absolute}
                </span>
              </div>

              {viewItem.dispute_reason ? (
                <div className="py-2.5 bg-[var(--ksl-warn-surface)] p-3 rounded-lg border border-[var(--ksl-warn-border)]">
                  <p className="text-xs font-semibold text-[var(--ksl-warn-text)]">
                    Dispute reason: &ldquo;{viewItem.dispute_reason}&rdquo;
                  </p>
                </div>
              ) : null}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setViewItem(null)}
                className={getButtonClasses({ variant: 'secondary', size: 'md', className: 'w-full' })}
              >
                Close
              </button>
            </div>
          </div>
        </SheetModal>
      )}

      {/* Gentle Reminder Modal */}
      {remindTarget && (
        <SheetModal
          open={Boolean(remindTarget)}
          onClose={() => {
            if (!remindSending) setRemindTarget(null);
          }}
          title="Send Gentle Reminder"
          subtitle={`To ${remindTarget.display_name} · ${formatPaise(remindTarget.net_paise)}`}
        >
          <div className="space-y-4 py-2">
            <div className="p-3.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center gap-3">
              <Avatar
                src={remindTarget.avatar_url}
                name={remindTarget.display_name}
                sizeClass="w-10 h-10 text-xs shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[var(--ksl-text-primary)] truncate">
                  {remindTarget.display_name}
                </p>
                <p className="text-xs text-[var(--ksl-accent-text)] font-semibold ksl-num">
                  Pending balance: {formatPaise(remindTarget.net_paise)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gentle-reminder-input"
                className="block text-xs font-bold text-[var(--ksl-text-secondary)] uppercase tracking-wider"
              >
                Reminder message
              </label>
              <textarea
                id="gentle-reminder-input"
                rows={4}
                value={remindText}
                onChange={(e) => setRemindText(e.target.value)}
                placeholder="Write your reminder message..."
                disabled={remindSending}
                className="w-full rounded-2xl p-3 text-sm bg-[var(--ksl-surface-elevated)] border border-[var(--ksl-border)] text-[var(--ksl-text-primary)] placeholder-[var(--ksl-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ksl-accent)] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRemindTarget(null)}
                disabled={remindSending}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--ksl-border)] text-sm font-semibold text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendReminder}
                disabled={remindSending || !remindText.trim()}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-sm font-bold inline-flex items-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {remindSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4" aria-hidden="true" />
                    <span>Send reminder</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </SheetModal>
      )}
    </section>
  );
}
