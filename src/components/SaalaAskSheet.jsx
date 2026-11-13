import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Globe,
  HandCoins,
  Loader2,
  Lock,
  Search,
} from 'lucide-react';
import Avatar from './Avatar';
import { CONTROL_INPUT_CLASSES, SheetModal, getButtonClasses } from './ui';
import { emitChatUpdated } from '../hooks/useChatUnread';
import { emitSaalaUpdated } from '../hooks/useSaalaWaitingCount';
import { todayIstDateString } from '../lib/dailyHelpers';
import { parseRupeesToPaise, validateRupeesInput } from '../lib/money';
import {
  SAALA_MAX_PAISE,
  SAALA_MIN_PAISE,
  SAALA_REASON_MAX_LENGTH,
  formatSaalaError,
  resolveSaalaChatRouting,
} from '../lib/saalaHelpers';
import { supabase } from '../lib/supabase';

function scrollInputIntoView(e) {
  const el = e?.currentTarget || e?.target;
  if (!el) return;
  setTimeout(() => {
    try {
      const scrollParent = el.closest?.('.overflow-y-auto');
      if (scrollParent) {
        const elRect = el.getBoundingClientRect();
        const parentRect = scrollParent.getBoundingClientRect();
        if (elRect.top < parentRect.top) {
          scrollParent.scrollTop -= (parentRect.top - elRect.top + 16);
        } else if (elRect.bottom > parentRect.bottom) {
          scrollParent.scrollTop += (elRect.bottom - parentRect.bottom + 16);
        }
      }
    } catch {
      // Ignore outside browser DOM
    }
  }, 150);
}

