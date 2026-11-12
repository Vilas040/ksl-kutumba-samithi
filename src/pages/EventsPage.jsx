import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  IndianRupee,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatPaise } from '../lib/money';
import { formatEventDate, formatEventError } from '../lib/eventHelpers';

function BalanceBadge({ netPaise }) {
  const net = Number(netPaise || 0);

  if (net > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCF2E6] text-[#2D6A4F] text-xs font-extrabold">
        <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Gets back {formatPaise(net)}</span>
      </span>
    );
  }

  if (net < 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#DC2626] text-xs font-extrabold">
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Owes {formatPaise(-net)}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F7EFE4] text-[#5C4B3E] text-xs font-bold">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Settled</span>
    </span>
  );
}

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // { message, code } | null

  const loadEvents = useCallback(async () => {
    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('get_my_events');
      if (rpcError) {
        setError(
          formatEventError(
            rpcError,
            'Could not load your events right now. Please try again.'
          )
        );
        return;
      }

      setEvents(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        formatEventError(
          err,
          'Could not load your events. Check your internet connection.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDE8DC] text-[#C94F1D] text-xs font-bold">
            <IndianRupee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>KSL Trip &amp; Hangout Expenses</span>
          </div>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-extrabold text-[#231B15] tracking-tight break-words">
            Expenses
          </h1>
          <p className="text-sm text-[#5C4B3E] break-words">
            Pick a trip or hangout to add bills and see who owes whom. Only trips you joined appear here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadEvents}
            disabled={loading}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          <Link
            to="/expenses/new"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add expense</span>
          </Link>
        </div>
      </div>

      {/* Loading */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-3xl bg-white border border-[#EADFD2] p-8 flex items-center justify-center gap-3 text-[#5C4B3E]"
        >
          <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
          <span className="text-sm font-medium">Loading your events...</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-3xl bg-[#FEF2F2] border border-[#FECACA] p-5 space-y-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold break-words">{error.message}</p>
              {error.code ? (
                <p className="text-[11px] opacity-80">Code: {error.code}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={loadEvents}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#231B15] text-white font-semibold text-sm cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FDE8DC] text-[#C94F1D] flex items-center justify-center mx-auto">
            <IndianRupee className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-extrabold text-[#231B15]">
              No expenses yet
            </h2>
            <p className="text-sm text-[#5C4B3E]">
              Tap &ldquo;Add expense&rdquo; to enter your trip or hangout name, choose the friends involved, and add bills.
            </p>
          </div>
          <Link
            to="/expenses/new"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add expense</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const isClosed = ev.status === 'closed';

            return (
              <Link
                key={ev.id}
                to={`/expenses/${ev.id}`}
                className="group min-w-0 rounded-3xl bg-white/95 border border-[#EADFD2] hover:border-[#E86A33] p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <h2 className="text-lg font-extrabold text-[#231B15] group-hover:text-[#C94F1D] leading-snug break-words min-w-0">
                      {ev.name}
                    </h2>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isClosed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFECE8] text-[#4A3A2E] text-xs font-bold">
                          <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Closed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFF2DF] text-[#B45309] text-xs font-bold">
                          Open
                        </span>
                      )}
                      <ChevronRight
                        className="w-5 h-5 text-[#9C8673] group-hover:text-[#E86A33]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[#5C4B3E]">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#7A5438] shrink-0" aria-hidden="true" />
                      <span>{formatEventDate(ev.event_date)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#7A5438] shrink-0" aria-hidden="true" />
                      <span>
                        {ev.participant_count}{' '}
                        {Number(ev.participant_count) === 1 ? 'person' : 'people'}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F2E9DF] flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5438]">
                      Total spent
                    </p>
                    <p className="text-base font-extrabold text-[#231B15]">
                      {formatPaise(ev.total_spent_paise || 0)}
                    </p>
                  </div>

                  <BalanceBadge netPaise={ev.my_net_paise || 0} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

