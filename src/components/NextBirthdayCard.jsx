import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cake, ChevronRight, Sparkles } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '../hooks/useAuth';
import {
  formatBirthdayCountdown,
  formatBirthdayDisplay,
  formatBirthdayNames,
  groupBirthdaysByDate,
} from '../lib/homeHelpers';
import { supabase } from '../lib/supabase';

export default function NextBirthdayCard() {
  const { user, role, session } = useAuth();
  const isMemberOrAdmin = Boolean(
    session && user?.id && ['member', 'admin'].includes(role)
  );

  const [loading, setLoading] = useState(true);
  const [birthdayRows, setBirthdayRows] = useState([]);
  const isMissingRef = useRef(false);

  const loadBirthdays = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || isMissingRef.current) {
      setBirthdayRows([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_next_birthdays', {
        limit_count: 5,
      });

      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setBirthdayRows([]);
        return;
      }

      if (Array.isArray(data)) {
        setBirthdayRows(data);
      } else {
        setBirthdayRows([]);
      }
    } catch {
      setBirthdayRows([]);
    } finally {
      setLoading(false);
    }
  }, [isMemberOrAdmin]);

  useEffect(() => {
    loadBirthdays();

    const onUpdated = () => loadBirthdays();
    const onVis = () => {
      if (document.visibilityState === 'visible') loadBirthdays();
    };

    window.addEventListener('ksl:birthday-updated', onUpdated);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.removeEventListener('ksl:birthday-updated', onUpdated);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loadBirthdays]);

  if (!isMemberOrAdmin) return null;

  if (loading) {
    return (
      <div className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto h-[100px] rounded-3xl bg-[var(--surface-2)] animate-pulse border border-[var(--border)]" />
    );
  }

  // Nobody has set a birthday
  if (birthdayRows.length === 0) {
    return (
      <Link
        to="/profile"
        className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm p-4 sm:p-5 flex items-center justify-between gap-3 text-left group hover:border-[var(--primary)] transition-colors"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
            <Cake className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs sm:text-sm text-[var(--muted)] group-hover:text-[var(--text)] transition-colors">
            Add your birthday in Profile to join the birthday list.
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-[var(--muted)] shrink-0 group-hover:translate-x-0.5 transition-transform" />
      </Link>
    );
  }

  const { firstGroup, secondGroup } = groupBirthdaysByDate(birthdayRows);
  if (firstGroup.length === 0) return null;

  const firstEntry = firstGroup[0];
  const names = formatBirthdayNames(firstGroup);
  const dateFormatted = formatBirthdayDisplay(firstEntry.day, firstEntry.month);
  const countdownText = formatBirthdayCountdown(firstEntry.days_left);
  const isToday = firstEntry.days_left === 0;

  let pillClasses =
    'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]';
  if (isToday) {
    pillClasses =
      'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-sm';
  } else if (firstEntry.days_left === 1) {
    pillClasses =
      'bg-[var(--primary)]/15 text-[var(--link)] font-semibold';
  }

  return (
    <section
      aria-label="Upcoming birthdays"
      className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm p-4 sm:p-5 space-y-3 text-left"
    >
      <div className="flex items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {/* Avatar(s) */}
          <div className="relative shrink-0">
            <Avatar
              src={firstEntry.avatar_url || firstEntry.avatar}
              name={firstEntry.display_name}
              sizeClass="w-11 h-11 text-xs"
              roundedClass="rounded-2xl"
            />
            {isToday ? (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center shadow-sm"
              >
                <Sparkles className="w-3 h-3" />
              </span>
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
              <Cake className="w-3.5 h-3.5 text-[var(--link)]" aria-hidden="true" />
              <span>Next birthday</span>
            </p>
            <h3 className="font-display font-bold text-sm sm:text-base text-[var(--text)] truncate">
              {names}
            </h3>
            <p className="text-xs text-[var(--muted)]">{dateFormatted}</p>
          </div>
        </div>

        {/* Days left pill */}
        <span
          className={`px-3 py-1 rounded-full text-xs shrink-0 whitespace-nowrap ${pillClasses}`}
        >
          {countdownText}
        </span>
      </div>

      {/* Second upcoming date (if exists) */}
      {secondGroup.length > 0 ? (
        <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--muted)] flex items-center gap-1.5 truncate">
          <span className="font-semibold text-[var(--text-secondary)]">Then:</span>
          <span className="truncate">
            {formatBirthdayNames(secondGroup)}, {formatBirthdayCountdown(secondGroup[0].days_left)}
          </span>
        </div>
      ) : null}
    </section>
  );
}

