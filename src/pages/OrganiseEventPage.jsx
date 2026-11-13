import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import OrganiseEventCard from '../components/OrganiseEventCard';
import OrganiseEventSheet from '../components/OrganiseEventSheet';
import {
  CardListSkeleton,
  EmptyState,
  PageHeader,
  SubPageHeader,
  Tabs,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { subscribeOrganiseUpdated, useServerClock } from '../hooks/useServerClock';
import {
  formatOrganiseError,
  getPlannedEventState,
} from '../lib/organiseHelpers';
import { supabase } from '../lib/supabase';

export default function OrganiseEventPage() {
  const { user } = useAuth();
  const { nowMs } = useServerClock({ enabled: true, intervalMs: 1000 });

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('upcoming_today'); // 'upcoming_today' | 'past' | 'cancelled' | 'all'
  const [createOpen, setCreateOpen] = useState(false);

  const loadEvents = useCallback(async ({ silent = false } = {}) => {
    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_my_planned_events');
      if (rpcErr) {
        setError(
          formatOrganiseError(
            rpcErr,
            'Could not load organised events right now.'
          )
        );
        return;
      }
      setEvents(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        formatOrganiseError(
          err,
          'Could not load organised events. Check your connection.'
        )
      );
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadEvents();
    return subscribeOrganiseUpdated(() => loadEvents({ silent: true }));
  }, [loadEvents]);

  const grouped = useMemo(() => {
    const active = [];
    const past = [];
    const cancelled = [];

    for (const ev of events) {
      const state = getPlannedEventState(ev, nowMs);
      if (state === 'cancelled') cancelled.push(ev);
      else if (state === 'past') past.push(ev);
      else active.push(ev);
    }

    return {
      upcoming_today: active,
      past,
      cancelled,
      all: events,
    };
  }, [events, nowMs]);

  const tabItems = [
    { id: 'upcoming_today', label: 'Upcoming & Today', count: grouped.upcoming_today.length },
    { id: 'past', label: 'Past', count: grouped.past.length },
    { id: 'cancelled', label: 'Cancelled', count: grouped.cancelled.length },
    { id: 'all', label: 'All', count: grouped.all.length },
  ];

  const visibleEvents = grouped[activeTab] || [];

  return (
    <section className="ksl-stagger space-y-6">
      <SubPageHeader
        title="Organise an event"
        fallbackPath="/"
        rightSlot={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadEvents()}
              disabled={loading}
              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
            >
              <RefreshCw
                className={`w-5 h-5 shrink-0 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={getButtonClasses({ variant: 'primary', size: 'sm' })}
            >
              <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Plan event</span>
            </button>
          </div>
        }
      />

      <PageHeader
        kicker="KSL Meetups & Plans"
        kickerIcon={CalendarPlus}
        kickerVariant="saffron"
        title="Organise an event"
        subtitle="Schedule hangouts, track who's coming in real time, and start splitting bills in one tap."
      />

      <Tabs
        items={tabItems}
        activeId={activeTab}
        onChange={setActiveTab}
        ariaLabel="Filter planned events"
      />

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
            onClick={() => loadEvents()}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      ) : visibleEvents.length === 0 ? (
        <EmptyState
          illustration="kaapi"
          title={
            activeTab === 'upcoming_today'
              ? 'No upcoming events yet'
              : activeTab === 'past'
                ? 'No past events yet'
                : activeTab === 'cancelled'
                  ? 'No cancelled events'
                  : 'No organised events yet'
          }
          description='Tap "Plan event" to pick a time, drop a pin on the map, and invite friends.'
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={getButtonClasses({ variant: 'primary' })}
            >
              <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Plan event</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleEvents.map((ev) => (
            <OrganiseEventCard
              key={ev.id}
              event={ev}
              currentUserId={user?.id}
              nowMs={nowMs}
              onUpdated={() => loadEvents({ silent: true })}
            />
          ))}
        </div>
      )}

      <OrganiseEventSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          loadEvents({ silent: true });
        }}
      />
    </section>
  );
}
