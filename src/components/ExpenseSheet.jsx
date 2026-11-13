import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import ExpensePayerEditor, { validatePayersPayload } from './ExpensePayerEditor';
import ExpenseSplitEditor, {
  validateAndBuildSplitPayload,
} from './ExpenseSplitEditor';
import { CONTROL_INPUT_CLASSES, SheetModal, getButtonClasses } from './ui';
import {
  MAX_EXPENSE_PAISE,
  bpsToPercentString,
  formatPaise,
  paiseToInputString,
  parseRupeesToPaise,
  validateRupeesInput,
} from '../lib/money';
import {
  MAX_EXPENSE_TITLE_LENGTH,
  formatEventError,
  todayIsoDateIndia,
} from '../lib/eventHelpers';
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
      // Ignore in non-DOM test envs
    }
  }, 150);
}

export default function ExpenseSheet({
  open,
  eventId,
  eventDate,
  currentUserId,
  participants,
  editingExpense = null,
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(editingExpense?.id);
  const itemKeyCounter = useRef(1);
  const nextItemKey = () => {
    const k = `item-${itemKeyCounter.current}`;
    itemKeyCounter.current += 1;
    return k;
  };

  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [payerAmounts, setPayerAmounts] = useState({}); // { [userId]: string }
  const [autoSyncSinglePayer, setAutoSyncSinglePayer] = useState(true);

  const [splitType, setSplitType] = useState('equal'); // 'equal' | 'custom' | 'percentage' | 'by_item'
  const [splitUserIds, setSplitUserIds] = useState([]);
  const [customTexts, setCustomTexts] = useState({}); // { [userId]: string }
  const [percentTexts, setPercentTexts] = useState({}); // { [userId]: string }
  const [itemRows, setItemRows] = useState([]); // [{ key, name, amountText, assignedUserIds }]

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null); // { message, code } | null

  // Reset form state whenever sheet opens or editingExpense changes
  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setSubmitting(false);

    const allParticipantIds = participants.map((p) => p.user_id);

    if (editingExpense) {
      setTitle(editingExpense.title || '');
      const initialAmt = paiseToInputString(editingExpense.amount_paise);
      setAmountText(initialAmt);
      setExpenseDate(editingExpense.expense_date || todayIsoDateIndia());

      const nextPayers = {};
      for (const p of editingExpense.expense_payers || []) {
        nextPayers[p.user_id] = paiseToInputString(p.paid_paise);
      }
      setPayerAmounts(nextPayers);
      setAutoSyncSinglePayer(Object.keys(nextPayers).length === 1);

      const mode = ['equal', 'custom', 'percentage', 'by_item'].includes(editingExpense.split_type)
        ? editingExpense.split_type
        : 'equal';
      setSplitType(mode);

      const splitInput =
        editingExpense.split_input && typeof editingExpense.split_input === 'object'
          ? editingExpense.split_input
          : {};

      // Equal prefill
      const existingSplitIds = Array.isArray(splitInput.user_ids) && splitInput.user_ids.length > 0
        ? splitInput.user_ids
        : (editingExpense.expense_splits || []).map((s) => s.user_id);
      setSplitUserIds(existingSplitIds.length > 0 ? existingSplitIds : allParticipantIds);

      // Custom prefill
      const nextCustom = {};
      for (const uid of allParticipantIds) nextCustom[uid] = '0';
      if (Array.isArray(splitInput.shares) && splitInput.shares.length > 0) {
        for (const row of splitInput.shares) {
          nextCustom[row.user_id] = paiseToInputString(row.share_paise ?? 0);
        }
      } else {
        for (const s of editingExpense.expense_splits || []) {
          nextCustom[s.user_id] = paiseToInputString(s.share_paise ?? 0);
        }
      }
      setCustomTexts(nextCustom);

      // Percentage prefill
      const nextPct = {};
      for (const uid of allParticipantIds) nextPct[uid] = '0';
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

      // By item prefill (prefer normalized expense_items relation, fallback to split_input.items)
      const relItems = [...(editingExpense.expense_items || [])].sort(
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
              ? it.assigned_user_ids
              : allParticipantIds,
          }))
        );
      } else {
        setItemRows([
          {
            key: nextItemKey(),
            name: '',
            amountText: initialAmt,
            assignedUserIds: allParticipantIds,
          },
        ]);
      }
    } else {
      setTitle('');
      setAmountText('');
      setExpenseDate(todayIsoDateIndia() || eventDate || '');

      const defaultPayerId = participants.some((p) => p.user_id === currentUserId)
        ? currentUserId
        : participants[0]?.user_id;

      setPayerAmounts(defaultPayerId ? { [defaultPayerId]: '' } : {});
      setAutoSyncSinglePayer(true);
      setSplitType('equal');
      setSplitUserIds(allParticipantIds);

      const blankCustom = {};
      const blankPct = {};
      for (const uid of allParticipantIds) {
        blankCustom[uid] = '';
        blankPct[uid] = '';
      }
      setCustomTexts(blankCustom);
      setPercentTexts(blankPct);
      setItemRows([
        {
          key: nextItemKey(),
          name: '',
          amountText: '',
          assignedUserIds: allParticipantIds,
        },
      ]);
    }
  }, [open, editingExpense, currentUserId, eventDate, participants]);

  // Escape key closes sheet when not submitting
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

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

  function handleAmountChange(nextVal) {
    setAmountText(nextVal);
    if (autoSyncSinglePayer && selectedPayerIds.length === 1) {
      const onlyPayer = selectedPayerIds[0];
      setPayerAmounts({ [onlyPayer]: nextVal });
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError({ message: 'Enter an expense title.', code: 'TITLE_REQ' });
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
        message: err?.message || 'Enter a valid expense amount.',
        code: 'AMT_BAD',
      });
      return;
    }

    if (!expenseDate) {
      setFormError({ message: 'Pick the expense date.', code: 'DATE_REQ' });
      return;
    }

    const payerCheck = validatePayersPayload(payerAmounts, amountPaise, participants);
    if (payerCheck.error) {
      setFormError(payerCheck.error);
      return;
    }

    const splitCheck = validateAndBuildSplitPayload({
      splitType,
      amountPaise,
      participants,
      splitUserIds,
      customTexts,
      percentTexts,
      itemRows,
    });
    if (splitCheck.error) {
      setFormError(splitCheck.error);
      return;
    }

    if (!supabase) {
      setFormError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      return;
    }

    setSubmitting(true);
    try {
      const { error: rpcError } = isEditing
        ? await supabase.rpc('update_expense', {
            p_expense_id: editingExpense.id,
            p_title: trimmedTitle,
            p_amount_paise: amountPaise,
            p_expense_date: expenseDate,
            p_payers: payerCheck.payersPayload,
            p_split_user_ids: splitCheck.equalIdsForRpc,
            p_split_type: splitType,
            p_split_data: splitCheck.splitDataPayload,
          })
        : await supabase.rpc('create_expense', {
            p_event_id: eventId,
            p_title: trimmedTitle,
            p_amount_paise: amountPaise,
            p_expense_date: expenseDate,
            p_payers: payerCheck.payersPayload,
            p_split_user_ids: splitCheck.equalIdsForRpc,
            p_split_type: splitType,
            p_split_data: splitCheck.splitDataPayload,
          });

      if (rpcError) {
        setFormError(
          formatEventError(
            rpcError,
            isEditing
              ? 'Could not update this expense.'
              : 'Could not save this expense.'
          )
        );
        return;
      }

      onSaved();
    } catch (err) {
      setFormError(
        formatEventError(
          err,
          isEditing ? 'Could not update this expense.' : 'Could not save this expense.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SheetModal
      open={open}
      titleId="expense-sheet-title"
      title={isEditing ? 'Edit bill / expense' : 'Add bill / expense'}
      subtitle="Exact integer paise math • equal, custom, %, or by item"
      onClose={onClose}
      closeLabel="Close expense sheet"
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
            form="expense-sheet-form"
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
        id="expense-sheet-form"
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

        {/* Title */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="expense-title"
              className="text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Expense / bill name
            </label>
            <span className="text-xs text-[var(--ksl-text-muted)] ksl-num">
              {title.length}/{MAX_EXPENSE_TITLE_LENGTH}
            </span>
          </div>
          <input
            id="expense-title"
            type="text"
            maxLength={MAX_EXPENSE_TITLE_LENGTH}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={scrollInputIntoView}
            placeholder="e.g., Tea, Auto, Hotel dinner"
            required
            className={CONTROL_INPUT_CLASSES}
          />
        </div>

        {/* Amount + Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="expense-amount"
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Total money (₹)
            </label>
            <input
              id="expense-amount"
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => handleAmountChange(e.target.value)}
              onFocus={scrollInputIntoView}
              placeholder="e.g., 1,250.50"
              required
              className={`${CONTROL_INPUT_CLASSES} font-bold ksl-num`}
            />
            {parsedTotal.error && amountText.trim() ? (
              <p className="text-xs font-semibold text-[var(--ksl-danger-text)]">
                {parsedTotal.error}
              </p>
            ) : parsedTotal.paise !== null ? (
              <p className="text-xs font-bold text-[var(--ksl-accent-text)] ksl-num">
                Total: {formatPaise(parsedTotal.paise)}
              </p>
            ) : (
              <p className="text-xs text-[var(--ksl-text-muted)] ksl-num">
                Up to 2 decimals, max ₹10,00,000
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="expense-date"
              className="block text-sm font-bold text-[var(--ksl-text-primary)]"
            >
              Date
            </label>
            <input
              id="expense-date"
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              onFocus={scrollInputIntoView}
              required
              className={`${CONTROL_INPUT_CLASSES} ksl-num`}
            />
          </div>
        </div>

        <ExpensePayerEditor
          participants={participants}
          currentUserId={currentUserId}
          totalPaise={parsedTotal.paise}
          amountText={amountText}
          payerAmounts={payerAmounts}
          setPayerAmounts={setPayerAmounts}
          setAutoSyncSinglePayer={setAutoSyncSinglePayer}
        />

        <ExpenseSplitEditor
          participants={participants}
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
        />
      </form>
    </SheetModal>
  );
}
