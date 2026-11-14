import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import DailyDetailSheet from '../components/DailyDetailSheet';
import DailyExpenseSheet from '../components/DailyExpenseSheet';
import DailySpendAnalysisSheet from '../components/DailySpendAnalysisSheet';
import {
  Badge,
  Card,
  CardListSkeleton,
  EmptyState,
  SubPageHeader,
  ThinButton,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import {
  computeCategoryTotals,
  formatDailyDayLabel,
  formatDailyError,
  formatIstTimeLabel,
  shiftIsoDate,
  todayIstDateString,
} from '../lib/dailyHelpers';
import { getDailyTemplate } from '../lib/dailyTemplates';
import { formatEventDate } from '../lib/eventHelpers';
import { formatPaise } from '../lib/money';
import { computeDailyPairNetting } from '../lib/settleHelpers';
import { supabase } from '../lib/supabase';

function formatPeopleListSummary(items, currentUserId) {
  if (!Array.isArray(items) || items.length === 0) return 'Just you';
  const labels = items.map((p) =>
    p.user_id === currentUserId ? 'You' : p.display_name || 'KSL Friend'
  );
  if (labels.length <= 3) return labels.join(', ');
  return `${labels.slice(0, 3).join(', ')} +${labels.length - 3}`;
}

function formatPayersSummary(payers, currentUserId) {
  if (!Array.isArray(payers) || payers.length === 0) return 'Unknown payer';
  if (payers.length === 1) {
    const p = payers[0];
    return `${p.user_id === currentUserId ? 'You' : p.display_name || 'Member'} paid`;
  }
  return payers
    .map((p) => {
      const who = p.user_id === currentUserId ? 'You' : p.display_name || 'Member';
      return `${who} ${formatPaise(p.paid_paise)}`;
    })
    .join(', ');
}

export default function DailyPage() {
  const { user } = useAuth();
  const todayIst = todayIstDateString();

  const [selectedDay, setSelectedDay] = useState(todayIst);
  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState({
    my_total_share_paise: 0,
    my_total_paid_paise: 0,
    category_shares: [],
  });
  const [pairEntries, setPairEntries] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [detailEntry, setDetailEntry] = useState(null);
  const [deletingEntry, setDeletingEntry] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);

  const loadDay = useCallback(async () => {
    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [timelineRes, summaryRes, pairRes] = await Promise.all([
        supabase.rpc('get_daily_timeline', { day: selectedDay }),
        supabase.rpc('get_daily_summary', { day: selectedDay }),
        supabase.rpc('get_my_daily_pair_entries'),
      ]);

      const firstErr = timelineRes.error || summaryRes.error;
      if (firstErr) {
        setError(
          formatDailyError(firstErr, 'Could not load daily expenses right now.')
        );
        return;
      }

      const timelineRows = Array.isArray(timelineRes.data) ? timelineRes.data : [];
      const sumRow = Array.isArray(summaryRes.data)
        ? summaryRes.data[0]
        : summaryRes.data;

      setEntries(timelineRows);
      setSummary({
        my_total_share_paise: sumRow?.my_total_share_paise ?? 0,
        my_total_paid_paise: sumRow?.my_total_paid_paise ?? 0,
        category_shares: Array.isArray(sumRow?.category_shares)
          ? sumRow.category_shares
          : [],
      });
      if (!pairRes.error && Array.isArray(pairRes.data)) {
        setPairEntries(pairRes.data);
      } else {
        setPairEntries([]);
      }
    } catch (err) {
      setError(
        formatDailyError(
          err,
          'Could not load daily expenses. Check your internet connection.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDay]);

  useEffect(() => {
    loadDay();
    const handleRefresh = () => loadDay();
    window.addEventListener('ksl:refresh', handleRefresh);
    return () => window.removeEventListener('ksl:refresh', handleRefresh);
  }, [loadDay]);

  const categoryTotals = useMemo(() => {
    if (Array.isArray(entries) && entries.length > 0) {
      return computeCategoryTotals(entries);
    }
    if (Array.isArray(summary.category_shares) && summary.category_shares.length > 0) {
      return computeCategoryTotals(
        summary.category_shares.map((c) => ({
          category: c.category,
          my_share_paise: c.share_paise,
        }))
      );
    }
    return [];
  }, [entries, summary.category_shares]);

  const totalShareBigInt = useMemo(() => {
    try {
      return BigInt(summary.my_total_share_paise ?? 0);
    } catch {
      return 0n;
    }
  }, [summary.my_total_share_paise]);

  const dailyNetting = useMemo(
    () => computeDailyPairNetting(pairEntries, user?.id),
    [pairEntries, user?.id]
  );
  const topOwePair = dailyNetting.youOwe[0] || null;
  const extraOweCount = Math.max(0, dailyNetting.youOwe.length - 1);

  function openNewSheet() {
    setEditingEntry(null);
    setAddSheetOpen(true);
  }

  async function handleConfirmDelete() {
    if (!supabase || !deletingEntry) return;
    setDeleteBusy(true);
    try {
      const { error: delErr } = await supabase.rpc('delete_expense', {
        p_expense_id: deletingEntry.expense_id,
      });
      if (delErr) {
        setError(formatDailyError(delErr, 'Could not delete this expense.'));
      } else {
        setDeletingEntry(null);
        await loadDay();
        emitSettleUpdated();
      }
    } catch (err) {
      setError(formatDailyError(err, 'Could not delete this expense.'));
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleClearHistory() {
    if (!supabase) return;
    setClearBusy(true);
    try {
      const { error: rpcErr } = await supabase.rpc('clear_daily_expense_history');
      if (rpcErr) {
        setError(formatDailyError(rpcErr, 'Could not clear daily expense history.'));
      } else {
        setClearConfirmOpen(false);
        await loadDay();
        emitSettleUpdated();
        window.dispatchEvent(new CustomEvent('ksl:refresh'));
      }
    } catch (err) {
      setError(formatDailyError(err, 'Could not clear daily expense history.'));
    } finally {
      setClearBusy(false);
    }
  }

  return (
    <section className="ksl-stagger space-y-5 pb-24 md:pb-12">
      <SubPageHeader
        title="Daily expense"
        fallbackPath="/"
        rightSlot={
          <div className="flex items-center gap-1.5">
            {selectedDay !== todayIst ? (
              <ThinButton
                variant="secondary"
                onClick={() => setSelectedDay(todayIst)}
                aria-label="Jump to Today"
              >
                Today
              </ThinButton>
            ) : null}
            <ThinButton
              variant="dangerSoft"
              onClick={() => setClearConfirmOpen(true)}
              title="Clear all daily expenses"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Clear history</span>
            </ThinButton>
          </div>
        }
      />

      {/* Header & IST Date Switcher */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="saffron" icon={Receipt}>
            Daily Expense · IST
          </Badge>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-semibold text-[var(--ksl-text-primary)] tracking-[-0.01em] leading-tight">
              {formatDailyDayLabel(selectedDay, todayIst)}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)]">
              Quick everyday bills shared only with the people involved.
            </p>
          </div>

          {/* Date Controls (prev arrow + picker + next arrow) */}
          <div className="inline-flex items-center gap-1.5 w-full sm:w-auto min-w-0 justify-center sm:justify-start shrink-0">
            <button
              type="button"
              onClick={() => setSelectedDay((d) => shiftIsoDate(d, -1))}
              aria-label="Previous day"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] hover:bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </button>

            <div className="relative flex-1 min-w-0 max-w-[210px] sm:w-48 overflow-hidden rounded-xl">
              <Calendar
                className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="date"
                aria-label="Choose IST date"
                value={selectedDay}
                onChange={(e) => {
                  if (e.target.value) setSelectedDay(e.target.value);
                }}
                className="w-full min-w-0 min-h-[36px] sm:min-h-[40px] pl-8 sm:pl-9 pr-2 py-1 rounded-xl border border-[var(--ksl-border-strong)] bg-[var(--ksl-surface)] text-xs sm:text-sm font-bold text-[var(--ksl-text-primary)] ksl-num focus:outline-none focus:ring-2 focus:ring-[var(--ksl-accent)] box-border"
              />
            </div>

            <button
              type="button"
              onClick={() => setSelectedDay((d) => shiftIsoDate(d, 1))}
              aria-label="Next day"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] hover:bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Compact Running-Total Banner (shown ONLY when caller owes someone for daily expenses) */}
      {topOwePair ? (
        <Link
          to="/settle"
          className="block rounded-2xl bg-[var(--ksl-accent-soft)] border border-[var(--ksl-accent)] px-4 py-3 shadow-ksl-sm hover:shadow-ksl-md transition-colors"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Wallet
                className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0"
                aria-hidden="true"
              />
              <p className="text-xs sm:text-sm font-semibold text-[var(--ksl-text-primary)] break-words ksl-num">
                You owe {topOwePair.display_name} {formatPaise(topOwePair.net_paise)} from{' '}
                {topOwePair.entry_count}{' '}
                {topOwePair.entry_count === 1 ? 'entry' : 'entries'}
                {extraOweCount > 0
                  ? ` (+${extraOweCount} more · ${formatPaise(
                      dailyNetting.totalOwedPaise
                    )} total)`
                  : ''}
                .{' '}
                <span className="text-[var(--ksl-accent-text)] underline underline-offset-2">
                  Settle up
                </span>
              </p>
            </div>
            <ArrowRight
              className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0"
              aria-hidden="true"
            />
          </div>
        </Link>
      ) : null}

      {/* Day Summary Card */}
      <Card variant="elevated" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ksl-text-muted)]">
            Day summary
          </p>
          <ThinButton
            variant="secondary"
            onClick={() => setAnalysisOpen(true)}
            title="View weekly spend analysis"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
            <span>View spend analysis</span>
          </ThinButton>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[var(--ksl-accent-soft)]/55 border border-[var(--ksl-border)] p-3.5 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              Your spend
            </p>
            <p className="text-xl sm:text-2xl font-semibold text-[var(--ksl-text-primary)] mt-0.5 ksl-num truncate">
              {formatPaise(summary.my_total_share_paise || 0)}
            </p>
            <p className="text-[11px] text-[var(--ksl-text-secondary)] mt-0.5">
              Your total share
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--ksl-accent-soft)]/70 border border-[var(--ksl-border)] p-3.5 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              You paid
            </p>
            <p className="text-xl sm:text-2xl font-semibold text-[var(--ksl-accent-text)] mt-0.5 ksl-num truncate">
              {formatPaise(summary.my_total_paid_paise || 0)}
            </p>
            <p className="text-[11px] text-[var(--ksl-text-secondary)] mt-0.5">
              Paid out of pocket
            </p>
          </div>
        </div>

        {/* Category Share Breakdown (accessible chips + simple labelled bars; no chart library) */}
        {categoryTotals.length > 0 ? (
          <div className="pt-3 border-t border-[var(--ksl-border)] space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              Your share by category
            </p>
            <div className="space-y-2">
              {categoryTotals.map((cat) => {
                const tpl = getDailyTemplate(cat.category);
                const CatIcon = tpl.icon;
                const shareBig = BigInt(cat.share_paise || 0);
                const pct =
                  totalShareBigInt > 0n
                    ? Number((shareBig * 100n) / totalShareBigInt)
                    : 0;

                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-bold text-[var(--ksl-text-primary)] min-w-0">
                        <CatIcon
                          className="w-3.5 h-3.5 text-[var(--ksl-accent-text)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{cat.label}</span>
                        <span className="text-[11px] font-semibold text-[var(--ksl-text-muted)] ksl-num">
                          ({cat.entry_count})
                        </span>
                      </span>

                      <span className="font-semibold text-[var(--ksl-text-primary)] ksl-num shrink-0">
                        {formatPaise(cat.share_paise)}
                        {pct > 0 ? (
                          <span className="text-[11px] font-semibold text-[var(--ksl-text-muted)] ml-1.5">
                            {pct}%
                          </span>
                        ) : null}
                      </span>
                    </div>

                    <div
                      className="h-2 rounded-full bg-[var(--ksl-surface-muted)] overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--ksl-accent)] transition-colors"
                        style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </Card>

      {/* Timeline */}
      {loading ? (
        <CardListSkeleton count={3} />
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
            onClick={loadDay}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          illustration="ledger"
          title={
            selectedDay === todayIst
              ? 'No expenses yet today'
              : `No expenses on ${formatEventDate(selectedDay)}`
          }
          description="Tap + to log tea, breakfast, lunch, snacks, or any quick shared bill in a few seconds."
          action={
            <button
              type="button"
              onClick={openNewSheet}
              className={getButtonClasses({ variant: 'primary' })}
            >
              <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Add daily expense</span>
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
              Timeline ({entries.length})
            </h2>
            <span className="text-xs text-[var(--ksl-text-muted)]">
              Newest first &bull; Tap any row for settle &amp; details
            </span>
          </div>

          <div className="space-y-3">
            {entries.map((entry) => {
              const tpl = getDailyTemplate(entry.category);
              const CatIcon = tpl.icon;
              const openDisputes = Number(entry.open_disputes_count || 0);
              const pendingPays = Number(entry.pending_settlements_count || 0);

              return (
                <div
                  key={entry.expense_id}
                  onClick={() => setDetailEntry(entry)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetailEntry(entry);
                    }
                  }}
                  className="w-full min-h-[76px] text-left rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)] p-4 shadow-ksl-sm hover:shadow-ksl-md transition-colors cursor-pointer flex items-start gap-3.5"
                >
                  <span className="w-11 h-11 rounded-2xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0 mt-0.5">
                    <CatIcon className="w-5 h-5" aria-hidden="true" />
                  </span>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[var(--ksl-text-muted)] ksl-num">
                            {formatIstTimeLabel(entry.spent_at)}
                          </span>
                          {openDisputes > 0 ? (
                            <Badge variant="warn" icon={Flag} className="ksl-num">
                              {openDisputes} flag
                            </Badge>
                          ) : null}
                          {pendingPays > 0 ? (
                            <Badge variant="info" icon={Clock} className="ksl-num">
                              {pendingPays} pending
                            </Badge>
                          ) : null}
                        </div>

                        <h3 className="text-base font-semibold text-[var(--ksl-text-primary)] leading-snug break-words">
                          {entry.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
                          {formatPaise(entry.amount_paise)}
                        </span>
                        {entry.created_by === user?.id ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingEntry(entry);
                            }}
                            aria-label={`Delete ${entry.title}`}
                            className="min-w-[36px] min-h-[36px] p-2 rounded-xl text-[var(--ksl-text-muted)] hover:text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors cursor-pointer shrink-0 -mr-1"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <p className="text-xs text-[var(--ksl-text-secondary)] break-words">
                      With {formatPeopleListSummary(entry.participants, user?.id)}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <Badge variant="saffron" className="ksl-num">
                        Your share: {formatPaise(entry.my_share_paise || 0)}
                      </Badge>
                      <span className="text-[var(--ksl-text-muted)] font-semibold break-words ksl-num">
                        {formatPayersSummary(entry.payers, user?.id)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating "+" Button above bottom nav, respecting iOS/Android safe areas */}
      <button
        type="button"
        onClick={openNewSheet}
        aria-label="Add daily expense"
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 md:bottom-8 md:right-8 z-30 w-14 h-14 min-w-[56px] min-h-[56px] rounded-2xl bg-[var(--ksl-accent)] hover:bg-[var(--ksl-accent-hover)] text-[var(--ksl-on-accent)] shadow-ksl-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
      >
        <Plus className="w-6 h-6" aria-hidden="true" />
      </button>

      {/* Add / Edit Full-Screen Daily Sheet */}
      <DailyExpenseSheet
        open={addSheetOpen}
        selectedDay={selectedDay}
        currentUserId={user?.id}
        editingEntry={editingEntry}
        onClose={() => {
          setAddSheetOpen(false);
          setEditingEntry(null);
        }}
        onSaved={(savedDay) => {
          setAddSheetOpen(false);
          setEditingEntry(null);
          if (savedDay && savedDay !== selectedDay) {
            setSelectedDay(savedDay);
          } else {
            loadDay();
          }
        }}
      />

      {/* Entry Detail Sheet (reuses SettleUpSheet, DisputeSheet, Activity log) */}
      <DailyDetailSheet
        open={Boolean(detailEntry)}
        entry={detailEntry}
        currentUserId={user?.id}
        onClose={() => setDetailEntry(null)}
        onEdit={(fullExpense) => {
          setDetailEntry(null);
          setEditingEntry(fullExpense);
          setAddSheetOpen(true);
        }}
        onChanged={loadDay}
      />

      {/* Weekly Spend Analysis Sheet */}
      <DailySpendAnalysisSheet
        open={analysisOpen}
        onClose={() => setAnalysisOpen(false)}
        currentUserId={user?.id}
        fallbackEntries={entries}
      />

      {/* Clear Daily Expense History Confirmation Dialog */}
      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear all daily expense history?"
        message="This will soft-delete all daily expenses and cancel pending daily settlements across all days, resetting balances and the leaderboard to a fresh start. This cannot be undone."
        confirmLabel="Yes, clear history"
        destructive
        busy={clearBusy}
        onConfirm={handleClearHistory}
        onCancel={() => {
          if (!clearBusy) setClearConfirmOpen(false);
        }}
      />

      {/* Delete Expense Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(deletingEntry)}
        title="Delete this expense?"
        message={`Are you sure you want to delete "${deletingEntry?.title}" (${formatPaise(deletingEntry?.amount_paise || 0)})? This will remove it from all balances.`}
        confirmLabel="Yes, delete"
        destructive
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleteBusy) setDeletingEntry(null);
        }}
      />
    </section>
  );
}

