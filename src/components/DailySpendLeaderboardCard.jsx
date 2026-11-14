import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import Avatar from './Avatar';
import { Badge } from './ui';
import { useAuth } from '../hooks/useAuth';
import { formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

function formatMonthRange(startStr, endStr) {
  if (!startStr) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return `${start.getDate()} ${start.toLocaleDateString('en-IN', { month: 'short' })} – ${end.getDate()} ${end.toLocaleDateString('en-IN', { month: 'short' })}`;
  }
  const s = new Date(startStr + 'T00:00:00Z');
  const e = new Date((endStr || startStr) + 'T00:00:00Z');
  const sDate = s.getUTCDate();
  const eDate = e.getUTCDate();
  const monthName = s.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
  return `${sDate} ${monthName} – ${eDate} ${monthName}`;
}

const ITEMS_PER_SLIDE = 3;

export default function DailySpendLeaderboardCard() {
  const { session } = useAuth();
  const [loading, setLoading] = useState(true);
  const [leaderboard, setLeaderboard] = useState([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  const isMissingRef = useRef(false);
  const isHoveredRef = useRef(false);

  const loadLeaderboard = useCallback(async () => {
    if (!supabase || !session || isMissingRef.current) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_monthly_daily_expense_leaderboard');
      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('function')
        ) {
          isMissingRef.current = true;
        }
        setLeaderboard([]);
        return;
      }

      if (Array.isArray(data)) {
        setLeaderboard(data);
      } else {
        setLeaderboard([]);
      }
    } catch {
      setLeaderboard([]);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    loadLeaderboard();
    const handleRefresh = () => loadLeaderboard();
    window.addEventListener('ksl:refresh', handleRefresh);
    return () => window.removeEventListener('ksl:refresh', handleRefresh);
  }, [loadLeaderboard]);

  // Group entries into slides of 3 items each for carousel
  const slides = useMemo(() => {
    if (leaderboard.length === 0) return [];
    const chunks = [];
    for (let i = 0; i < leaderboard.length; i += ITEMS_PER_SLIDE) {
      chunks.push(leaderboard.slice(i, i + ITEMS_PER_SLIDE));
    }
    return chunks;
  }, [leaderboard]);

  const totalSlides = slides.length;

  // Auto-advance carousel every 6s when not paused and not hovered
  useEffect(() => {
    if (totalSlides <= 1 || paused) return;

    const timer = setInterval(() => {
      if (!isHoveredRef.current) {
        setCurrentSlide((prev) => (prev + 1) % totalSlides);
      }
    }, 6000);

    return () => clearInterval(timer);
  }, [totalSlides, paused]);

  const activeSlideIndex = totalSlides > 0 ? currentSlide % totalSlides : 0;
  const activeItems = slides[activeSlideIndex] || [];
  const monthRangeText = leaderboard[0]
    ? formatMonthRange(leaderboard[0].month_start, leaderboard[0].month_end)
    : formatMonthRange();

  if (loading) {
    return (
      <div className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto h-[180px] rounded-3xl bg-[var(--surface-2)] animate-pulse border border-[var(--border)]" />
    );
  }

  return (
    <section
      aria-label="Monthly Daily Spenders Leaderboard"
      className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto rounded-3xl bg-[var(--surface-1)] border border-[var(--border)] p-4 sm:p-5 shadow-ksl-sm transition-shadow hover:shadow-ksl-md relative overflow-hidden"
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="saffron" icon={Trophy}>
            Monthly Spenders
          </Badge>
          <span className="text-xs font-semibold text-[var(--ksl-text-secondary)] truncate">
            {monthRangeText}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {totalSlides > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume autoplay' : 'Pause autoplay'}
                title={paused ? 'Resume autoplay' : 'Pause autoplay'}
                className="w-7 h-7 rounded-lg bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides)
                }
                aria-label="Previous slide"
                className="w-7 h-7 rounded-lg bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentSlide((prev) => (prev + 1) % totalSlides)}
                aria-label="Next slide"
                className="w-7 h-7 rounded-lg bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : null}

          <Link
            to="/daily"
            aria-label="Open Daily Expenses"
            className="text-xs font-bold text-[var(--ksl-accent-text)] hover:underline inline-flex items-center gap-1 ml-1"
          >
            <span>Daily</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Leaderboard Table / Slide Items */}
      {leaderboard.length === 0 ? (
        <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-5 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-[var(--ksl-accent-text)] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--ksl-text-primary)]">
            No daily expenses recorded for this month yet.
          </p>
          <p className="text-xs text-[var(--ksl-text-secondary)]">
            Every tea, auto, metro, or lunch shared across members ranks automatically here!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Table Header: 4 columns */}
          <div className="grid grid-cols-12 gap-2 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ksl-text-muted)] border-b border-[var(--ksl-border)]">
            <span className="col-span-2">Place</span>
            <span className="col-span-5">Name</span>
            <span className="col-span-3 text-center sm:text-left">Period</span>
            <span className="col-span-2 text-right">Spent</span>
          </div>

          {/* Slide Rows */}
          <div className="divide-y divide-[var(--ksl-border)]">
            {activeItems.map((item) => {
              const rankNum = Number(item.rank);
              const isFirst = rankNum === 1;
              const isSecond = rankNum === 2;
              const isThird = rankNum === 3;

              return (
                <div
                  key={item.user_id}
                  className={`grid grid-cols-12 gap-2 items-center px-3 py-2.5 rounded-xl transition-colors ${
                    isFirst
                      ? 'bg-[var(--ksl-accent-soft)]/50 border border-[var(--ksl-accent)]/40 shadow-ksl-sm'
                      : 'hover:bg-[var(--ksl-surface-muted)]'
                  }`}
                >
                  {/* Column 1: Place / Rank */}
                  <div className="col-span-2 flex items-center gap-1">
                    <span
                      className={`inline-flex items-center justify-center font-bold text-xs rounded-md px-1.5 py-0.5 ksl-num ${
                        isFirst
                          ? 'bg-[var(--ksl-accent)] text-white shadow-ksl-sm'
                          : isSecond
                            ? 'bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-primary)] border border-[var(--ksl-border)]'
                            : isThird
                              ? 'bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-secondary)]'
                              : 'text-[var(--ksl-text-muted)]'
                      }`}
                    >
                      #{rankNum}
                    </span>
                  </div>

                  {/* Column 2: Name Box + Crown for #1 */}
                  <div className="col-span-5 flex items-center gap-2 min-w-0">
                    <Avatar
                      url={item.avatar_url}
                      name={item.display_name}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="inline-flex items-center gap-1 min-w-0">
                      {isFirst ? (
                        <span
                          className="text-sm shrink-0 inline-block drop-shadow"
                          title="Rank #1 Leader"
                          aria-label="Crown"
                          role="img"
                        >
                          👑
                        </span>
                      ) : null}
                      <span
                        className={`text-xs sm:text-sm truncate ${
                          isFirst
                            ? 'font-bold text-[var(--ksl-accent-text)]'
                            : 'font-semibold text-[var(--ksl-text-primary)]'
                        }`}
                        title={item.display_name}
                      >
                        {item.display_name}
                      </span>
                    </div>
                  </div>

                  {/* Column 3: Month Date Range */}
                  <div className="col-span-3 text-[11px] text-[var(--ksl-text-secondary)] truncate text-center sm:text-left">
                    {formatMonthRange(item.month_start, item.month_end)}
                  </div>

                  {/* Column 4: Amount Spent */}
                  <div className="col-span-2 text-right">
                    <span
                      className={`text-xs sm:text-sm font-bold ksl-num ${
                        isFirst
                          ? 'text-[var(--ksl-accent-text)]'
                          : 'text-[var(--ksl-text-primary)]'
                      }`}
                    >
                      {formatPaise(item.total_spent_paise)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Carousel Pagination Dots */}
          {totalSlides > 1 ? (
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeSlideIndex
                      ? 'w-5 bg-[var(--ksl-accent)]'
                      : 'w-1.5 bg-[var(--ksl-border-strong)]'
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

