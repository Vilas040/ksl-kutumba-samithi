import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { Badge, SheetModal, ThinButton } from './ui';
import { computeWeeklyAnalysis } from '../lib/dailyAnalysisHelpers';
import { formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

function formatShortDate(isoDateStr) {
  if (!isoDateStr) return '';
  const d = new Date(isoDateStr + 'T00:00:00Z');
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export default function DailySpendAnalysisSheet({
  open,
  onClose,
  currentUserId,
  fallbackEntries = [],
}) {
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState([]);

  const loadData = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      if (supabase) {
        const { data, error } = await supabase.rpc('get_my_weekly_daily_expenses');
        if (!error && Array.isArray(data)) {
          setEntries(data);
          return;
        }
      }
      // Graceful fallback to entries passed from page
      setEntries(fallbackEntries || []);
    } catch {
      setEntries(fallbackEntries || []);
    } finally {
      setLoading(false);
    }
  }, [open, fallbackEntries]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const analysis = computeWeeklyAnalysis({
    rawEntries: entries.length > 0 ? entries : fallbackEntries,
    callerId: currentUserId,
  });

  const {
    boundaries,
    currentWeekTotalPaise,
    prevWeekTotalPaise,
    dailyBars,
    categoryShares,
    creativeInsight,
  } = analysis;

  const todayIso = new Date().toISOString().slice(0, 10);

  // Comparison between current and previous week
  const diffPaise = currentWeekTotalPaise - prevWeekTotalPaise;
  const isHigher = diffPaise > 0n;

  return (
    <SheetModal
      open={open}
      titleId="daily-spend-analysis-title"
      title={
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="truncate">Spend Analysis</span>
        </span>
      }
      subtitle={`Weekly Cycle · Monday to Sunday 11:59 PM IST`}
      onClose={onClose}
      closeLabel="Close spend analysis"
      maxWidthClass="sm:max-w-xl"
      footer={
        <div className="flex items-center justify-end w-full">
          <ThinButton variant="secondary" onClick={onClose} aria-label="Close">
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close</span>
          </ThinButton>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Weekly Header Card */}
        <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ksl-text-secondary)]">
              <Calendar className="w-4 h-4 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              <span>
                {formatShortDate(boundaries.currMon)} – {formatShortDate(boundaries.currSun)}
              </span>
            </div>
            <Badge variant="saffron">Weekly Reset: Mon</Badge>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                This Week&apos;s Spend
              </p>
              <p className="text-3xl font-bold text-[var(--ksl-text-primary)] ksl-num mt-0.5">
                {formatPaise(currentWeekTotalPaise)}
              </p>
            </div>

            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                Previous Week
              </p>
              <p className="text-base font-semibold text-[var(--ksl-text-secondary)] ksl-num mt-0.5">
                {formatPaise(prevWeekTotalPaise)}
              </p>
            </div>
          </div>

          {prevWeekTotalPaise > 0n ? (
            <div className="pt-2 border-t border-[var(--ksl-border)] flex items-center gap-1.5 text-xs text-[var(--ksl-text-secondary)]">
              {isHigher ? (
                <>
                  <TrendingUp className="w-4 h-4 text-[var(--ksl-warn-text)] shrink-0" aria-hidden="true" />
                  <span>
                    {formatPaise(diffPaise)} more than last week so far.
                  </span>
                </>
              ) : (
                <>
                  <TrendingDown className="w-4 h-4 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                  <span>
                    {formatPaise(-diffPaise)} less than last week.
                  </span>
                </>
              )}
            </div>
          ) : (
            <p className="pt-2 border-t border-[var(--ksl-border)] text-xs text-[var(--ksl-text-muted)]">
              Stats automatically refresh every Monday at 00:00 IST.
            </p>
          )}
        </div>

        {/* Creative Personality Insight */}
        <div className="rounded-2xl bg-[var(--ksl-accent-soft)]/60 border border-[var(--ksl-border)] p-4 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl" role="img" aria-label={creativeInsight.title}>
              {creativeInsight.icon}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-[var(--ksl-text-primary)] truncate">
                  {creativeInsight.title}
                </h3>
                <Sparkles className="w-3.5 h-3.5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[11px] text-[var(--ksl-text-muted)]">Your weekly spending personality</p>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] leading-relaxed italic">
            &ldquo;{creativeInsight.quote}&rdquo;
          </p>
        </div>

        {/* 7-Day Spending Bar Chart */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              Daily Spending (Mon – Sun)
            </h3>
            <span className="text-[11px] text-[var(--ksl-text-muted)]">Peak day scaled</span>
          </div>

          <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4">
            <div className="grid grid-cols-7 gap-1.5 sm:gap-3 items-end h-36 pt-6 pb-2">
              {dailyBars.map((b) => {
                const isToday = b.date === todayIso;
                const hasSpend = b.totalPaise > 0n;

                return (
                  <div
                    key={b.date}
                    className="flex flex-col items-center justify-end h-full min-w-0 group"
                  >
                    {/* Amount tooltip/label above bar */}
                    <span className="text-[10px] font-semibold text-[var(--ksl-text-muted)] truncate mb-1 ksl-num">
                      {hasSpend ? `₹${Math.round(Number(b.totalPaise) / 100)}` : '—'}
                    </span>

                    {/* Bar Pillar */}
                    <div className="w-full max-w-[28px] h-20 bg-[var(--ksl-surface-muted)] rounded-lg flex items-end p-0.5 overflow-hidden">
                      <div
                        className={`w-full rounded-md transition-all duration-300 ${
                          isToday
                            ? 'bg-[var(--ksl-accent)] shadow-ksl-sm'
                            : hasSpend
                              ? 'bg-[var(--ksl-accent-soft)] group-hover:bg-[var(--ksl-accent)]'
                              : 'bg-transparent'
                        }`}
                        style={{ height: `${b.percentage}%` }}
                      />
                    </div>

                    {/* Day label */}
                    <span
                      className={`text-[11px] font-bold mt-2 truncate ${
                        isToday
                          ? 'text-[var(--ksl-accent-text)] underline underline-offset-2'
                          : 'text-[var(--ksl-text-secondary)]'
                      }`}
                    >
                      {b.dayShort}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Category Breakdown */}
        {categoryShares.length > 0 ? (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
              Where Your Money Went
            </h3>
            <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] divide-y divide-[var(--ksl-border)] overflow-hidden">
              {categoryShares.map((cat) => {
                const CatIcon = cat.icon;
                return (
                  <div
                    key={cat.category}
                    className="p-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0">
                        <CatIcon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--ksl-text-primary)] truncate">
                          {cat.label}
                        </p>
                        <p className="text-[11px] text-[var(--ksl-text-muted)] ksl-num">
                          {cat.percentage}% of weekly spend
                        </p>
                      </div>
                    </div>

                    <p className="font-bold text-[var(--ksl-text-primary)] ksl-num shrink-0">
                      {formatPaise(cat.totalPaise)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </SheetModal>
  );
}

