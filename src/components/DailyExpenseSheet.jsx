import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  Search,
  Users,
} from 'lucide-react';
import Avatar from './Avatar';
import ExpensePayerEditor, { validatePayersPayload } from './ExpensePayerEditor';
import ExpenseSplitEditor, {
  validateAndBuildSplitPayload,
} from './ExpenseSplitEditor';
import { Badge, CONTROL_INPUT_CLASSES, SheetModal, getButtonClasses } from './ui';
import {
  MAX_DAILY_NOTE_LENGTH,
  MAX_DAILY_PARTICIPANTS,
  buildIstTimestampIso,
  formatDailyError,
  getIstTimeInput,
  sortDailyMembersRecentFirst,
  toIstDateString,
  todayIstDateString,
} from '../lib/dailyHelpers';
import { DAILY_TEMPLATES } from '../lib/dailyTemplates';
import { MAX_EXPENSE_TITLE_LENGTH, formatEventDate } from '../lib/eventHelpers';
import {
  MAX_EXPENSE_PAISE,
  bpsToPercentString,
  formatPaise,
  paiseToInputString,
  parseRupeesToPaise,
  validateRupeesInput,
} from '../lib/money';
import { supabase } from '../lib/supabase';

const TEMPLATE_PRESET_LABELS = new Set(
  DAILY_TEMPLATES.filter((t) => t.key !== 'other').map((t) => t.label.toLowerCase())
);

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