export default function SaalaAskSheet({ open, currentUserId, onClose, onCreated }) {
  const [amountText, setAmountText] = useState('');
  const [reason, setReason] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [visibility, setVisibility] = useState('all');

  const [members, setMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const todayIst = useMemo(() => todayIstDateString(), []);

  const loadMembers = useCallback(async () => {
    if (!supabase || !currentUserId) return;
    setMembersLoading(true);
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url, role, is_blocked')
        .in('role', ['member', 'admin'])
        .eq('is_blocked', false)
        .neq('id', currentUserId)
        .order('display_name', { ascending: true });

      setMembers(Array.isArray(data) ? data : []);
    } catch {
      // Non-fatal
    } finally {
      setMembersLoading(false);
    }
  }, [currentUserId]);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setAmountText('');
      setReason('');
      setDueDate('');
      setVisibility('all');
      setMemberSearch('');
      setSelectedIds([]);
      setFormError(null);
      setSubmitting(false);
      loadMembers();
    }
    wasOpenRef.current = open;
  }, [open, loadMembers]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const parsedAmount = useMemo(() => {
    if (!amountText.trim()) return { paise: null, error: '' };
    const res = validateRupeesInput(amountText, {
      allowZero: false,
      maxPaise: SAALA_MAX_PAISE,
    });
    if (!res.error && res.paise !== null && BigInt(res.paise) < SAALA_MIN_PAISE) {
      return { paise: null, error: 'Minimum Saala request is ₹1.' };
    }
    return res;
  }, [amountText]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      String(m.display_name || '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  if (!open) return null;

  function toggleRecipient(uid) {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);

    // Sanitize user amount input (strip any accidental trailing dot, trailing /-, etc.)
    let cleanedAmount = (amountText || '').trim();
    if (cleanedAmount.endsWith('.')) {
      cleanedAmount = cleanedAmount.slice(0, -1).trim();
    }
    if (cleanedAmount.endsWith('/-') || cleanedAmount.endsWith('/')) {
      cleanedAmount = cleanedAmount.replace(/\s*\/(?:-)?$/, '').trim();
    }

    if (!cleanedAmount) {
      setFormError({
        message: 'Please enter the amount you need.',
        code: 'AMT_REQUIRED',
      });
      return;
    }

    let amountPaise;
    try {
      amountPaise = parseRupeesToPaise(cleanedAmount, {
        allowZero: false,
        maxPaise: SAALA_MAX_PAISE,
      });
      if (BigInt(amountPaise) < SAALA_MIN_PAISE) {
        setFormError({
          message: 'Minimum Saala request is ₹1.',
          code: 'AMT_MIN',
        });
        return;
      }
    } catch (err) {
      setFormError({
        message: err?.message || 'Enter a valid amount in rupees.',
        code: 'AMT_BAD',
      });
      return;
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason || trimmedReason.length > SAALA_REASON_MAX_LENGTH) {
      setFormError({
        message: `Enter a short reason (1 to ${SAALA_REASON_MAX_LENGTH} characters).`,
        code: 'REASON_BAD',
      });
      return;
    }

    if (dueDate && dueDate < todayIst) {
      setFormError({
        message: 'Due date cannot be in the past.',
        code: 'DUE_PAST',
      });
      return;
    }

    if (visibility === 'specific' && selectedIds.length === 0) {
      setFormError({
        message: 'Pick at least one friend, or switch visibility to All members.',
        code: 'RECIP_REQ',
      });
      return;
    }

    if (!supabase) {
      setFormError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      return;
    }

    setSubmitting(true);
    try {
      const { data: reqId, error: rpcErr } = await supabase.rpc('create_request', {
        p_amount_paise: amountPaise,
        p_reason: trimmedReason,
        p_due_date: dueDate || null,
        p_visibility: visibility,
        p_recipient_ids: visibility === 'specific' ? selectedIds : null,
      });

      if (rpcErr) {
        setFormError(formatSaalaError(rpcErr, 'Could not post your Saala request.'));
        return;
      }

      emitSaalaUpdated();
      emitChatUpdated();
      onCreated(reqId);
    } catch (err) {
      setFormError(formatSaalaError(err, 'Could not post your Saala request.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SheetModal
      open={open}
      maxWidthClass="sm:max-w-lg"
      titleId="saala-ask-title"
      title={
        <span className="inline-flex items-center gap-2">
          <HandCoins className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
          <span>Ask for Saala</span>
        </span>
      }
      subtitle={
        visibility === 'all'
          ? 'Sent to every KSL chat & shown in Saala for everyone'
          : 'Sent privately to selected friend(s) 1:1 chat & Saala only'
      }
      onClose={onClose}
      closeLabel="Close Ask for Saala sheet"
      closeDisabled={submitting}
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="saala-ask-form"
            disabled={submitting}
            className={getButtonClasses({ variant: 'primary' })}
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Posting...</span>
              </>
            ) : (
              <span>Post request</span>
            )}
          </button>
        </div>
      }
    >
      <form id="saala-ask-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-3 text-sm text-[var(--ksl-danger-text)]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold break-words">{formError.message}</p>
              {formError.code ? (
                <p className="text-[11px] opacity-80">Code: {formError.code}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Amount & Optional Due Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="saala-ask-amount"
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Amount needed (₹)
            </label>
            <input
              id="saala-ask-amount"
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              onFocus={scrollInputIntoView}
              placeholder="e.g., 1500"
              required
              className={`${CONTROL_INPUT_CLASSES} font-semibold ksl-num`}
            />
            {parsedAmount.error && amountText.trim() ? (
              <p className="text-xs font-semibold text-[var(--ksl-danger-text)]">
                {parsedAmount.error}
              </p>
            ) : (
              <p className="text-[11px] text-[var(--ksl-text-secondary)]">
                Interest-free &bull; Separate from expenses
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="saala-ask-due"
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Return by (optional)
            </label>
            <input
              id="saala-ask-due"
              type="date"
              min={todayIst}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              onFocus={scrollInputIntoView}
              className={CONTROL_INPUT_CLASSES}
            />
          </div>
        </div>

        {/* Short reason */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="saala-ask-reason"
              className="text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Short reason
            </label>
            <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
              {reason.length}/{SAALA_REASON_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="saala-ask-reason"
            rows={3}
            maxLength={SAALA_REASON_MAX_LENGTH}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onFocus={scrollInputIntoView}
            placeholder="e.g., Bike service bill until salary on 1st"
            required
            className={`${CONTROL_INPUT_CLASSES} resize-none`}
          />
        </div>

        {/* Visibility picker */}
        <div className="space-y-3">
          <span className="block text-sm font-bold text-[var(--ksl-text-primary)]">
            Who can see this request?
          </span>

          <div
            role="radiogroup"
            aria-label="Saala visibility"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={visibility === 'all'}
              onClick={() => setVisibility('all')}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                visibility === 'all'
                  ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-accent-text)]'
                  : 'bg-[var(--ksl-bg)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
              }`}
            >
              <Globe className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">All members</p>
                <p className="text-[11px] opacity-80 truncate">
                  Every chat &amp; Saala for all
                </p>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={visibility === 'specific'}
              onClick={() => setVisibility('specific')}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                visibility === 'specific'
                  ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-accent-text)]'
                  : 'bg-[var(--ksl-bg)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
              }`}
            >
              <Lock className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Specific friends</p>
                <p className="text-[11px] opacity-80 truncate">
                  Selected friend(s) 1:1 chat only
                </p>
              </div>
            </button>
          </div>

          {visibility === 'specific' ? (
            <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3 space-y-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search friends..."
                  aria-label="Search friends to share Saala request with"
                  className={`${CONTROL_INPUT_CLASSES} pl-10`}
                />
              </div>

              {membersLoading ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-[var(--ksl-text-secondary)]">
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
                  <span>Loading KSL friends...</span>
                </div>
              ) : filteredMembers.length === 0 ? (
                <p className="text-xs text-[var(--ksl-text-secondary)] py-2 text-center">
                  No matching friends found.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto pt-0.5">
                  {filteredMembers.map((member) => {
                    const selected = selectedIds.includes(member.id);
                    return (
                      <button
                        key={member.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleRecipient(member.id)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                            : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-hover)]'
                        }`}
                      >
                        <Avatar
                          src={member.avatar_url}
                          name={member.display_name || 'KSL Friend'}
                          sizeClass="w-6 h-6 text-[10px]"
                        />
                        <span className="truncate max-w-[9rem]">
                          {member.display_name || 'KSL Friend'}
                        </span>
                        {selected ? (
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] font-semibold text-[var(--ksl-text-secondary)] ksl-num">
                {selectedIds.length} friend{selectedIds.length === 1 ? '' : 's'} selected
                {selectedIds.length > 0
                  ? ` — ${resolveSaalaChatRouting('specific', selectedIds).summary}`
                  : ' — not posted to any group chat or others\u2019 Saala.'}
              </p>
            </div>
          ) : null}
        </div>
      </form>
    </SheetModal>
  );
}

