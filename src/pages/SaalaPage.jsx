import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  HandCoins,
  History,
  Info,
  Lock,
  Plus,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import DisputeSheet from '../components/DisputeSheet';
import SaalaAskSheet from '../components/SaalaAskSheet';
import {
  SaalaDueBadge,
  SaalaProgressBar,
  SaalaStatusBadge,
} from '../components/SaalaChatCard';
import SaalaDetailSheet from '../components/SaalaDetailSheet';
import SaalaLendModal from '../components/SaalaLendModal';
import SettleUpSheet from '../components/SettleUpSheet';
import {
  Badge,
  Card,
  CardListSkeleton,
  EmptyState,
  PageHeader,
  SubPageHeader,
  Tabs,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { emitChatUpdated } from '../hooks/useChatUnread';
import { emitSaalaUpdated } from '../hooks/useSaalaWaitingCount';
import { formatActivityTime, formatEventDate } from '../lib/eventHelpers';
import { formatPaise } from '../lib/money';
import { formatSaalaError } from '../lib/saalaHelpers';
import { supabase } from '../lib/supabase';

export default function SaalaPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [requests, setRequests] = useState([]);
  const [waitingList, setWaitingList] = useState([]);
  const [activeTab, setActiveTab] = useState('open');

  const [askOpen, setAskOpen] = useState(false);
  const [detailRequestId, setDetailRequestId] = useState(
    () => searchParams.get('request') || ''
  );

  const [lendModalReq, setLendModalReq] = useState(null);
  const [paySheetState, setPaySheetState] = useState({
    open: false,
    request: null,
    amountPaise: null,
  });

  const [waitingBusyId, setWaitingBusyId] = useState('');
  const [disputeState, setDisputeState] = useState({
    open: false,
    payment: null,
  });

  const loadSaala = useCallback(async ({ silent = false } = {}) => {
    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    if (!silent) {
      setLoading(true);
      setError(null);
    }
    setActionError(null);

    try {
      const [feedRes, waitingRes] = await Promise.all([
        supabase.rpc('get_saala_feed'),
        supabase.rpc('get_my_saala_waiting'),
      ]);

      const firstErr = feedRes.error || waitingRes.error;
      if (firstErr) {
        if (!silent) {
          setError(formatSaalaError(firstErr, 'Could not load Saala requests.'));
        }
        return;
      }

      setRequests(Array.isArray(feedRes.data) ? feedRes.data : []);
      setWaitingList(Array.isArray(waitingRes.data) ? waitingRes.data : []);
    } catch (err) {
      if (!silent) {
        setError(
          formatSaalaError(err, 'Could not load Saala. Check your internet connection.')
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSaala();
  }, [loadSaala]);

  // Sync deep link ?request=<id> cleanly
  useEffect(() => {
    const reqParam = searchParams.get('request') || '';
    if (reqParam && reqParam !== detailRequestId) {
      setDetailRequestId(reqParam);
    }
  }, [searchParams, detailRequestId]);

  // Live updates via Realtime & custom events
  useEffect(() => {
    if (!supabase || !user?.id) return undefined;

    let channel = null;
    try {
      channel = supabase
        .channel(`ksl-saala-page-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'saala_requests' },
          () => loadSaala({ silent: true })
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'saala_contributions' },
          () => loadSaala({ silent: true })
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'saala_repayments' },
          () => loadSaala({ silent: true })
        )
        .subscribe();
    } catch {
      // Non-fatal
    }

    const onUpdated = () => loadSaala({ silent: true });
    window.addEventListener('ksl:saala-updated', onUpdated);

    return () => {
      window.removeEventListener('ksl:saala-updated', onUpdated);
      if (channel) supabase.removeChannel(channel).catch(() => {});
    };
  }, [user?.id, loadSaala]);

  const openRequests = useMemo(
    () => requests.filter((r) => r.status === 'open'),
    [requests]
  );

  const iAskedRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.borrower_id === user?.id &&
          r.status !== 'closed' &&
          r.status !== 'cancelled'
      ),
    [requests, user?.id]
  );

  const iLentRequests = useMemo(
    () =>
      requests.filter((r) => {
        const myConfirmed = BigInt(r.my_confirmed_lent_paise || 0);
        const myPending = BigInt(r.my_pending_lent_paise || 0);
        return (
          r.borrower_id !== user?.id &&
          (myConfirmed > 0n || myPending > 0n) &&
          r.status !== 'closed' &&
          r.status !== 'cancelled'
        );
      }),
    [requests, user?.id]
  );

  const historyRequests = useMemo(
    () =>
      requests.filter(
        (r) => r.status === 'closed' || r.status === 'cancelled'
      ),
    [requests]
  );

  const tabItems = useMemo(
    () => [
      { id: 'open', label: 'Open requests', count: openRequests.length },
      { id: 'asked', label: 'I asked', count: iAskedRequests.length },
      { id: 'lent', label: 'I lent', count: iLentRequests.length },
      { id: 'history', label: 'History', count: historyRequests.length },
    ],
    [openRequests.length, iAskedRequests.length, iLentRequests.length, historyRequests.length]
  );

  const visibleList = useMemo(() => {
    switch (activeTab) {
      case 'asked':
        return iAskedRequests;
      case 'lent':
        return iLentRequests;
      case 'history':
        return historyRequests;
      case 'open':
      default:
        return openRequests;
    }
  }, [activeTab, openRequests, iAskedRequests, iLentRequests, historyRequests]);

  function openDetail(reqId) {
    setDetailRequestId(reqId);
  }

  function closeDetail() {
    setDetailRequestId('');
    if (searchParams.has('request')) {
      const next = new URLSearchParams(searchParams);
      next.delete('request');
      setSearchParams(next, { replace: true });
    }
  }

  async function handleConfirmWaiting(item) {
    if (!supabase || !item) return;
    setActionError(null);
    setWaitingBusyId(item.id);
    try {
      const { error: rpcErr } =
        item.payment_kind === 'repayment'
          ? await supabase.rpc('confirm_repayment', { p_repayment_id: item.id })
          : await supabase.rpc('confirm_contribution', {
              p_contribution_id: item.id,
            });

      if (rpcErr) {
        setActionError(formatSaalaError(rpcErr, 'Could not confirm receipt.'));
        return;
      }

      emitSaalaUpdated();
      emitChatUpdated();
      await loadSaala({ silent: true });
    } catch (err) {
      setActionError(formatSaalaError(err, 'Could not confirm receipt.'));
    } finally {
      setWaitingBusyId('');
    }
  }

  return (
    <div className="ksl-stagger space-y-6 pb-8 min-w-0">
      <SubPageHeader
        title="Saala"
        fallbackPath="/"
        rightSlot={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadSaala()}
              disabled={loading}
              aria-label="Refresh Saala"
              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setAskOpen(true)}
              className={getButtonClasses({ variant: 'primary', size: 'sm' })}
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ask for Saala</span>
            </button>
          </div>
        }
      />

      <PageHeader
        kicker="Peer loans"
        kickerIcon={HandCoins}
        title="Saala"
        subtitle="Friendly, interest-free loans between friends — kept separate from Expenses and Settle up."
      />

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 flex items-start justify-between gap-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-bold break-words">{error.message}</p>
              {error.code ? (
                <p className="text-[11px] opacity-80">Code: {error.code}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadSaala()}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Retry
          </button>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-semibold break-words">{actionError.message}</p>
        </div>
      ) : null}

      {/* Waiting for you (Pending confirmations for caller as borrower OR lender) */}
      {!loading && waitingList.length > 0 ? (
        <section aria-labelledby="saala-waiting-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h2
                id="saala-waiting-heading"
                className="text-lg font-semibold text-[var(--ksl-text-primary)] flex items-center gap-2"
              >
                <Clock className="w-5 h-5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
                <span>Waiting for you</span>
                <Badge variant="saffron">{waitingList.length}</Badge>
              </h2>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Confirm only after money actually arrives in your bank/UPI or cash
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {waitingList.map((item) => {
              const busy = waitingBusyId === item.id;
              const ts = formatActivityTime(item.created_at);
              const isRepay = item.payment_kind === 'repayment';

              return (
                <Card
                  key={`${item.payment_kind}-${item.id}`}
                  variant="elevated"
                  padding="p-4 sm:p-5"
                  className="space-y-3 border-[var(--ksl-accent)]/35"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={item.counterparty_avatar_url}
                        name={item.counterparty_name}
                        sizeClass="w-10 h-10 text-xs"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--ksl-text-primary)] truncate">
                          {isRepay
                            ? `${item.counterparty_name} repaid you`
                            : `${item.counterparty_name} wants to lend`}
                        </p>
                        <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
                          {item.request_reason}
                        </p>
                      </div>
                    </div>

                    <p className="text-lg font-semibold text-[var(--ksl-accent-text)] ksl-num shrink-0">
                      {formatPaise(item.amount_paise)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ksl-text-secondary)]">
                    <Badge variant="neutral">
                      {String(item.method || 'upi').toUpperCase()}
                    </Badge>
                    {item.reference ? (
                      <span className="font-semibold break-all">
                        Ref: {item.reference}
                      </span>
                    ) : null}
                    {ts.relative ? (
                      <span className="ml-auto ksl-num" title={ts.absolute}>
                        {ts.relative}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleConfirmWaiting(item)}
                      className={getButtonClasses({
                        variant: 'teal',
                        size: 'sm',
                        className: 'flex-1',
                      })}
                    >
                      <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{busy ? 'Confirming...' : 'Received'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setDisputeState({
                          open: true,
                          payment: {
                            kind: item.payment_kind,
                            id: item.id,
                            amount_paise: item.amount_paise,
                            counterparty_name: item.counterparty_name,
                          },
                        })
                      }
                      className={getButtonClasses({
                        variant: 'dangerSoft',
                        size: 'sm',
                        className: 'flex-1',
                      })}
                    >
                      <X className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Not received</span>
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Tabs: Open requests | I asked | I lent | History */}
      <Tabs
        items={tabItems}
        activeId={activeTab}
        onChange={setActiveTab}
        ariaLabel="Saala loan sections"
      />

      {/* List Content */}
      {loading ? (
        <CardListSkeleton count={3} />
      ) : visibleList.length === 0 ? (
        <EmptyState
          illustration="saala"
          title={
            activeTab === 'open'
              ? 'No open Saala requests right now'
              : activeTab === 'asked'
                ? 'You have no active requests'
                : activeTab === 'lent'
                  ? 'You have no active loans lent'
                  : 'No completed Saala history yet'
          }
          description={
            activeTab === 'open'
              ? 'Need a short hand until payday? Tap "Ask for Saala" to post a private card in the group chat.'
              : activeTab === 'asked'
                ? 'Requests you create stay here until every lender is repaid or you cancel.'
                : activeTab === 'lent'
                  ? 'When you lend to a friend from chat or Open requests, your outstanding balance shows here.'
                  : 'Closed and cancelled Saala requests are listed here for reference.'
          }
          action={
            activeTab === 'open' || activeTab === 'asked' ? (
              <button
                type="button"
                onClick={() => setAskOpen(true)}
                className={getButtonClasses({ variant: 'primary' })}
              >
                <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Ask for Saala</span>
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleList.map((req) => {
            const isBorrower = req.borrower_id === user?.id;
            const asked = BigInt(req.amount_paise || 0);
            const confirmed = BigInt(req.confirmed_paise || 0);
            const remaining = asked > confirmed ? asked - confirmed : 0n;
            const canLend =
              !isBorrower && req.status === 'open' && remaining > 0n;

            const myConfirmedLent = BigInt(req.my_confirmed_lent_paise || 0);
            const myPendingLent = BigInt(req.my_pending_lent_paise || 0);
            const myConfirmedRepaid = BigInt(req.my_confirmed_repaid_paise || 0);
            const myOutstanding =
              myConfirmedLent > myConfirmedRepaid
                ? myConfirmedLent - myConfirmedRepaid
                : 0n;

            const waitingCount = Number(req.my_waiting_confirm_count || 0);
            const createdRel = formatActivityTime(req.created_at).relative;

            return (
              <Card
                key={req.id}
                padding="p-4 sm:p-5"
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-3 min-w-0 flex-1 basis-[150px]">
                      <Avatar
                        src={req.borrower_avatar_url}
                        name={req.borrower_name}
                        sizeClass="w-10 h-10 text-xs shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--ksl-text-primary)] truncate">
                          {req.borrower_name}
                          {isBorrower ? ' (You)' : ''}
                        </p>
                        {createdRel ? (
                          <p className="text-[11px] text-[var(--ksl-text-muted)] ksl-num">
                            {createdRel}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 max-w-full">
                      <SaalaStatusBadge status={req.status} />
                      <SaalaDueBadge dueDate={req.due_date} status={req.status} />
                    </div>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <p className="text-xl font-semibold text-[var(--ksl-text-primary)] ksl-num">
                      {formatPaise(asked)}
                    </p>
                    <p className="text-sm text-[var(--ksl-text-primary)] leading-snug [overflow-wrap:anywhere]">
                      {req.reason}
                    </p>
                  </div>

                  <SaalaProgressBar
                    askedPaise={req.amount_paise}
                    confirmedPaise={req.confirmed_paise}
                  />

                  {/* Repayment progress summary if funded / repaying / closed */}
                  {confirmed > 0n &&
                  (req.status === 'funded' ||
                    req.status === 'repaying' ||
                    req.status === 'closed') ? (
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <span className="text-[var(--ksl-text-secondary)] font-medium">
                        Repaid overall
                      </span>
                      <span className="font-semibold text-[var(--ksl-accent-text)] ksl-num">
                        {formatPaise(req.repaid_paise)} / {formatPaise(confirmed)}
                      </span>
                    </div>
                  ) : null}

                  {/* Personal lender summary (only caller's own figures; never others') */}
                  {(myConfirmedLent > 0n || myPendingLent > 0n) ? (
                    <div className="rounded-xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ksl-text-primary)] ksl-num">
                        You lent {formatPaise(myConfirmedLent)}
                        {myPendingLent > 0n
                          ? ` (+${formatPaise(myPendingLent)} pending)`
                          : ''}
                      </span>
                      {myConfirmedLent > 0n ? (
                        <span
                          className={`font-semibold ksl-num ${
                            myOutstanding > 0n
                              ? 'text-[var(--ksl-accent-text)]'
                              : 'text-[var(--ksl-accent-text)]'
                          }`}
                        >
                          {myOutstanding > 0n
                            ? `Outstanding ${formatPaise(myOutstanding)}`
                            : 'Repaid in full'}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {req.due_date ? (
                      <Badge variant="neutral" icon={Calendar}>
                        Due {formatEventDate(req.due_date)}
                      </Badge>
                    ) : null}
                    {req.visibility === 'specific' ? (
                      <Badge variant="neutral" icon={Lock}>
                        Selected friends
                      </Badge>
                    ) : null}
                    {waitingCount > 0 ? (
                      <Badge variant="warn" icon={Clock}>
                        {waitingCount} awaiting confirmation
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--ksl-border)]">
                  {canLend ? (
                    <button
                      type="button"
                      onClick={() => setLendModalReq(req)}
                      className={getButtonClasses({
                        variant: 'primary',
                        size: 'sm',
                        className: 'flex-1 min-w-[7rem]',
                      })}
                    >
                      <HandCoins className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Lend</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => openDetail(req.id)}
                    className={getButtonClasses({
                      variant: canLend ? 'secondary' : 'subtle',
                      size: 'sm',
                      className: canLend ? 'shrink-0' : 'flex-1 justify-between',
                    })}
                  >
                    <span>
                      {isBorrower &&
                      (req.status === 'funded' || req.status === 'repaying')
                        ? 'Repay lenders & details'
                        : 'Details & activity'}
                    </span>
                    <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Privacy & separation footer note */}
      <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 flex items-start gap-3 text-xs text-[var(--ksl-text-secondary)]">
        <Info className="w-5 h-5 shrink-0 mt-0.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
        <p>
          Saala balances stay completely separate from Expenses and Settle up. Lender names and individual amounts are visible only to the borrower and each lender.
        </p>
      </div>

      {/* Ask for Saala Sheet */}
      <SaalaAskSheet
        open={askOpen}
        currentUserId={user?.id}
        onClose={() => setAskOpen(false)}
        onCreated={(reqId) => {
          setAskOpen(false);
          setActiveTab('open');
          loadSaala({ silent: true });
          if (reqId) {
            setDetailRequestId(reqId);
          }
        }}
      />

      {/* Detail + Lender Breakdown + Repay Sheet */}
      <SaalaDetailSheet
        open={Boolean(detailRequestId)}
        requestId={detailRequestId}
        currentUserId={user?.id}
        onClose={closeDetail}
        onChanged={() => loadSaala({ silent: true })}
      />

      {/* Lend Amount Step 1 */}
      <SaalaLendModal
        open={Boolean(lendModalReq)}
        request={lendModalReq}
        onClose={() => setLendModalReq(null)}
        onContinue={(req, amountPaise) => {
          setLendModalReq(null);
          setPaySheetState({
            open: true,
            request: req,
            amountPaise,
          });
        }}
      />

      {/* Existing Pay Screen Reused for Lending */}
      <SettleUpSheet
        open={paySheetState.open}
        currentUserId={user?.id}
        participants={
          paySheetState.request
            ? [
                {
                  user_id: paySheetState.request.borrower_id,
                  display_name: paySheetState.request.borrower_name || 'KSL Friend',
                },
              ]
            : []
        }
        initialAmountPaise={paySheetState.amountPaise}
        saalaConfig={
          paySheetState.request
            ? {
                kind: 'contribution',
                requestId: paySheetState.request.id,
                targetUserId: paySheetState.request.borrower_id,
                targetName: paySheetState.request.borrower_name || 'KSL Friend',
                reason: paySheetState.request.reason || '',
                amountEditable: false,
                subtitle: `Saala contribution · ${paySheetState.request.reason || ''}`,
              }
            : null
        }
        onClose={() =>
          setPaySheetState({ open: false, request: null, amountPaise: null })
        }
        onSaved={() => {
          setPaySheetState({ open: false, request: null, amountPaise: null });
          loadSaala({ silent: true });
        }}
      />

      {/* Existing Dispute Sheet Reused for "Not received" */}
      <DisputeSheet
        open={disputeState.open}
        mode="reject"
        saalaPayment={disputeState.payment}
        onClose={() => setDisputeState({ open: false, payment: null })}
        onSaved={() => {
          setDisputeState({ open: false, payment: null });
          loadSaala({ silent: true });
        }}
      />
    </div>
  );
}