export default function DailyExpenseSheet({
  open,
  selectedDay,
  currentUserId,
  editingEntry = null, // optional full expense + participants bundle when editing
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(editingEntry?.id);
  const itemKeyCounter = useRef(1);
  const titleInputRef = useRef(null);
  const nextItemKey = () => {
    const k = `daily-item-${itemKeyCounter.current}`;
    itemKeyCounter.current += 1;
    return k;
  };

  const [category, setCategory] = useState('tea');
  const [title, setTitle] = useState('Tea');
  const [amountText, setAmountText] = useState('');
  const [entryDay, setEntryDay] = useState(selectedDay || todayIstDateString());
  const [timeText, setTimeText] = useState(() => getIstTimeInput(new Date()));
  const [note, setNote] = useState('');

  const [members, setMembers] = useState([]);
  const [recentIds, setRecentIds] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [withUserIds, setWithUserIds] = useState([]);

  const [payerAmounts, setPayerAmounts] = useState({});
  const [autoSyncSinglePayer, setAutoSyncSinglePayer] = useState(true);

  const [splitType, setSplitType] = useState('equal');
  const [splitUserIds, setSplitUserIds] = useState([]);
  const [customTexts, setCustomTexts] = useState({});
  const [percentTexts, setPercentTexts] = useState({});
  const [itemRows, setItemRows] = useState([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const loadMemberDirectory = useCallback(async () => {
    if (!supabase || !currentUserId) return;
    setMembersLoading(true);
    try {
      const [profilesRes, recentRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, avatar_url, role')
          .in('role', ['member', 'admin'])
          .eq('is_blocked', false)
          .order('display_name', { ascending: true }),
        supabase.rpc('get_daily_recent_people'),
      ]);

      const rawMembers = Array.isArray(profilesRes.data) ? profilesRes.data : [];
      const recents = Array.isArray(recentRes.data)
        ? recentRes.data.map((r) => r.user_id).filter(Boolean)
        : [];

      setRecentIds(recents);
      setMembers(rawMembers);
    } catch {
      // Keep existing loaded list if recent fetch fails softly
    } finally {
      setMembersLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!open) return;
    loadMemberDirectory();
  }, [open, loadMemberDirectory]);

  // Reset form fields whenever the sheet opens or switches add vs edit target
  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setSubmitting(false);
    setMemberSearch('');

    if (editingEntry) {
      const catKey = String(editingEntry.category || 'other').toLowerCase();
      setCategory(catKey);
      setTitle(editingEntry.title || '');
      const initialAmt = paiseToInputString(editingEntry.amount_paise ?? 0);
      setAmountText(initialAmt);
      setNote(editingEntry.note || '');

      try {
        setEntryDay(
          editingEntry.spent_at
            ? toIstDateString(editingEntry.spent_at)
            : selectedDay || todayIstDateString()
        );
        setTimeText(getIstTimeInput(editingEntry.spent_at || new Date()));
      } catch {
        setEntryDay(selectedDay || todayIstDateString());
        setTimeText(getIstTimeInput(new Date()));
      }

      const rawParticipants = Array.isArray(editingEntry.participants)
        ? editingEntry.participants
        : [];
      const partIds = Array.from(
        new Set([
          ...(currentUserId ? [currentUserId] : []),
          ...rawParticipants.map((p) => p.user_id).filter(Boolean),
        ])
      );
      setWithUserIds(partIds);

      const nextPayers = {};
      for (const p of editingEntry.expense_payers || []) {
        nextPayers[p.user_id] = paiseToInputString(p.paid_paise);
      }
      if (Object.keys(nextPayers).length === 0 && currentUserId) {
        nextPayers[currentUserId] = initialAmt;
      }
      setPayerAmounts(nextPayers);
      setAutoSyncSinglePayer(Object.keys(nextPayers).length === 1);

      const mode = ['equal', 'custom', 'percentage', 'by_item'].includes(
        editingEntry.split_type
      )
        ? editingEntry.split_type
        : 'equal';
      setSplitType(mode);

      const splitInput =
        editingEntry.split_input && typeof editingEntry.split_input === 'object'
          ? editingEntry.split_input
          : {};

      const existingSplitIds =
        Array.isArray(splitInput.user_ids) && splitInput.user_ids.length > 0
          ? splitInput.user_ids.filter((uid) => partIds.includes(uid))
          : (editingEntry.expense_splits || [])
              .map((s) => s.user_id)
              .filter((uid) => partIds.includes(uid));
      setSplitUserIds(existingSplitIds.length > 0 ? existingSplitIds : partIds);

      const nextCustom = {};
      for (const uid of partIds) nextCustom[uid] = '0';
      if (Array.isArray(splitInput.shares) && splitInput.shares.length > 0) {
        for (const row of splitInput.shares) {
          nextCustom[row.user_id] = paiseToInputString(row.share_paise ?? 0);
        }
      } else {
        for (const s of editingEntry.expense_splits || []) {
          nextCustom[s.user_id] = paiseToInputString(s.share_paise ?? 0);
        }
      }
      setCustomTexts(nextCustom);

      const nextPct = {};
      for (const uid of partIds) nextPct[uid] = '0';
      if (Array.isArray(splitInput.percentages) && splitInput.percentages.length > 0) {
        for (const row of splitInput.percentages) {
          try {
            nextPct[row.user_id] = bpsToPercentString(row.bps ?? 0);
          } catch {
            nextPct[row.user_id] = '0';
          }
        }
      }
      setPercentTexts(nextPct);

      const relItems = [...(editingEntry.expense_items || [])].sort(
        (a, b) => (a.position ?? 0) - (b.position ?? 0)
      );
      const sourceItems =
        relItems.length > 0
          ? relItems
          : Array.isArray(splitInput.items)
            ? splitInput.items
            : [];

      if (sourceItems.length > 0) {
        setItemRows(
          sourceItems.map((it) => ({
            key: nextItemKey(),
            name: it.name || '',
            amountText:
              it.amount_paise !== undefined && it.amount_paise !== null
                ? paiseToInputString(it.amount_paise)
                : '',
            assignedUserIds: Array.isArray(it.assigned_user_ids)
              ? it.assigned_user_ids.filter((uid) => partIds.includes(uid))
              : partIds,
          }))
        );
      } else {
        setItemRows([
          {
            key: nextItemKey(),
            name: '',
            amountText: initialAmt,
            assignedUserIds: partIds,
          },
        ]);
      }
    } else {
      setCategory('tea');
      setTitle('Tea');
      setAmountText('');
      setNote('');
      setEntryDay(selectedDay || todayIstDateString());
      setTimeText(getIstTimeInput(new Date()));

      const initialWith = currentUserId ? [currentUserId] : [];
      setWithUserIds(initialWith);
      setPayerAmounts(currentUserId ? { [currentUserId]: '' } : {});
      setAutoSyncSinglePayer(true);
      setSplitType('equal');
      setSplitUserIds(initialWith);
      setCustomTexts(currentUserId ? { [currentUserId]: '' } : {});
      setPercentTexts(currentUserId ? { [currentUserId]: '' } : {});
      setItemRows([
        {
          key: nextItemKey(),
          name: '',
          amountText: '',
          assignedUserIds: initialWith,
        },
      ]);
    }
  }, [open, editingEntry, selectedDay, currentUserId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const sortedMembers = useMemo(
    () => sortDailyMembersRecentFirst(members, recentIds, currentUserId),
    [members, recentIds, currentUserId]
  );

  // Merge any historical participants (even if directory still loading)
  const memberDirectoryMap = useMemo(() => {
    const map = new Map();
    for (const m of sortedMembers) {
      map.set(m.id, {
        user_id: m.id,
        display_name: m.display_name?.trim() || 'KSL Friend',
        avatar_url: m.avatar_url || null,
      });
    }
    if (Array.isArray(editingEntry?.participants)) {
      for (const p of editingEntry.participants) {
        if (p?.user_id && !map.has(p.user_id)) {
          map.set(p.user_id, {
            user_id: p.user_id,
            display_name: p.display_name?.trim() || 'KSL Friend',
            avatar_url: p.avatar_url || null,
          });
        }
      }
    }
    return map;
  }, [sortedMembers, editingEntry]);

  const selectedParticipants = useMemo(() => {
    return withUserIds.map(
      (uid) =>
        memberDirectoryMap.get(uid) || {
          user_id: uid,
          display_name: uid === currentUserId ? 'You' : 'KSL Friend',
          avatar_url: null,
        }
    );
  }, [withUserIds, memberDirectoryMap, currentUserId]);

  const filteredMemberChips = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = sortedMembers.filter((m) => {
      if (!q) return true;
      return String(m.display_name || 'KSL Friend')
        .toLowerCase()
        .includes(q);
    });
    // Always keep selected friends visible on search clear; when searching show matches + locked self
    return list;
  }, [sortedMembers, memberSearch]);

  const parsedTotal = useMemo(() => {
    if (!amountText.trim()) return { paise: null, error: '' };
    return validateRupeesInput(amountText, {
      allowZero: false,
      maxPaise: MAX_EXPENSE_PAISE,
    });
  }, [amountText]);

  const selectedPayerIds = useMemo(
    () => Object.keys(payerAmounts),
    [payerAmounts]
  );

  if (!open) return null;

  function handleSelectTemplate(tpl) {
    setCategory(tpl.key);
    if (tpl.key === 'other') {
      const currentLower = title.trim().toLowerCase();
      if (!currentLower || TEMPLATE_PRESET_LABELS.has(currentLower)) {
        setTitle('');
      }
      setTimeout(() => {
        titleInputRef.current?.focus();
      }, 40);
    } else {
      setTitle(tpl.label);
    }
  }

  function handleAmountChange(nextVal) {
    setAmountText(nextVal);
    if (autoSyncSinglePayer && selectedPayerIds.length === 1) {
      const onlyPayer = selectedPayerIds[0];
      setPayerAmounts({ [onlyPayer]: nextVal });
    }
  }

  function handleToggleWithMember(memberId) {
    if (memberId === currentUserId) return; // caller is always included

    setFormError(null);
    const alreadyIn = withUserIds.includes(memberId);
    if (!alreadyIn && withUserIds.length >= MAX_DAILY_PARTICIPANTS) {
      setFormError({
        message: `You can include at most ${MAX_DAILY_PARTICIPANTS} people in one daily entry.`,
        code: 'MAX_PEOPLE',
      });
      return;
    }

    if (alreadyIn) {
      setWithUserIds((prev) => prev.filter((id) => id !== memberId));
      setSplitUserIds((prev) => prev.filter((id) => id !== memberId));
      setPayerAmounts((prev) => {
        const next = { ...prev };
        delete next[memberId];
        if (Object.keys(next).length === 0 && currentUserId) {
          next[currentUserId] = amountText;
          setAutoSyncSinglePayer(true);
        }
        return next;
      });
      setCustomTexts((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      setPercentTexts((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      setItemRows((prev) =>
        prev.map((row) => ({
          ...row,
          assignedUserIds: row.assignedUserIds.filter((id) => id !== memberId),
        }))
      );
    } else {
      setWithUserIds((prev) => [...prev, memberId]);
      setSplitUserIds((prev) =>
        prev.includes(memberId) ? prev : [...prev, memberId]
      );
      setItemRows((prev) =>
        prev.map((row) => ({
          ...row,
          assignedUserIds: row.assignedUserIds.includes(memberId)
            ? row.assignedUserIds
            : [...row.assignedUserIds, memberId],
        }))
      );
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError({ message: 'Enter a title for this daily expense.', code: 'TITLE_REQ' });
      return;
    }
    if (trimmedTitle.length > MAX_EXPENSE_TITLE_LENGTH) {
      setFormError({
        message: `Title must be ${MAX_EXPENSE_TITLE_LENGTH} characters or less.`,
        code: 'TITLE_LEN',
      });
      return;
    }

    let amountPaise;
    try {
      amountPaise = parseRupeesToPaise(amountText, {
        allowZero: false,
        maxPaise: MAX_EXPENSE_PAISE,
      });
    } catch (err) {
      setFormError({
        message: err?.message || 'Enter a valid rupee amount.',
        code: 'AMT_BAD',
      });
      return;
    }

    if (withUserIds.length < 1 || withUserIds.length > MAX_DAILY_PARTICIPANTS) {
      setFormError({
        message: `Pick between 1 and ${MAX_DAILY_PARTICIPANTS} people.`,
        code: 'WITH_RANGE',
      });
      return;
    }

    const payerCheck = validatePayersPayload(
      payerAmounts,
      amountPaise,
      selectedParticipants
    );
    if (payerCheck.error) {
      setFormError(payerCheck.error);
      return;
    }

    const splitCheck = validateAndBuildSplitPayload({
      splitType,
      amountPaise,
      participants: selectedParticipants,
      splitUserIds,
      customTexts,
      percentTexts,
      itemRows,
    });
    if (splitCheck.error) {
      setFormError(splitCheck.error);
      return;
    }

    let spentAtIso;
    try {
      spentAtIso = buildIstTimestampIso(entryDay, timeText);
      const tsMs = Date.parse(spentAtIso);
      if (Number.isNaN(tsMs) || tsMs > Date.now() + 24 * 60 * 60 * 1000) {
        setFormError({
          message: 'Time cannot be more than 1 day in the future.',
          code: 'FUTURE_TIME',
        });
        return;
      }
    } catch (err) {
      setFormError({
        message: err?.message || 'Pick a valid time.',
        code: 'TIME_BAD',
      });
      return;
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length > MAX_DAILY_NOTE_LENGTH) {
      setFormError({
        message: `Note must be ${MAX_DAILY_NOTE_LENGTH} characters or less.`,
        code: 'NOTE_LEN',
      });
      return;
    }

    if (!supabase) {
      setFormError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      return;
    }

    setSubmitting(true);
    try {
      const { error: rpcError } = isEditing
        ? await supabase.rpc('update_daily_expense', {
            p_expense_id: editingEntry.id,
            title: trimmedTitle,
            category: category || 'other',
            amount_paise: amountPaise,
            spent_at: spentAtIso,
            payers: payerCheck.payersPayload,
            split_type: splitType,
            split_data: splitCheck.splitDataPayload,
            participant_ids: withUserIds,
            note: trimmedNote || null,
          })
        : await supabase.rpc('create_daily_expense', {
            title: trimmedTitle,
            category: category || 'other',
            amount_paise: amountPaise,
            spent_at: spentAtIso,
            payers: payerCheck.payersPayload,
            split_type: splitType,
            split_data: splitCheck.splitDataPayload,
            participant_ids: withUserIds,
            note: trimmedNote || null,
          });

      if (rpcError) {
        setFormError(
          formatDailyError(
            rpcError,
            isEditing
              ? 'Could not update this daily expense.'
              : 'Could not save this daily expense.'
          )
        );
        return;
      }

      onSaved(toIstDateString(spentAtIso));
    } catch (err) {
      setFormError(
        formatDailyError(
          err,
          isEditing
            ? 'Could not update this daily expense.'
            : 'Could not save this daily expense.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SheetModal
      open={open}
      titleId="daily-expense-sheet-title"
      title={isEditing ? 'Edit daily expense' : 'Add daily expense'}
      subtitle="Visible only to the people you include"
      onClose={onClose}
      closeLabel="Close daily expense form"
      closeDisabled={submitting}
      maxWidthClass="sm:max-w-xl"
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
            form="daily-expense-form"
            disabled={submitting}
            className={getButtonClasses({ variant: 'primary' })}
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <span>{isEditing ? 'Save changes' : 'Save expense'}</span>
            )}
          </button>
        </div>
      }
    >
      <form
        id="daily-expense-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5"
      >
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

        {/* 1. Amount in rupees (Prominent Plain View) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="daily-expense-amount"
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Amount (₹)
            </label>
            {parsedTotal.paise !== null ? (
              <span className="text-xs font-bold text-[var(--ksl-accent-text)] ksl-num">
                {formatPaise(parsedTotal.paise)}
              </span>
            ) : null}
          </div>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-[var(--ksl-text-muted)] pointer-events-none">
              ₹
            </span>
            <input
              id="daily-expense-amount"
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => handleAmountChange(e.target.value)}
              onFocus={scrollInputIntoView}
              placeholder="e.g. 60 or 150"
              required
              autoFocus
              className={`${CONTROL_INPUT_CLASSES} pl-8 font-bold text-xl sm:text-2xl ksl-num`}
            />
          </div>
          {parsedTotal.error && amountText.trim() ? (
            <p className="text-xs font-semibold text-[var(--ksl-danger-text)]">
              {parsedTotal.error}
            </p>
          ) : (
            <p className="text-xs text-[var(--ksl-text-muted)] ksl-num">
              Up to 2 decimals, max ₹10,00,000
            </p>
          )}
        </div>

        {/* 2. Quick Pick Category Pills (Horizontal Scroll, Never Swallows Vertical Space) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ksl-text-muted)]">
              Category
            </span>
            <span className="text-[11px] text-[var(--ksl-text-muted)]">Swipe for more</span>
          </div>

          <div
            role="radiogroup"
            aria-label="Daily expense categories"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 -mx-1 px-1"
          >
            {DAILY_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              const active = category === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-sm scale-[1.02]'
                      : 'bg-[var(--ksl-surface-muted)] border-[var(--ksl-border)] text-[var(--ksl-text-primary)] hover:border-[var(--ksl-border-strong)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tpl.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Title input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="daily-expense-title"
              className="text-xs font-bold uppercase tracking-wide text-[var(--ksl-text-muted)]"
            >
              Title
            </label>
            <span className="text-xs text-[var(--ksl-text-muted)] ksl-num">
              {title.length}/{MAX_EXPENSE_TITLE_LENGTH}
            </span>
          </div>
          <input
            ref={titleInputRef}
            id="daily-expense-title"
            type="text"
            maxLength={MAX_EXPENSE_TITLE_LENGTH}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={scrollInputIntoView}
            placeholder={
              category === 'other'
                ? 'e.g., Auto fare, Filter coffee, Water bottle'
                : 'e.g., Tea'
            }
            required
            className={CONTROL_INPUT_CLASSES}
          />
        </div>

        {/* 3. "With" people chips (searchable, recent first, max 15, self always included) */}
        <div className="space-y-3 pt-3 border-t border-[var(--ksl-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5">
                <Users className="w-5 h-5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
                <span>With</span>
              </h3>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Only people picked here can see this entry.
              </p>
            </div>

            <Badge variant="neutral" className="ksl-num">
              {withUserIds.length}/{MAX_DAILY_PARTICIPANTS} people
            </Badge>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search KSL friends to include"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              onFocus={scrollInputIntoView}
              placeholder="Search friends..."
              className={`${CONTROL_INPUT_CLASSES} pl-10`}
            />
          </div>

          {membersLoading && sortedMembers.length === 0 ? (
            <div className="py-4 flex items-center gap-2 text-xs text-[var(--ksl-text-secondary)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>Loading friends...</span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {filteredMemberChips.map((m) => {
                const isMe = m.id === currentUserId;
                const selected = isMe || withUserIds.includes(m.id);
                const label = m.display_name?.trim() || 'KSL Friend';

                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isMe}
                    onClick={() => handleToggleWithMember(m.id)}
                    aria-pressed={selected}
                    className={`min-h-[44px] px-3 py-1.5 rounded-2xl border inline-flex items-center gap-2 text-xs font-bold transition-colors ${
                      isMe ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      selected
                        ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-text-primary)]'
                        : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)]'
                    }`}
                  >
                    <Avatar
                      src={m.avatar_url}
                      name={label}
                      sizeClass="w-6 h-6 text-[10px]"
                    />
                    <span className="truncate max-w-[140px]">
                      {label}
                      {isMe ? ' (You)' : ''}
                    </span>
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${
                        selected ? 'text-[var(--ksl-accent-text)]' : 'opacity-20'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}

              {!membersLoading && filteredMemberChips.length === 0 ? (
                <p className="text-xs text-[var(--ksl-text-secondary)] py-1">
                  No friends matched &ldquo;{memberSearch}&rdquo;.
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* 4. Paid by (reused component) */}
        <div className="pt-3 border-t border-[var(--ksl-border)]">
          <ExpensePayerEditor
            participants={selectedParticipants}
            currentUserId={currentUserId}
            totalPaise={parsedTotal.paise}
            amountText={amountText}
            payerAmounts={payerAmounts}
            setPayerAmounts={setPayerAmounts}
            setAutoSyncSinglePayer={setAutoSyncSinglePayer}
            heading="Paid by"
            subtitle="Default is you. Tap others if multiple friends paid."
          />
        </div>

        {/* 5. Split (reused 4-mode component) */}
        <ExpenseSplitEditor
          participants={selectedParticipants}
          currentUserId={currentUserId}
          totalPaise={parsedTotal.paise}
          splitType={splitType}
          setSplitType={setSplitType}
          splitUserIds={splitUserIds}
          setSplitUserIds={setSplitUserIds}
          customTexts={customTexts}
          setCustomTexts={setCustomTexts}
          percentTexts={percentTexts}
          setPercentTexts={setPercentTexts}
          itemRows={itemRows}
          setItemRows={setItemRows}
          nextItemKey={nextItemKey}
          heading="Split"
          subtitle="Equal by default, or switch to exact amounts, %, or by item."
        />

        {/* 6. Time (IST) & 7. Optional Note */}
        <div className="space-y-3.5 pt-3 border-t border-[var(--ksl-border)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="daily-expense-date"
                className="block text-sm font-bold text-[var(--ksl-text-primary)]"
              >
                Date (IST)
              </label>
              <input
                id="daily-expense-date"
                type="date"
                value={entryDay}
                onChange={(e) => setEntryDay(e.target.value)}
                onFocus={scrollInputIntoView}
                required
                className={`${CONTROL_INPUT_CLASSES} ksl-num`}
              />
              <p className="text-[11px] text-[var(--ksl-text-muted)]">
                {formatEventDate(entryDay)}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="daily-expense-time"
                className="block text-sm font-bold text-[var(--ksl-text-primary)] inline-flex items-center gap-1.5"
              >
                <Clock className="w-5 h-5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                <span>Time (IST)</span>
              </label>
              <input
                id="daily-expense-time"
                type="time"
                value={timeText}
                onChange={(e) => setTimeText(e.target.value)}
                onFocus={scrollInputIntoView}
                required
                className={`${CONTROL_INPUT_CLASSES} ksl-num`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="daily-expense-note"
                className="text-sm font-bold text-[var(--ksl-text-primary)]"
              >
                Note (optional)
              </label>
              <span className="text-xs text-[var(--ksl-text-muted)] ksl-num">
                {note.length}/{MAX_DAILY_NOTE_LENGTH}
              </span>
            </div>
            <input
              id="daily-expense-note"
              type="text"
              maxLength={MAX_DAILY_NOTE_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onFocus={scrollInputIntoView}
              placeholder="e.g., Near Hanuman temple, extra bun maska"
              className={CONTROL_INPUT_CLASSES}
            />
          </div>
        </div>
      </form>
    </SheetModal>
  );
}

