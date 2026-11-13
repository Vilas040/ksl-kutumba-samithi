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
  Lock,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Badge,
  CardListSkeleton,
  EmptyState,
  PageHeader,
  SubPageHeader,
  getButtonClasses,
} from '../components/ui';
import { supabase } from '../lib/supabase';
import { formatPaise } from '../lib/money';
import { formatEventDate, formatEventError } from '../lib/eventHelpers';

function BalanceBadge({ netPaise }) {
  const net = Number(netPaise || 0);

  if (net > 0) {
    return (
      <Badge variant="teal" icon={ArrowDownLeft} className="ksl-num">
        Gets back {formatPaise(net)}
      </Badge>
    );
  }

  if (net < 0) {
    return (
      <Badge variant="warn" icon={ArrowUpRight} className="ksl-num">
        Owes {formatPaise(-net)}
      </Badge>
    );
  }

  return (
    <Badge variant="neutral" icon={CheckCircle2}>
      Settled
    </Badge>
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
    <section className="ksl-stagger space-y-6">
      <SubPageHeader
        title="Expenses"
        fallbackPath="/"
        rightSlot={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadEvents}
              disabled={loading}
              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <Link
              to="/expenses/new"
              className={getButtonClasses({ variant: 'primary', size: 'sm' })}
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Add expense</span>
            </Link>
          </div>
        }
      />

      <PageHeader
        kicker="KSL Trip & Hangout Expenses"
        kickerIcon={IndianRupee}
        kickerVariant="saffron"
        title="Expenses"
        subtitle="Pick a trip or hangout to add bills and see who owes whom. Only trips you joined appear here."
      />

      {/* Loading */}
      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-5 space-y-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <div className="flex items-start gap-3">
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
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          illustration="ledger"
          title="No expenses yet"
          description='Tap "Add expense" to enter your trip or hangout name, choose the friends involved, and add bills.'
          action={
            <Link to="/expenses/new" className={getButtonClasses({ variant: 'primary' })}>
              <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Add expense</span>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const isClosed = ev.status === 'closed';

            return (
              <Link
                key={ev.id}
                to={`/expenses/${ev.id}`}
                className="ksl-pressable group min-w-0 rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)] p-5 shadow-ksl-sm hover:shadow-ksl-md transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <h2 className="text-lg font-semibold text-[var(--ksl-text-primary)] group-hover:text-[var(--ksl-accent-text)] leading-snug break-words min-w-0 transition-colors">
                      {ev.name}
                    </h2>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isClosed ? (
                        <Badge variant="neutral" icon={Lock}>
                          Closed
                        </Badge>
                      ) : (
                        <Badge variant="saffron">Open</Badge>
                      )}
                      <ChevronRight
                        className="w-5 h-5 text-[var(--ksl-text-muted)] group-hover:text-[var(--ksl-accent-text)] transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[var(--ksl-text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-5 h-5 text-[var(--ksl-text-muted)] shrink-0" aria-hidden="true" />
                      <span>{formatEventDate(ev.event_date)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 ksl-num">
                      <Users className="w-5 h-5 text-[var(--ksl-text-muted)] shrink-0" aria-hidden="true" />
                      <span>
                        {ev.participant_count}{' '}
                        {Number(ev.participant_count) === 1 ? 'person' : 'people'}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--ksl-border)] flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                      Total spent
                    </p>
                    <p className="text-base font-semibold text-[var(--ksl-text-primary)] ksl-num">
                      {formatPaise(ev.total_spent_paise ?? ev.total_paise ?? 0)}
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
