import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CheckCircle2, Coins, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { computeDailyPairNetting } from '../lib/settleHelpers';
import { computeHomeBalance } from '../lib/homeHelpers';
import { formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

export const REMIND_EVENT = 'ksl:send-payment-reminder';

export default function HomeBalanceCard() {
  const { user, role, session } = useAuth();
  const isMemberOrAdmin = Boolean(
    session && user?.id && ['member', 'admin'].includes(role)
  );

  const [loading, setLoading] = useState(true);
  const [balanceData, setBalanceData] = useState({
    netPaise: 0n,
    totalOwePaise: 0n,
    totalReceivePaise: 0n,
    status: 'settled',
  });
  const [primaryDebtor, setPrimaryDebtor] = useState(null);
  const [remindedToast, setRemindedToast] = useState('');

  const isMissingRef = useRef(false);

  const loadBalances = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || !user?.id || isMissingRef.current) {
      setLoading(false);
      return;
    }

    try {
      const [pairRes, eventsRes] = await Promise.allSettled([
        supabase.rpc('get_my_daily_pair_entries'),
        supabase.rpc('get_my_events'),
      ]);

      const pairEntries =
        pairRes.status === 'fulfilled' && !pairRes.value.error && Array.isArray(pairRes.value.data)
          ? pairRes.value.data
          : [];
      const occasionEvents =
        eventsRes.status === 'fulfilled' && !eventsRes.value.error && Array.isArray(eventsRes.value.data)
          ? eventsRes.value.data
          : [];

      if (
        (pairRes.status === 'fulfilled' && pairRes.value.error?.code === 'PGRST202') ||
        (eventsRes.status === 'fulfilled' && eventsRes.value.error?.code === 'PGRST202')
      ) {
        isMissingRef.current = true;
      }

      const dailyNetting = computeDailyPairNetting(pairEntries, user.id);
      const computed = computeHomeBalance({ dailyNetting, occasionEvents });

      setBalanceData(computed);
      const debtor = Array.isArray(dailyNetting?.youWillReceive) && dailyNetting.youWillReceive.length > 0
        ? dailyNetting.youWillReceive[0]
        : null;
      setPrimaryDebtor(debtor);
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, [isMemberOrAdmin, user?.id]);

  useEffect(() => {
    loadBalances();

    const onSettleUpdated = () => loadBalances();
    const onRefresh = () => loadBalances();
    const onVis = () => {
      if (document.visibilityState === 'visible') loadBalances();
    };

    window.addEventListener('ksl:settle-updated', onSettleUpdated);
    window.addEventListener('ksl:refresh', onRefresh);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.removeEventListener('ksl:settle-updated', onSettleUpdated);
      window.removeEventListener('ksl:refresh', onRefresh);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loadBalances]);

  const handleSendReminder = () => {
    const debtorName = primaryDebtor?.display_name || 'friend';
    const message = `Reminder sent to ${debtorName}`;
    setRemindedToast(message);

    // Broadcast reminder event so Notification center can track it
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(REMIND_EVENT, {
          detail: {
            debtorId: primaryDebtor?.other_user_id,
            debtorName,
            amountPaise: balanceData.netPaise,
            timestamp: new Date().toISOString(),
          },
        })
      );
    }

    setTimeout(() => {
      setRemindedToast('');
    }, 3500);
  };

  if (!isMemberOrAdmin) return null;

  if (loading) {
    return (
      <div className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto h-[100px] rounded-3xl bg-[var(--surface-2)] animate-pulse border border-[var(--border)]" />
    );
  }

  const { netPaise, totalOwePaise, totalReceivePaise, status } = balanceData;

  let title = 'All settled';
  let titleColor = 'text-[var(--text)]';
  let subtitle = 'No pending balances with friends';
  let Icon = CheckCircle2;
  let iconBg = 'bg-[var(--primary)]/15 text-[var(--link)]';

  if (status === 'receive') {
    title = `You get ${formatPaise(netPaise)}`;
    titleColor = 'text-[var(--accent-green-text)]';
    subtitle =
      totalOwePaise > 0n
        ? `${formatPaise(totalReceivePaise)} incoming · ${formatPaise(totalOwePaise)} to pay`
        : 'Across your daily expenses and trips';
    Icon = TrendingUp;
    iconBg = 'bg-[var(--accent-green)]/15 text-[var(--accent-green-text)]';
  } else if (status === 'owe') {
    title = `You owe ${formatPaise(-netPaise)}`;
    titleColor = 'text-[var(--accent-red-text)]';
    subtitle =
      totalReceivePaise > 0n
        ? `${formatPaise(totalReceivePaise)} incoming · ${formatPaise(totalOwePaise)} to pay`
        : 'Across your daily expenses and trips';
    Icon = TrendingDown;
    iconBg = 'bg-[var(--accent-red)]/15 text-[var(--accent-red-text)]';
  } else if (status === 'balanced') {
    title = 'All settled (₹0 net)';
    titleColor = 'text-[var(--text)]';
    subtitle = `${formatPaise(totalReceivePaise)} incoming · ${formatPaise(totalOwePaise)} to pay`;
    Icon = Coins;
    iconBg = 'bg-[var(--primary)]/15 text-[var(--link)]';
  }

  return (
    <section
      aria-label="Your balance summary"
      className="relative w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm p-4 sm:p-5 flex items-center justify-between gap-3 text-left"
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <div
          className={`w-11 h-11 rounded-2xl ${iconBg} flex items-center justify-center shrink-0 shadow-sm`}
        >
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            Balance
          </p>
          <h3
            className={`font-display font-bold text-lg sm:text-xl truncate ${titleColor} ksl-num`}
          >
            {title}
          </h3>
          <p className="text-xs text-[var(--muted)] truncate">{subtitle}</p>
        </div>
      </div>

      {status === 'owe' ? (
        <Link
          to="/settle"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--primary)] text-[var(--text)] hover:text-[var(--on-primary)] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 border border-[var(--border)] hover:border-transparent transition-all shrink-0 active:scale-95 shadow-sm"
        >
          <span>Settle up</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      ) : null}

      {status === 'receive' ? (
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/settle"
            aria-label="Settle up"
            title="Settle up"
            className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text)] inline-flex items-center justify-center border border-[var(--border)] transition-all shrink-0 active:scale-95 shadow-sm"
          >
            <Wallet className="w-5 h-5" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={handleSendReminder}
            aria-label="Send reminder"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs inline-flex items-center gap-1.5 shadow-sm active:scale-95 hover:opacity-95 transition-all shrink-0 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>{remindedToast ? 'Sent!' : 'Remind'}</span>
          </button>
        </div>
      ) : null}

      {remindedToast ? (
        <div
          role="status"
          aria-live="polite"
          className="absolute -top-3 right-4 px-3 py-1 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-xs font-semibold shadow-ksl-md animate-fade-in"
        >
          {remindedToast}
        </div>
      ) : null}
    </section>
  );
}

