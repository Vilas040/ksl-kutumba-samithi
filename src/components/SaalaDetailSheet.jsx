import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  HandCoins,
  History,
  Loader2,
  Lock,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import Avatar from './Avatar';
import ConfirmDialog from './ConfirmDialog';
import DisputeSheet from './DisputeSheet';
import SaalaLendModal from './SaalaLendModal';
import SettleUpSheet from './SettleUpSheet';
import { SaalaDueBadge, SaalaProgressBar, SaalaStatusBadge } from './SaalaChatCard';
import { Badge, SheetModal, getButtonClasses } from './ui';
import { emitChatUpdated } from '../hooks/useChatUnread';
import { emitSaalaUpdated } from '../hooks/useSaalaWaitingCount';
import { formatActivityTime, formatEventDate } from '../lib/eventHelpers';
import { formatPaise } from '../lib/money';
import { computeLenderBreakdown, formatSaalaError } from '../lib/saalaHelpers';
import { supabase } from '../lib/supabase';

function paymentStatusBadge(status) {
  switch (status) {
    case 'confirmed':
      return <Badge variant="teal">Confirmed</Badge>;
    case 'rejected':
      return <Badge variant="danger">Not received</Badge>;
    case 'cancelled':
      return <Badge variant="neutral">Cancelled</Badge>;
    default:
      return <Badge variant="warn">Pending</Badge>;
  }
}

