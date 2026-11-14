import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Check,
  CheckCircle2,
  HandCoins,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import DisputeSheet from './DisputeSheet';
import { useAuth } from '../hooks/useAuth';
import { useServerClock } from '../hooks/useServerClock';
import { emitSaalaUpdated } from '../hooks/useSaalaWaitingCount';
import { emitSettleUpdated } from '../hooks/useSettleWaitingCount';
import { formatCountdown } from '../lib/organiseHelpers';
import { formatPaise } from '../lib/money';
import { supabase } from '../lib/supabase';

function EventCountdownText({ startsAt }) {
  const { nowMs } = useServerClock({ enabled: true, intervalMs: 1000 });
  const countdown = formatCountdown(startsAt, nowMs);
  return (
    <span className="font-semibold text-xs text-[var(--link)] ksl-num">
      {countdown.text}
    </span>
  );
}

export default function NotificationCarousel() {
  const { user, role, session } = useAuth();
  const navigate = useNavigate();
  const isMemberOrAdmin = Boolean(
    session && user?.id && ['member', 'admin'].includes(role)
  );

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0); // 0 to 100
  const [busyItemKey, setBusyItemKey] = useState(null);
  const [animatingOutKey, setAnimatingOutKey] = useState(null);
  const [disputeState, setDisputeState] = useState({ open: false, item: null });

  const containerRef = useRef(null);
  const isHoveredRef = useRef(false);
  const isTouchedRef = useRef(false);
  const isFocusedRef = useRef(false);
  const isVisibleRef = useRef(true);
  const isIntersectingRef = useRef(true);
  const touchStartXRef = useRef(0);
  const touchCurrentXRef = useRef(0);
  const missingRpcsRef = useRef(new Set());

  const fetchItems = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || !user?.id) {
      setItems([]);
      setLoading(false);
      return;
    }

    try {
      const settlePromise = missingRpcsRef.current.has('get_my_pending_settlements')
        ? Promise.resolve({ data: [] })
        : supabase.rpc('get_my_pending_settlements');

      const saalaWaitingPromise = missingRpcsRef.current.has('get_my_saala_waiting')
        ? Promise.resolve({ data: [] })
        : supabase.rpc('get_my_saala_waiting');

      const eventsPromise = missingRpcsRef.current.has('get_my_planned_events')
        ? Promise.resolve({ data: [] })
        : supabase.rpc('get_my_planned_events');

      const convsPromise = missingRpcsRef.current.has('get_my_conversations')
        ? Promise.resolve({ data: [] })
        : supabase.rpc('get_my_conversations');

      const saalaFeedPromise = missingRpcsRef.current.has('get_saala_feed')
        ? Promise.resolve({ data: [] })
        : supabase.rpc('get_saala_feed');

      const [pendingSettleRes, saalaWaitingRes, eventsRes, convsRes, saalaFeedRes] =
        await Promise.allSettled([
          settlePromise,
          saalaWaitingPromise,
          eventsPromise,
          convsPromise,
          saalaFeedPromise,
        ]);

      // Check if any RPC returned PGRST202 / 404 (function does not exist)
      if (pendingSettleRes.status === 'fulfilled' && pendingSettleRes.value.error?.code === 'PGRST202') {
        missingRpcsRef.current.add('get_my_pending_settlements');
      }
      if (saalaWaitingRes.status === 'fulfilled' && saalaWaitingRes.value.error?.code === 'PGRST202') {
        missingRpcsRef.current.add('get_my_saala_waiting');
      }
      if (eventsRes.status === 'fulfilled' && eventsRes.value.error?.code === 'PGRST202') {
        missingRpcsRef.current.add('get_my_planned_events');
      }
      if (convsRes.status === 'fulfilled' && convsRes.value.error?.code === 'PGRST202') {
        missingRpcsRef.current.add('get_my_conversations');
      }
      if (saalaFeedRes.status === 'fulfilled' && saalaFeedRes.value.error?.code === 'PGRST202') {
        missingRpcsRef.current.add('get_saala_feed');
      }

      const newItems = [];

      // a) Payments waiting for my confirmation
      if (pendingSettleRes.status === 'fulfilled' && Array.isArray(pendingSettleRes.value.data)) {
        for (const item of pendingSettleRes.value.data) {
          if (item.to_user === user.id) {
            newItems.push({
              type: 'settle_payment',
              uniqueKey: `settle-${item.kind}-${item.id || item.batch_id}`,
              priority: 1,
              title: `${item.from_display_name || 'A friend'} says they paid you ${formatPaise(item.amount_paise)}`,
              avatarUrl: item.from_avatar_url,
              name: item.from_display_name || 'KSL Friend',
              amountPaise: item.amount_paise,
              raw: item,
            });
          }
        }
      }

      if (saalaWaitingRes.status === 'fulfilled' && Array.isArray(saalaWaitingRes.value.data)) {
        for (const item of saalaWaitingRes.value.data) {
          const isRepay = item.payment_kind === 'repayment';
          newItems.push({
            type: 'saala_payment',
            uniqueKey: `saala-pay-${item.payment_kind}-${item.id}`,
            priority: 1,
            title: isRepay
              ? `${item.counterparty_name || 'A friend'} says they repaid you ${formatPaise(item.amount_paise)}`
              : `${item.counterparty_name || 'A friend'} says they lent you ${formatPaise(item.amount_paise)}`,
            avatarUrl: item.counterparty_avatar_url,
            name: item.counterparty_name || 'KSL Friend',
            amountPaise: item.amount_paise,
            raw: item,
          });
        }
      }

      // b) Nearest upcoming event I am invited to
      if (eventsRes.status === 'fulfilled' && Array.isArray(eventsRes.value.data)) {
        const nowIso = new Date().toISOString();
        const upcoming = eventsRes.value.data
          .filter((ev) => !ev.cancelled_at && ev.starts_at > nowIso)
          .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));

        if (upcoming.length > 0) {
          const nearest = upcoming[0];
          newItems.push({
            type: 'event',
            uniqueKey: `event-${nearest.id}`,
            priority: 2,
            title: nearest.name,
            startsAt: nearest.starts_at,
            eventId: nearest.id,
          });
        }
      }

      // c) New messages
      if (convsRes.status === 'fulfilled' && Array.isArray(convsRes.value.data)) {
        for (const conv of convsRes.value.data) {
          const unread = Math.max(0, Number(conv.unread_count || 0));
          if (unread > 0) {
            const chatName =
              conv.type === 'group'
                ? conv.name || 'KSL Kutumba Samithi'
                : conv.other_display_name || 'Friend';
            newItems.push({
              type: 'chat',
              uniqueKey: `chat-${conv.id}`,
              priority: 3,
              title: `${unread} new message${unread === 1 ? '' : 's'} in ${chatName}`,
              chatId: conv.id,
              chatName,
              unreadCount: unread,
            });
          }
        }
      }

      // d) Open Saala requests
      if (saalaFeedRes.status === 'fulfilled' && Array.isArray(saalaFeedRes.value.data)) {
        for (const req of saalaFeedRes.value.data) {
          if (req.status === 'open' && !req.is_borrower) {
            newItems.push({
              type: 'saala_request',
              uniqueKey: `saala-req-${req.id}`,
              priority: 4,
              title: `${req.borrower_name || 'A friend'} requested ${formatPaise(req.amount_paise)} on Saala`,
              requestId: req.id,
              borrowerName: req.borrower_name,
            });
          }
        }
      }

      // Sort by priority (1 to 4)
      newItems.sort((a, b) => a.priority - b.priority);

      setItems(newItems);
      setCurrentIndex((prev) => (newItems.length > 0 ? Math.min(prev, newItems.length - 1) : 0));
    } catch {
      // Non-fatal background fetch
    } finally {
      setLoading(false);
    }
  }, [isMemberOrAdmin, user?.id]);

  useEffect(() => {
    fetchItems();

    const onSettle = () => fetchItems();
    const onSaala = () => fetchItems();
    const onOrganise = () => fetchItems();
    const onChat = () => fetchItems();
    const onVis = () => {
      isVisibleRef.current = document.visibilityState === 'visible';
      if (isVisibleRef.current) fetchItems();
    };

    window.addEventListener('ksl:settle-updated', onSettle);
    window.addEventListener('ksl:saala-updated', onSaala);
    window.addEventListener('ksl:organise-updated', onOrganise);
    window.addEventListener('ksl:chat-updated', onChat);
    window.addEventListener('ksl:refresh', fetchItems);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.removeEventListener('ksl:settle-updated', onSettle);
      window.removeEventListener('ksl:saala-updated', onSaala);
      window.removeEventListener('ksl:organise-updated', onOrganise);
      window.removeEventListener('ksl:chat-updated', onChat);
      window.removeEventListener('ksl:refresh', fetchItems);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [fetchItems]);

  // IntersectionObserver to pause when off-screen
  useEffect(() => {
    if (!containerRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        isIntersectingRef.current = entry.isIntersecting;
      },
      { threshold: 0.1 }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Timer loop for 5s auto-advance
  useEffect(() => {
    if (items.length <= 1) {
      setProgress(0);
      return undefined;
    }

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReducedMotion) {
      return undefined;
    }

    const intervalStepMs = 50;
    const totalDurationMs = 5000;
    let elapsedMs = 0;

    const interval = window.setInterval(() => {
      const hasOpenDialog = Boolean(document.querySelector('[role="dialog"]'));
      const isPaused =
        paused ||
        isHoveredRef.current ||
        isTouchedRef.current ||
        isFocusedRef.current ||
        hasOpenDialog ||
        !isVisibleRef.current ||
        !isIntersectingRef.current;

      if (isPaused) {
        return;
      }

      elapsedMs += intervalStepMs;
      setProgress(Math.min(100, (elapsedMs / totalDurationMs) * 100));

      if (elapsedMs >= totalDurationMs) {
        elapsedMs = 0;
        setProgress(0);
        setCurrentIndex((prev) => (prev + 1) % items.length);
      }
    }, intervalStepMs);

    return () => window.clearInterval(interval);
  }, [items.length, paused, currentIndex]);

  // Actions for payment confirmation
  const handleConfirm = async (item) => {
    if (!supabase || busyItemKey) return;
    setBusyItemKey(item.uniqueKey);

    try {
      if (item.type === 'settle_payment') {
        const isBatch = item.raw.kind === 'batch';
        const { error } = isBatch
          ? await supabase.rpc('confirm_batch', { p_batch_id: item.raw.batch_id })
          : await supabase.rpc('confirm_settlement', { p_settlement_id: item.raw.id });
        if (error) throw error;
        emitSettleUpdated();
      } else if (item.type === 'saala_payment') {
        const isRepay = item.raw.payment_kind === 'repayment';
        const { error } = isRepay
          ? await supabase.rpc('confirm_repayment', { p_repayment_id: item.raw.id })
          : await supabase.rpc('confirm_contribution', { p_contribution_id: item.raw.id });
        if (error) throw error;
        emitSaalaUpdated();
      }

      // Animate card removal
      setAnimatingOutKey(item.uniqueKey);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((i) => i.uniqueKey !== item.uniqueKey));
        setAnimatingOutKey(null);
        setBusyItemKey(null);
      }, 300);
    } catch {
      setBusyItemKey(null);
    }
  };

  const handleOpenDispute = (item) => {
    setDisputeState({ open: true, item });
  };

  const handleDisputeSaved = (handledItem) => {
    setDisputeState({ open: false, item: null });
    setItems((prev) => prev.filter((i) => i.uniqueKey !== handledItem.uniqueKey));
    emitSettleUpdated();
    emitSaalaUpdated();
  };

  // Touch Swipe handlers
  const handleTouchStart = (e) => {
    isTouchedRef.current = true;
    touchStartXRef.current = e.touches[0].clientX;
    touchCurrentXRef.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e) => {
    touchCurrentXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    isTouchedRef.current = false;
    const diff = touchStartXRef.current - touchCurrentXRef.current;
    if (Math.abs(diff) > 40 && items.length > 1) {
      setProgress(0);
      if (diff > 0) {
        // Swipe left -> next
        setCurrentIndex((prev) => (prev + 1) % items.length);
      } else {
        // Swipe right -> prev
        setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
      }
    }
  };

  if (!isMemberOrAdmin) return null;

  if (loading && items.length === 0) {
    return (
      <div className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto h-[112px] rounded-[20px] md:rounded-3xl bg-[var(--surface-2)] animate-pulse border border-[var(--border)]" />
    );
  }

  // Calm "You're all caught up" card
  if (items.length === 0) {
    return (
      <div
        ref={containerRef}
        className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto h-[112px] px-4 sm:px-5 rounded-[20px] md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm flex items-center justify-between gap-3 text-left overflow-hidden"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text)] truncate font-display">
              You're all caught up
            </h3>
            <p className="text-xs text-[var(--muted)] truncate">
              No pending confirmations, events, or unread messages.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeItem = items[currentIndex] || items[0];
  const isAnimatingOut = animatingOutKey === activeItem.uniqueKey;

  return (
    <>
      <div
        ref={containerRef}
        role="region"
        aria-label="Important updates"
        aria-live="off"
        onMouseEnter={() => {
          isHoveredRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
        }}
        onFocus={() => {
          isFocusedRef.current = true;
        }}
        onBlur={() => {
          isFocusedRef.current = false;
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto h-[112px] min-h-[112px] max-h-[112px] rounded-[20px] md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm flex flex-col justify-between overflow-hidden select-none"
      >
        {/* Slide Content Area */}
        <div
          className={`flex-1 px-4 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-3 transition-all duration-300 ${
            isAnimatingOut ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
          }`}
        >
          {/* Item 1: Payment waiting */}
          {(activeItem.type === 'settle_payment' || activeItem.type === 'saala_payment') && (
            <div className="flex items-center justify-between gap-3 w-full min-w-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Avatar
                  src={activeItem.avatarUrl}
                  name={activeItem.name}
                  sizeClass="w-10 h-10 text-xs shrink-0"
                  roundedClass="rounded-full"
                />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[var(--text)] line-clamp-1 break-words">
                    {activeItem.title}
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">Confirm receipt to settle</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(busyItemKey)}
                  onClick={() => handleConfirm(activeItem)}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  {busyItemKey === activeItem.uniqueKey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  )}
                  <span>Received</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyItemKey)}
                  onClick={() => handleOpenDispute(activeItem)}
                  className="min-h-[44px] px-2.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--accent-red)]/15 text-[var(--accent-red-text)] text-xs font-semibold flex items-center gap-1 border border-[var(--border)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  <span className="hidden min-[360px]:inline">Not received</span>
                </button>
              </div>
            </div>
          )}

          {/* Item 2: Nearest upcoming event */}
          {activeItem.type === 'event' && (
            <button
              type="button"
              onClick={() => navigate(`/organise/${activeItem.eventId}`, { state: { from: '/' } })}
              className="flex items-center justify-between gap-3 w-full text-left min-w-0 cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider font-bold text-[var(--muted)]">
                    Upcoming event
                  </p>
                  <p className="text-sm font-bold text-[var(--text)] truncate group-hover:text-[var(--link)] transition-colors">
                    {activeItem.title}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <EventCountdownText startsAt={activeItem.startsAt} />
              </div>
            </button>
          )}

          {/* Item 3: New messages */}
          {activeItem.type === 'chat' && (
            <button
              type="button"
              onClick={() => navigate(`/chat/${activeItem.chatId}`, { state: { from: '/' } })}
              className="flex items-center justify-between gap-3 w-full text-left min-w-0 cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider font-bold text-[var(--muted)]">
                    New message
                  </p>
                  <p className="text-sm font-bold text-[var(--text)] truncate group-hover:text-[var(--link)] transition-colors">
                    {activeItem.title}
                  </p>
                </div>
              </div>
            </button>
          )}

          {/* Item 4: Open Saala request */}
          {activeItem.type === 'saala_request' && (
            <button
              type="button"
              onClick={() => navigate(`/saala?request=${activeItem.requestId}`, { state: { from: '/' } })}
              className="flex items-center justify-between gap-3 w-full text-left min-w-0 cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
                  <HandCoins className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider font-bold text-[var(--muted)]">
                    Saala request
                  </p>
                  <p className="text-sm font-bold text-[var(--text)] truncate group-hover:text-[var(--link)] transition-colors">
                    {activeItem.title}
                  </p>
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Carousel controls footer */}
        <div className="px-4 pb-2.5 flex items-center justify-between gap-2 shrink-0">
          {/* Position Dots */}
          <div className="flex items-center gap-1.5 min-w-0">
            {items.length > 1 ? (
              items.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  onClick={() => {
                    setProgress(0);
                    setCurrentIndex(i);
                  }}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    currentIndex === i
                      ? 'w-5 bg-[var(--primary)]'
                      : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--muted)]'
                  }`}
                />
              ))
            ) : null}
          </div>

          {/* Pause / Play button */}
          {items.length > 1 ? (
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? 'Resume auto-advance' : 'Pause auto-advance'}
              className="min-h-[44px] min-w-[44px] -mr-2.5 -mb-1 flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          ) : null}
        </div>

        {/* Thin 2px progress bar indicating 5s interval */}
        {items.length > 1 && !paused ? (
          <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--border)] overflow-hidden">
            <div
              className="h-full bg-[var(--primary)] transition-all duration-75 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>
        ) : null}
      </div>

      {/* Reused DisputeSheet for "Not received" */}
      {disputeState.open && disputeState.item ? (
        <DisputeSheet
          open={disputeState.open}
          mode="reject"
          settlement={
            disputeState.item.type === 'settle_payment' && disputeState.item.raw.kind === 'single'
              ? disputeState.item.raw
              : null
          }
          batch={
            disputeState.item.type === 'settle_payment' && disputeState.item.raw.kind === 'batch'
              ? { id: disputeState.item.raw.batch_id, amount_paise: disputeState.item.raw.amount_paise }
              : null
          }
          saalaPayment={
            disputeState.item.type === 'saala_payment'
              ? {
                  kind: disputeState.item.raw.payment_kind,
                  id: disputeState.item.raw.id,
                  amount_paise: disputeState.item.raw.amount_paise,
                  counterparty_name: disputeState.item.raw.counterparty_name,
                }
              : null
          }
          onClose={() => setDisputeState({ open: false, item: null })}
          onSaved={() => handleDisputeSaved(disputeState.item)}
        />
      ) : null}
    </>
  );
}