export default function SaalaDetailSheet({
  open,
  requestId,
  currentUserId,
  onClose,
  onChanged,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [detail, setDetail] = useState(null);

  const [busyKey, setBusyKey] = useState('');
  const [confirmMode, setConfirmMode] = useState(null); // 'close' | 'cancel' | { cancelContrib: id } | { cancelRepay: id }
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [lendModalOpen, setLendModalOpen] = useState(false);
  const [paySheetState, setPaySheetState] = useState({
    open: false,
    kind: 'contribution', // 'contribution' | 'repayment'
    targetUserId: '',
    targetName: '',
    initialAmountPaise: null,
    maxAmountPaise: null,
  });

  const [disputeState, setDisputeState] = useState({
    open: false,
    payment: null,
  });

  const loadDetail = useCallback(
    async ({ silent = false } = {}) => {
      if (!supabase || !requestId) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const { data, error: rpcErr } = await supabase.rpc(
          'get_saala_request_detail',
          { p_request_id: requestId }
        );
        if (rpcErr) {
          setError(formatSaalaError(rpcErr, 'Could not load Saala request details.'));
          return;
        }
        setDetail(data || null);
      } catch (err) {
        setError(formatSaalaError(err, 'Could not load Saala request details.'));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [requestId]
  );

  useEffect(() => {
    if (!open || !requestId) return;
    setActionError(null);
    setConfirmMode(null);
    loadDetail();
  }, [open, requestId, loadDetail]);

  useEffect(() => {
    if (!open || !requestId) return undefined;
    const onUpdated = () => {
      loadDetail({ silent: true });
    };
    window.addEventListener('ksl:saala-updated', onUpdated);
    return () => window.removeEventListener('ksl:saala-updated', onUpdated);
  }, [open, requestId, loadDetail]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (
        e.key === 'Escape' &&
        !confirmBusy &&
        !lendModalOpen &&
        !paySheetState.open &&
        !disputeState.open
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmBusy, lendModalOpen, paySheetState.open, disputeState.open, onClose]);

  const req = detail?.request || null;
  const contributions = useMemo(
    () => (Array.isArray(detail?.contributions) ? detail.contributions : []),
    [detail]
  );
  const repayments = useMemo(
    () => (Array.isArray(detail?.repayments) ? detail.repayments : []),
    [detail]
  );
  const recipients = useMemo(
    () => (Array.isArray(detail?.recipients) ? detail.recipients : []),
    [detail]
  );

  const isBorrower = Boolean(req && req.borrower_id === currentUserId);

  const lenderBreakdown = useMemo(
    () => computeLenderBreakdown(contributions, repayments),
    [contributions, repayments]
  );

  const remainingToRaise = useMemo(() => {
    if (!req) return 0n;
    try {
      const asked = BigInt(req.amount_paise || 0);
      const conf = BigInt(req.confirmed_paise || 0);
      return asked > conf ? asked - conf : 0n;
    } catch {
      return 0n;
    }
  }, [req]);

  const activityItems = useMemo(() => {
    if (!req) return [];
    const items = [];

    items.push({
      key: `req-created-${req.id}`,
      at: req.created_at,
      text: `${req.borrower_name} requested ${formatPaise(req.amount_paise)}`,
    });

    for (const c of contributions) {
      items.push({
        key: `contrib-created-${c.id}`,
        at: c.created_at,
        text: `${c.lender_name} recorded a loan of ${formatPaise(c.amount_paise)} (${String(c.method || 'upi').toUpperCase()})`,
      });
      if (c.resolved_at && c.status !== 'pending') {
        items.push({
          key: `contrib-res-${c.id}`,
          at: c.resolved_at,
          text:
            c.status === 'confirmed'
              ? `${req.borrower_name} confirmed ${formatPaise(c.amount_paise)} from ${c.lender_name}`
              : c.status === 'rejected'
                ? `${req.borrower_name} marked ${formatPaise(c.amount_paise)} from ${c.lender_name} not received${c.rejection_reason ? ` ("${c.rejection_reason}")` : ''}`
                : `${formatPaise(c.amount_paise)} contribution from ${c.lender_name} was cancelled`,
        });
      }
    }

    if (req.funded_at) {
      items.push({
        key: `req-funded-${req.id}`,
        at: req.funded_at,
        text: `Fully funded (${formatPaise(req.confirmed_paise)} confirmed)`,
      });
    }

    for (const r of repayments) {
      items.push({
        key: `repay-created-${r.id}`,
        at: r.created_at,
        text: `${req.borrower_name} recorded repayment of ${formatPaise(r.amount_paise)} to ${r.lender_name}`,
      });
      if (r.resolved_at && r.status !== 'pending') {
        items.push({
          key: `repay-res-${r.id}`,
          at: r.resolved_at,
          text:
            r.status === 'confirmed'
              ? `${r.lender_name} confirmed ${formatPaise(r.amount_paise)} repayment`
              : r.status === 'rejected'
                ? `${r.lender_name} marked ${formatPaise(r.amount_paise)} repayment not received${r.rejection_reason ? ` ("${r.rejection_reason}")` : ''}`
                : `${formatPaise(r.amount_paise)} repayment to ${r.lender_name} was cancelled`,
        });
      }
    }

    if (req.closed_at) {
      items.push({
        key: `req-closed-${req.id}`,
        at: req.closed_at,
        text:
          BigInt(req.confirmed_paise || 0) === 0n
            ? 'Request closed with ₹0 raised'
            : 'All lenders repaid — Saala closed',
      });
    }

    if (req.cancelled_at) {
      items.push({
        key: `req-cancelled-${req.id}`,
        at: req.cancelled_at,
        text: 'Saala request cancelled by borrower',
      });
    }

    return items.sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
    );
  }, [req, contributions, repayments]);

  if (!open) return null;

  async function runRpcAndRefresh(key, fn) {
    if (!supabase) return;
    setActionError(null);
    setBusyKey(key);
    try {
      const { error: rpcErr } = await fn();
      if (rpcErr) {
        setActionError(formatSaalaError(rpcErr, 'Could not complete that action.'));
        return;
      }
      emitSaalaUpdated();
      emitChatUpdated();
      await loadDetail({ silent: true });
      onChanged?.();
    } catch (err) {
      setActionError(formatSaalaError(err, 'Could not complete that action.'));
    } finally {
      setBusyKey('');
    }
  }

  async function handleConfirmDialogAction() {
    if (!supabase || !confirmMode || !req) return;
    setActionError(null);
    setConfirmBusy(true);
    try {
      let res;
      if (confirmMode === 'close') {
        res = await supabase.rpc('close_request', { p_request_id: req.id });
      } else if (confirmMode === 'cancel') {
        res = await supabase.rpc('cancel_request', { p_request_id: req.id });
      } else if (confirmMode.cancelContrib) {
        res = await supabase.rpc('cancel_contribution', {
          p_contribution_id: confirmMode.cancelContrib,
        });
      } else if (confirmMode.cancelRepay) {
        res = await supabase.rpc('cancel_repayment', {
          p_repayment_id: confirmMode.cancelRepay,
        });
      }

      if (res?.error) {
        setActionError(formatSaalaError(res.error, 'Could not update Saala request.'));
        return;
      }

      setConfirmMode(null);
      emitSaalaUpdated();
      emitChatUpdated();
      await loadDetail({ silent: true });
      onChanged?.();
    } catch (err) {
      setActionError(formatSaalaError(err, 'Could not update Saala request.'));
    } finally {
      setConfirmBusy(false);
    }
  }

  const canCancelRequest =
    isBorrower &&
    req?.status === 'open' &&
    BigInt(req?.confirmed_paise ?? 0) === 0n;
  const canCloseEarly = isBorrower && req?.status === 'open';
  const canLend = !isBorrower && req?.status === 'open' && remainingToRaise > 0n;

  return (
    <>
      <SheetModal
        open={open}
        maxWidthClass="sm:max-w-2xl"
        titleId="saala-detail-title"
        title={req ? `${req.borrower_name}'s Saala` : 'Saala details'}
        subtitle={req ? formatPaise(req.amount_paise) : 'Loading request...'}
        onClose={onClose}
        closeLabel="Close Saala details"
      >
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-3 text-sm text-[var(--ksl-text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
            <span>Loading Saala details...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-2">
              <p className="font-semibold break-words">{error.message}</p>
              <button
                type="button"
                onClick={() => loadDetail()}
                className={getButtonClasses({ variant: 'danger', size: 'sm' })}
              >
                Try again
              </button>
            </div>
          </div>
        ) : req ? (
          <div className="space-y-5 min-w-0">
            {actionError ? (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-semibold break-words">{actionError.message}</p>
              </div>
            ) : null}

            {/* Summary Card */}
            <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={req.borrower_avatar_url}
                    name={req.borrower_name}
                    sizeClass="w-11 h-11 text-sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--ksl-text-primary)] truncate">
                      {req.borrower_name}
                      {isBorrower ? ' (You)' : ''}
                    </p>
                    <p className="text-xl font-semibold text-[var(--ksl-text-primary)] ksl-num">
                      {formatPaise(req.amount_paise)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <SaalaStatusBadge status={req.status} />
                  <SaalaDueBadge dueDate={req.due_date} status={req.status} />
                </div>
              </div>

              <p className="text-sm text-[var(--ksl-text-primary)] [overflow-wrap:anywhere]">
                {req.reason}
              </p>

              <SaalaProgressBar
                askedPaise={req.amount_paise}
                confirmedPaise={req.confirmed_paise}
              />

              {BigInt(req.confirmed_paise || 0) > 0n &&
              (req.status === 'funded' ||
                req.status === 'repaying' ||
                req.status === 'closed') ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--ksl-border)] text-xs">
                  <span className="font-semibold text-[var(--ksl-text-secondary)]">
                    Repayment progress
                  </span>
                  <span className="font-semibold text-[var(--ksl-accent-text)] ksl-num">
                    {formatPaise(req.repaid_paise)} repaid of{' '}
                    {formatPaise(req.confirmed_paise)}
                  </span>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {req.due_date ? (
                  <Badge variant="neutral" icon={Calendar}>
                    Due {formatEventDate(req.due_date)}
                  </Badge>
                ) : null}
                {req.visibility === 'specific' ? (
                  <Badge variant="neutral" icon={Lock}>
                    {isBorrower && recipients.length > 0
                      ? `Private 1:1: ${recipients.map((r) => r.display_name).join(', ')}`
                      : 'Private 1:1 with you only'}
                  </Badge>
                ) : null}
              </div>

              {(canLend || canCloseEarly || canCancelRequest) ? (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--ksl-border)]">
                  {canLend ? (
                    <button
                      type="button"
                      onClick={() => setLendModalOpen(true)}
                      className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                    >
                      <HandCoins className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Lend</span>
                    </button>
                  ) : null}

                  {canCloseEarly ? (
                    <button
                      type="button"
                      onClick={() => setConfirmMode('close')}
                      className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                    >
                      <span>
                        {BigInt(req.confirmed_paise || 0) > 0n
                          ? 'Close request & keep raised'
                          : 'Close request'}
                      </span>
                    </button>
                  ) : null}

                  {canCancelRequest ? (
                    <button
                      type="button"
                      onClick={() => setConfirmMode('cancel')}
                      className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
                    >
                      <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Cancel request</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Privacy-Scoped Contributions & Repayments */}
            <div className="space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)] flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
                  <span>
                    {isBorrower
                      ? 'Lenders & repayments'
                      : lenderBreakdown.lenders.length > 0
                        ? 'Your contribution & repayments'
                        : 'Privacy protection'}
                  </span>
                </h3>
              </div>

              {!isBorrower && lenderBreakdown.lenders.length === 0 ? (
                <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 flex items-start gap-3 text-xs text-[var(--ksl-text-secondary)]">
                  <Lock className="w-5 h-5 shrink-0 mt-0.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                  <p>
                    Individual lender names and amounts are private to {req.borrower_name} and each lender. Only the total confirmed amount raised is shown here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Per-Lender Outstanding Cards */}
                  {lenderBreakdown.lenders.map((lender) => {
                    const canRepayThisLender =
                      isBorrower &&
                      (req.status === 'funded' || req.status === 'repaying') &&
                      lender.availableToRepayPaise > 0n;

                    const pendingRepayForLender = repayments.find(
                      (rp) => rp.lender_id === lender.lenderId && rp.status === 'pending'
                    );

                    return (
                      <div
                        key={lender.lenderId}
                        className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={lender.lenderAvatarUrl}
                              name={lender.lenderName}
                              sizeClass="w-9 h-9 text-xs"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--ksl-text-primary)] truncate">
                                {lender.lenderId === currentUserId
                                  ? 'You'
                                  : lender.lenderName}
                              </p>
                              <p className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
                                Lent {formatPaise(lender.confirmedContributedPaise)} &bull; Repaid{' '}
                                {formatPaise(lender.confirmedRepaidPaise)}
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]">
                              Outstanding
                            </p>
                            <p
                              className={`text-sm font-semibold ksl-num ${
                                lender.outstandingPaise > 0n
                                  ? 'text-[var(--ksl-accent-text)]'
                                  : 'text-[var(--ksl-accent-text)]'
                              }`}
                            >
                              {formatPaise(lender.outstandingPaise)}
                            </p>
                          </div>
                        </div>

                        {lender.pendingRepaidPaise > 0n ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--ksl-border)] text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ksl-warn-text)] ksl-num">
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {formatPaise(lender.pendingRepaidPaise)} repayment waiting confirmation
                            </span>
                            {isBorrower && pendingRepayForLender ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmMode({ cancelRepay: pendingRepayForLender.id })
                                }
                                className={getButtonClasses({
                                  variant: 'secondary',
                                  size: 'sm',
                                })}
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
                        ) : null}

                        {canRepayThisLender ? (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPaySheetState({
                                  open: true,
                                  kind: 'repayment',
                                  targetUserId: lender.lenderId,
                                  targetName: lender.lenderName,
                                  initialAmountPaise: lender.availableToRepayPaise,
                                  maxAmountPaise: lender.availableToRepayPaise,
                                })
                              }
                              className={getButtonClasses({
                                variant: 'teal',
                                size: 'sm',
                                fullWidth: true,
                              })}
                            >
                              <Wallet className="w-5 h-5 shrink-0" aria-hidden="true" />
                              <span className="ksl-num">
                                Repay {formatPaise(lender.availableToRepayPaise)} to {lender.lenderName}
                              </span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}

                  {/* Individual Pending / Rejected Contributions & Repayments Actions */}
                  {contributions
                    .filter((c) => c.status === 'pending')
                    .map((c) => {
                      const isMyLend = c.lender_id === currentUserId;
                      return (
                        <div
                          key={`pending-c-${c.id}`}
                          className="rounded-2xl bg-[var(--ksl-warn-soft)]/50 border border-[var(--ksl-border)] p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--ksl-text-primary)] ksl-num">
                                {isMyLend
                                  ? `You marked ${formatPaise(c.amount_paise)} paid`
                                  : `${c.lender_name} lent ${formatPaise(c.amount_paise)}`}
                              </p>
                              <p className="text-xs text-[var(--ksl-text-secondary)]">
                                {String(c.method || 'upi').toUpperCase()}
                                {c.reference ? ` • Ref: ${c.reference}` : ''}
                              </p>
                            </div>
                            {paymentStatusBadge(c.status)}
                          </div>

                          {isBorrower && req.status === 'open' ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busyKey === `confirm-c-${c.id}`}
                                onClick={() =>
                                  runRpcAndRefresh(`confirm-c-${c.id}`, () =>
                                    supabase.rpc('confirm_contribution', {
                                      p_contribution_id: c.id,
                                    })
                                  )
                                }
                                className={getButtonClasses({
                                  variant: 'teal',
                                  size: 'sm',
                                  className: 'flex-1',
                                })}
                              >
                                <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                                <span>
                                  {busyKey === `confirm-c-${c.id}`
                                    ? 'Confirming...'
                                    : 'Received'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `confirm-c-${c.id}`}
                                onClick={() =>
                                  setDisputeState({
                                    open: true,
                                    payment: {
                                      kind: 'contribution',
                                      id: c.id,
                                      amount_paise: c.amount_paise,
                                      counterparty_name: c.lender_name,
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
                          ) : isMyLend && req.status === 'open' ? (
                            <button
                              type="button"
                              onClick={() => setConfirmMode({ cancelContrib: c.id })}
                              className={getButtonClasses({
                                variant: 'secondary',
                                size: 'sm',
                              })}
                            >
                              Cancel pending payment
                            </button>
                          ) : null}
                        </div>
                      );
                    })}

                  {repayments
                    .filter((r) => r.status === 'pending' && r.lender_id === currentUserId)
                    .map((r) => (
                      <div
                        key={`pending-r-${r.id}`}
                        className="rounded-2xl bg-[var(--ksl-accent-soft)]/50 border border-[var(--ksl-accent)]/30 p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--ksl-text-primary)] ksl-num">
                              {req.borrower_name} repaid you {formatPaise(r.amount_paise)}
                            </p>
                            <p className="text-xs text-[var(--ksl-text-secondary)]">
                              {String(r.method || 'upi').toUpperCase()}
                              {r.reference ? ` • Ref: ${r.reference}` : ''}
                            </p>
                          </div>
                          {paymentStatusBadge(r.status)}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `confirm-r-${r.id}`}
                            onClick={() =>
                              runRpcAndRefresh(`confirm-r-${r.id}`, () =>
                                supabase.rpc('confirm_repayment', {
                                  p_repayment_id: r.id,
                                })
                              )
                            }
                            className={getButtonClasses({
                              variant: 'teal',
                              size: 'sm',
                              className: 'flex-1',
                            })}
                          >
                            <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
                            <span>
                              {busyKey === `confirm-r-${r.id}`
                                ? 'Confirming...'
                                : 'Received'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `confirm-r-${r.id}`}
                            onClick={() =>
                              setDisputeState({
                                open: true,
                                payment: {
                                  kind: 'repayment',
                                  id: r.id,
                                  amount_paise: r.amount_paise,
                                  counterparty_name: req.borrower_name,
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
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Privacy-Scoped Activity Log */}
            {activityItems.length > 0 ? (
              <div className="space-y-3 pt-2 border-t border-[var(--ksl-border)]">
                <h3 className="text-sm font-semibold text-[var(--ksl-text-primary)] flex items-center gap-2">
                  <History className="w-5 h-5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                  <span>Loan activity</span>
                </h3>
                <ul className="space-y-2">
                  {activityItems.map((item) => {
                    const ts = formatActivityTime(item.at);
                    return (
                      <li
                        key={item.key}
                        className="rounded-xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                      >
                        <span className="font-semibold text-[var(--ksl-text-primary)] break-words">
                          {item.text}
                        </span>
                        {ts.relative ? (
                          <span
                            title={ts.absolute}
                            className="text-[11px] text-[var(--ksl-text-muted)] shrink-0 ksl-num"
                          >
                            {ts.relative}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </SheetModal>

      {/* Lend Amount Step 1 */}
      <SaalaLendModal
        open={lendModalOpen}
        request={req}
        onClose={() => setLendModalOpen(false)}
        onContinue={(_req, amountPaise) => {
          setLendModalOpen(false);
          setPaySheetState({
            open: true,
            kind: 'contribution',
            targetUserId: req.borrower_id,
            targetName: req.borrower_name,
            initialAmountPaise: amountPaise,
            maxAmountPaise: remainingToRaise,
          });
        }}
      />

      {/* Existing Pay Screen Reused in Both Directions */}
      <SettleUpSheet
        open={paySheetState.open}
        currentUserId={currentUserId}
        participants={
          paySheetState.targetUserId
            ? [
                {
                  user_id: paySheetState.targetUserId,
                  display_name: paySheetState.targetName || 'KSL Friend',
                },
              ]
            : []
        }
        initialAmountPaise={paySheetState.initialAmountPaise}
        saalaConfig={
          req
            ? {
                kind: paySheetState.kind,
                requestId: req.id,
                targetUserId: paySheetState.targetUserId,
                targetName: paySheetState.targetName,
                reason: req.reason,
                amountEditable: paySheetState.kind === 'repayment',
                minAmountPaise: 100n,
                maxAmountPaise: paySheetState.maxAmountPaise,
                subtitle:
                  paySheetState.kind === 'repayment'
                    ? `Repay Saala · Pay via UPI or cash, then tap "I've paid"`
                    : `Saala contribution · ${req.reason}`,
              }
            : null
        }
        onClose={() =>
          setPaySheetState({
            open: false,
            kind: 'contribution',
            targetUserId: '',
            targetName: '',
            initialAmountPaise: null,
            maxAmountPaise: null,
          })
        }
        onSaved={() => {
          setPaySheetState({
            open: false,
            kind: 'contribution',
            targetUserId: '',
            targetName: '',
            initialAmountPaise: null,
            maxAmountPaise: null,
          });
          loadDetail({ silent: true });
          onChanged?.();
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
          loadDetail({ silent: true });
          onChanged?.();
        }}
      />

      {/* Existing ConfirmDialog for Early Close / Cancel */}
      <ConfirmDialog
        open={Boolean(confirmMode)}
        title={
          confirmMode === 'cancel'
            ? 'Cancel this Saala request?'
            : confirmMode === 'close'
              ? BigInt(req?.confirmed_paise || 0) > 0n
                ? 'Close request early & keep what was raised?'
                : 'Close this Saala request?'
              : confirmMode?.cancelContrib
                ? 'Cancel your pending payment?'
                : 'Cancel your pending repayment?'
        }
        message={
          confirmMode === 'cancel'
            ? 'Since nothing is confirmed yet, this request will be marked cancelled and stop taking contributions.'
            : confirmMode === 'close'
              ? BigInt(req?.confirmed_paise || 0) > 0n
                ? `You will keep ${formatPaise(req?.confirmed_paise || 0)} already raised and switch this loan to Repaying.`
                : 'No contributions are confirmed yet. Closing now ends this request with ₹0 raised.'
              : 'This removes your pending confirmation notice so it no longer awaits approval.'
        }
        confirmLabel={
          confirmMode === 'cancel'
            ? 'Yes, cancel request'
            : confirmMode === 'close'
              ? 'Yes, close request'
              : 'Yes, cancel payment'
        }
        destructive={confirmMode === 'cancel'}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmMode(null);
        }}
        onConfirm={handleConfirmDialogAction}
      />
    </>
  );
}

