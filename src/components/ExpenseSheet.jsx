import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Percent,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import Avatar from './Avatar';
import {
  Badge,
  CONTROL_INPUT_CLASSES,
  SheetModal,
  getButtonClasses,
} from './ui';
import {
  MAX_EXPENSE_PAISE,
  bpsToPercentString,
  formatPaise,
  paiseToInputString,
  parsePercentToBps,
  parseRupeesToPaise,
  splitByItemsPaise,
  splitCustomPaise,
  splitEquallyPaise,
  splitPercentagePaise,
  sumPaise,
  validateRupeesInput,
} from '../lib/money';
import {
  MAX_EXPENSE_TITLE_LENGTH,
  formatEventError,
  todayIsoDateIndia,
} from '../lib/eventHelpers';
import { supabase } from '../lib/supabase';

function scrollInputIntoView(e) {
  const el = e.currentTarget;
  setTimeout(() => {
    try {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch {
      // Ignore in non-DOM test envs
    }
  }, 150);
}

const SPLIT_MODES = [
  { id: 'equal', label: 'Equal' },
  { id: 'custom', label: 'Exact amounts' },
  { id: 'percentage', label: 'Percentage' },
  { id: 'by_item', label: 'By item' },
];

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

  // Integer sum of valid payer inputs + any parse errors per payer
  const payerAnalysis = useMemo(() => {
    const validEntries = [];
    const invalidIds = new Set();

    for (const userId of selectedPayerIds) {
      const raw = String(payerAmounts[userId] || '').trim();
      if (!raw) {
        invalidIds.add(userId);
        continue;
      }
      const res = validateRupeesInput(raw, {
        allowZero: false,
        maxPaise: MAX_EXPENSE_PAISE,
      });
      if (res.paise === null) {
        invalidIds.add(userId);
      } else {
        validEntries.push({ user_id: userId, paid_paise: res.paise });
      }
    }

    const totalAssignedPaise = sumPaise(validEntries.map((e) => e.paid_paise));
    const remainingPaise =
      parsedTotal.paise !== null ? parsedTotal.paise - totalAssignedPaise : null;

    return {
      validEntries,
      invalidIds,
      totalAssignedPaise,
      remainingPaise,
    };
  }, [selectedPayerIds, payerAmounts, parsedTotal.paise]);

  // Equal split preview using integer splitEquallyPaise
  const equalPreview = useMemo(() => {
    if (parsedTotal.paise === null || splitUserIds.length === 0) {
      return null;
    }
    try {
      const shares = splitEquallyPaise(parsedTotal.paise, splitUserIds);
      const minShare = shares[shares.length - 1].share_paise;
      const maxShare = shares[0].share_paise;
      const shareMap = Object.fromEntries(
        shares.map((s) => [s.user_id, s.share_paise])
      );
      return { minShare, maxShare, shareMap };
    } catch {
      return null;
    }
  }, [parsedTotal.paise, splitUserIds]);

  // Custom split live analysis
  const customAnalysis = useMemo(() => {
    const entries = [];
    const invalidIds = new Set();

    for (const p of participants) {
      const raw = String(customTexts[p.user_id] ?? '').trim();
      if (!raw) {
        entries.push({ user_id: p.user_id, share_paise: 0 });
        continue;
      }
      const res = validateRupeesInput(raw, {
        allowZero: true,
        maxPaise: MAX_EXPENSE_PAISE,
      });
      if (res.paise === null) {
        invalidIds.add(p.user_id);
      } else {
        entries.push({ user_id: p.user_id, share_paise: res.paise });
      }
    }

    const totalCustomPaise = sumPaise(entries.map((e) => e.share_paise));
    const remainingPaise =
      parsedTotal.paise !== null ? parsedTotal.paise - totalCustomPaise : null;

    return { entries, invalidIds, totalCustomPaise, remainingPaise };
  }, [participants, customTexts, parsedTotal.paise]);

  // Percentage split live analysis & rupee preview
  const percentAnalysis = useMemo(() => {
    const entries = [];
    const invalidIds = new Set();
    let totalBps = 0;

    for (const p of participants) {
      const raw = String(percentTexts[p.user_id] ?? '').trim();
      if (!raw) {
        entries.push({ user_id: p.user_id, bps: 0 });
        continue;
      }
      try {
        const bps = parsePercentToBps(raw);
        totalBps += bps;
        entries.push({ user_id: p.user_id, bps });
      } catch {
        invalidIds.add(p.user_id);
      }
    }

    const remainingBps = 10000 - totalBps;
    let previewMap = null;
    if (
      parsedTotal.paise !== null &&
      remainingBps === 0 &&
      invalidIds.size === 0 &&
      entries.length > 0
    ) {
      try {
        const shares = splitPercentagePaise(parsedTotal.paise, entries);
        previewMap = Object.fromEntries(shares.map((s) => [s.user_id, s.share_paise]));
      } catch {
        previewMap = null;
      }
    }

    return { entries, invalidIds, totalBps, remainingBps, previewMap };
  }, [participants, percentTexts, parsedTotal.paise]);

  // By-item live analysis & per-person total preview
  const itemAnalysis = useMemo(() => {
    const validItems = [];
    let hasInvalid = false;

    for (const row of itemRows) {
      const name = row.name.trim();
      const raw = row.amountText.trim();
      const parsed = raw
        ? validateRupeesInput(raw, { allowZero: false, maxPaise: MAX_EXPENSE_PAISE })
        : { paise: null };

      if (!name || parsed.paise === null || row.assignedUserIds.length === 0) {
        hasInvalid = true;
      } else {
        validItems.push({
          name,
          amount_paise: parsed.paise,
          assigned_user_ids: row.assignedUserIds,
        });
      }
    }

    let validSumPaise = 0;
    for (const row of itemRows) {
      const parsed = row.amountText.trim()
        ? validateRupeesInput(row.amountText, { allowZero: false, maxPaise: MAX_EXPENSE_PAISE })
        : { paise: null };
      if (parsed.paise !== null) {
        validSumPaise += parsed.paise;
      }
    }

    const remainingPaise =
      parsedTotal.paise !== null ? parsedTotal.paise - validSumPaise : null;

    let previewShares = null;
    if (
      !hasInvalid &&
      validItems.length > 0 &&
      parsedTotal.paise !== null &&
      remainingPaise === 0
    ) {
      try {
        previewShares = splitByItemsPaise(parsedTotal.paise, validItems);
      } catch {
        previewShares = null;
      }
    }

    return {
      validItems,
      hasInvalid,
      validSumPaise,
      remainingPaise,
      previewShares,
    };
  }, [itemRows, parsedTotal.paise]);

  if (!open) return null;

  function handleAmountChange(nextVal) {
    setAmountText(nextVal);
    if (autoSyncSinglePayer && selectedPayerIds.length === 1) {
      const onlyPayer = selectedPayerIds[0];
      setPayerAmounts({ [onlyPayer]: nextVal });
    }
  }

  function handleTogglePayer(userId) {
    setPayerAmounts((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, userId)) {
        delete next[userId];
        if (Object.keys(next).length === 1) {
          setAutoSyncSinglePayer(false);
        }
      } else {
        const countBefore = Object.keys(next).length;
        if (countBefore === 0 && parsedTotal.paise !== null) {
          next[userId] = amountText;
          setAutoSyncSinglePayer(true);
        } else {
          if (
            parsedTotal.paise !== null &&
            payerAnalysis.remainingPaise !== null &&
            payerAnalysis.remainingPaise > 0
          ) {
            next[userId] = paiseToInputString(payerAnalysis.remainingPaise);
          } else {
            next[userId] = '';
          }
          setAutoSyncSinglePayer(false);
        }
      }
      return next;
    });
  }

  function handlePayerInputChange(userId, val) {
    if (selectedPayerIds.length > 1 || val !== amountText) {
      setAutoSyncSinglePayer(false);
    }
    setPayerAmounts((prev) => ({ ...prev, [userId]: val }));
  }

  function handleFillRemainingPayer(userId) {
    if (parsedTotal.paise === null) return;
    let othersSum = 0;
    for (const id of selectedPayerIds) {
      if (id === userId) continue;
      const res = validateRupeesInput(String(payerAmounts[id] || ''), {
        allowZero: false,
        maxPaise: MAX_EXPENSE_PAISE,
      });
      if (res.paise !== null) {
        othersSum += res.paise;
      }
    }
    const targetPaise = parsedTotal.paise - othersSum;
    if (targetPaise > 0) {
      setAutoSyncSinglePayer(selectedPayerIds.length === 1);
      setPayerAmounts((prev) => ({
        ...prev,
        [userId]: paiseToInputString(targetPaise),
      }));
    }
  }

  function handleSplitPayersEvenly() {
    if (parsedTotal.paise === null || selectedPayerIds.length === 0) return;
    const shares = splitEquallyPaise(parsedTotal.paise, selectedPayerIds);
    const next = {};
    for (const s of shares) {
      next[s.user_id] = paiseToInputString(s.share_paise);
    }
    setAutoSyncSinglePayer(false);
    setPayerAmounts(next);
  }

  function handleToggleSplitUser(userId) {
    setSplitUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  function handleFillCustomEvenly() {
    if (parsedTotal.paise === null || participants.length === 0) return;
    const shares = splitEquallyPaise(
      parsedTotal.paise,
      participants.map((p) => p.user_id)
    );
    const next = {};
    for (const s of shares) {
      next[s.user_id] = paiseToInputString(s.share_paise);
    }
    setCustomTexts(next);
  }

  function handleFillRemainingCustom(userId) {
    if (parsedTotal.paise === null) return;
    let others = 0;
    for (const p of participants) {
      if (p.user_id === userId) continue;
      const res = validateRupeesInput(String(customTexts[p.user_id] || ''), {
        allowZero: true,
        maxPaise: MAX_EXPENSE_PAISE,
      });
      if (res.paise !== null) others += res.paise;
    }
    const target = parsedTotal.paise - others;
    if (target >= 0) {
      setCustomTexts((prev) => ({
        ...prev,
        [userId]: paiseToInputString(target),
      }));
    }
  }

  function handleFillPercentEvenly() {
    if (participants.length === 0) return;
    const shares = splitEquallyPaise(
      10000,
      participants.map((p) => p.user_id)
    );
    const next = {};
    for (const s of shares) {
      next[s.user_id] = bpsToPercentString(s.share_paise);
    }
    setPercentTexts(next);
  }

  function handleAddItemRow(isExtras = false) {
    const allIds = participants.map((p) => p.user_id);
    const defaultAmt =
      isExtras && itemAnalysis.remainingPaise !== null && itemAnalysis.remainingPaise > 0
        ? paiseToInputString(itemAnalysis.remainingPaise)
        : '';

    setItemRows((prev) => [
      ...prev,
      {
        key: nextItemKey(),
        name: isExtras ? 'Extras (tax/tip)' : '',
        amountText: defaultAmt,
        assignedUserIds: allIds,
      },
    ]);
  }

  function handleUpdateItemRow(key, patch) {
    setItemRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  function handleToggleItemAssignee(key, userId) {
    setItemRows((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        const exists = row.assignedUserIds.includes(userId);
        return {
          ...row,
          assignedUserIds: exists
            ? row.assignedUserIds.filter((id) => id !== userId)
            : [...row.assignedUserIds, userId],
        };
      })
    );
  }

  function handleRemoveItemRow(key) {
    setItemRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.key !== key)));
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

    if (selectedPayerIds.length === 0) {
      setFormError({ message: 'Pick at least one person who paid.', code: 'PAYER_REQ' });
      return;
    }

    const payersPayload = [];
    for (const userId of selectedPayerIds) {
      const person = participants.find((p) => p.user_id === userId);
      const label = person?.display_name || 'that payer';
      let paidPaise;
      try {
        paidPaise = parseRupeesToPaise(String(payerAmounts[userId] || ''), {
          allowZero: false,
          maxPaise: MAX_EXPENSE_PAISE,
        });
      } catch (err) {
        setFormError({
          message: `Check the amount paid by ${label}: ${err?.message || 'invalid amount'}`,
          code: 'PAYER_AMT',
        });
        return;
      }
      payersPayload.push({ user_id: userId, paid_paise: paidPaise });
    }

    const paidTotal = sumPaise(payersPayload.map((p) => p.paid_paise));
    if (paidTotal !== amountPaise) {
      const diff = amountPaise - paidTotal;
      setFormError({
        message:
          diff > 0
            ? `Paid amounts are short by ${formatPaise(diff)}. Adjust "Who paid?" to match ${formatPaise(amountPaise)}.`
            : `Paid amounts exceed the total by ${formatPaise(-diff)}. Adjust "Who paid?" to match ${formatPaise(amountPaise)}.`,
        code: 'PAYER_SUM',
      });
      return;
    }

    // Build and strictly validate split payload with pure BigInt/integer helpers
    let splitDataPayload = {};
    let equalIdsForRpc = null;

    if (splitType === 'equal') {
      if (splitUserIds.length === 0) {
        setFormError({
          message: 'Pick at least one person to split this expense equally among.',
          code: 'SPLIT_REQ',
        });
        return;
      }
      try {
        splitEquallyPaise(amountPaise, splitUserIds);
      } catch (err) {
        setFormError({ message: err?.message || 'Invalid equal split.', code: 'SPLIT_BAD' });
        return;
      }
      equalIdsForRpc = splitUserIds;
      splitDataPayload = { user_ids: splitUserIds };
    } else if (splitType === 'custom') {
      const shares = [];
      for (const p of participants) {
        const raw = String(customTexts[p.user_id] ?? '').trim();
        let sharePaise = 0;
        if (raw) {
          try {
            sharePaise = parseRupeesToPaise(raw, {
              allowZero: true,
              maxPaise: MAX_EXPENSE_PAISE,
            });
          } catch (err) {
            setFormError({
              message: `Check ${p.display_name}'s custom amount: ${err?.message || 'invalid amount'}`,
              code: 'CUSTOM_BAD',
            });
            return;
          }
        }
        shares.push({ user_id: p.user_id, share_paise: sharePaise });
      }
      try {
        splitCustomPaise(amountPaise, shares);
      } catch (err) {
        setFormError({
          message: err?.message || 'Custom amounts must match the expense total.',
          code: 'CUSTOM_SUM',
        });
        return;
      }
      splitDataPayload = { shares };
    } else if (splitType === 'percentage') {
      const percentages = [];
      for (const p of participants) {
        const raw = String(percentTexts[p.user_id] ?? '').trim();
        let bps = 0;
        if (raw) {
          try {
            bps = parsePercentToBps(raw);
          } catch (err) {
            setFormError({
              message: `Check ${p.display_name}'s percentage: ${err?.message || 'invalid %'}`,
              code: 'PCT_BAD',
            });
            return;
          }
        }
        percentages.push({ user_id: p.user_id, bps });
      }
      try {
        splitPercentagePaise(amountPaise, percentages);
      } catch (err) {
        setFormError({
          message: err?.message || 'Percentages must add up to 100%.',
          code: 'PCT_SUM',
        });
        return;
      }
      splitDataPayload = { percentages };
    } else if (splitType === 'by_item') {
      if (itemRows.length === 0) {
        setFormError({ message: 'Add at least one item.', code: 'ITEM_REQ' });
        return;
      }
      const items = [];
      for (let idx = 0; idx < itemRows.length; idx += 1) {
        const row = itemRows[idx];
        const itemName = row.name.trim();
        if (!itemName || itemName.length > 80) {
          setFormError({
            message: `Item ${idx + 1} needs a name (1–80 characters).`,
            code: 'ITEM_NAME',
          });
          return;
        }
        let itemPaise;
        try {
          itemPaise = parseRupeesToPaise(row.amountText, {
            allowZero: false,
            maxPaise: MAX_EXPENSE_PAISE,
          });
        } catch (err) {
          setFormError({
            message: `Check "${itemName}" amount: ${err?.message || 'invalid amount'}`,
            code: 'ITEM_AMT',
          });
          return;
        }
        if (!row.assignedUserIds || row.assignedUserIds.length === 0) {
          setFormError({
            message: `Pick at least one person who shared "${itemName}".`,
            code: 'ITEM_USERS',
          });
          return;
        }
        items.push({
          name: itemName,
          amount_paise: itemPaise,
          assigned_user_ids: row.assignedUserIds,
        });
      }
      try {
        splitByItemsPaise(amountPaise, items);
      } catch (err) {
        setFormError({
          message: err?.message || 'Items must add up exactly to the expense total.',
          code: 'ITEM_SUM',
        });
        return;
      }
      splitDataPayload = { items };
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
            p_payers: payersPayload,
            p_split_user_ids: equalIdsForRpc,
            p_split_type: splitType,
            p_split_data: splitDataPayload,
          })
        : await supabase.rpc('create_expense', {
            p_event_id: eventId,
            p_title: trimmedTitle,
            p_amount_paise: amountPaise,
            p_expense_date: expenseDate,
            p_payers: payersPayload,
            p_split_user_ids: equalIdsForRpc,
            p_split_type: splitType,
            p_split_data: splitDataPayload,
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
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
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
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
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
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-3.5 flex items-start gap-2.5 text-sm text-[var(--ksl-danger-text)]"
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
              className="text-sm font-bold text-[var(--ksl-text)]"
            >
              Expense / bill name
            </label>
            <span className="text-xs text-[var(--ksl-text-subtle)] ksl-num">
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
              className="block text-sm font-bold text-[var(--ksl-text)]"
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
              <p className="text-xs font-bold text-[var(--ksl-teal-text)] ksl-num">
                Total: {formatPaise(parsedTotal.paise)}
              </p>
            ) : (
              <p className="text-xs text-[var(--ksl-text-subtle)] ksl-num">
                Up to 2 decimals, max ₹10,00,000
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="expense-date"
              className="block text-sm font-bold text-[var(--ksl-text)]"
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

        {/* Paid by */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--ksl-text)]">Who paid?</h3>
              <p className="text-xs text-[var(--ksl-text-muted)]">
                Tap everyone who paid. If multiple paid, enter each person&apos;s amount.
              </p>
            </div>

            {parsedTotal.paise !== null ? (
              <Badge
                variant={
                  payerAnalysis.remainingPaise === 0 &&
                  payerAnalysis.invalidIds.size === 0 &&
                  selectedPayerIds.length > 0
                    ? 'teal'
                    : payerAnalysis.remainingPaise !== null &&
                        payerAnalysis.remainingPaise < 0
                      ? 'danger'
                      : 'warn'
                }
                icon={
                  payerAnalysis.remainingPaise === 0 &&
                  payerAnalysis.invalidIds.size === 0 &&
                  selectedPayerIds.length > 0
                    ? CheckCircle2
                    : null
                }
                className="ksl-num"
              >
                <span aria-live="polite">
                  {payerAnalysis.remainingPaise === 0 &&
                  payerAnalysis.invalidIds.size === 0 &&
                  selectedPayerIds.length > 0
                    ? 'Matches total'
                    : payerAnalysis.remainingPaise !== null &&
                        payerAnalysis.remainingPaise < 0
                      ? `Over by ${formatPaise(-payerAnalysis.remainingPaise)}`
                      : `Remaining: ${formatPaise(
                          payerAnalysis.remainingPaise !== null
                            ? payerAnalysis.remainingPaise
                            : parsedTotal.paise
                        )}`}
                </span>
              </Badge>
            ) : null}
          </div>

          {selectedPayerIds.length >= 2 ? (
            <div className="rounded-2xl bg-[var(--ksl-warn-soft)] border border-[var(--ksl-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--ksl-warn-text)] ksl-num">
                {selectedPayerIds.length} people paid &mdash; enter how much each person paid below
                {parsedTotal.paise !== null
                  ? ` (total ${formatPaise(parsedTotal.paise)})`
                  : ''}
                .
              </p>
              {parsedTotal.paise !== null ? (
                <button
                  type="button"
                  onClick={handleSplitPayersEvenly}
                  className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  Split paid evenly
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            {participants.map((person) => {
              const isSelected = Object.prototype.hasOwnProperty.call(
                payerAmounts,
                person.user_id
              );
              const val = payerAmounts[person.user_id] ?? '';
              const isMe = person.user_id === currentUserId;
              const canFillRest =
                isSelected &&
                parsedTotal.paise !== null &&
                payerAnalysis.remainingPaise !== null &&
                payerAnalysis.remainingPaise > 0;

              return (
                <div
                  key={person.user_id}
                  className={`rounded-2xl border p-3 transition-colors ${
                    isSelected
                      ? 'bg-[var(--ksl-saffron-soft)]/55 border-[var(--ksl-saffron)]'
                      : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePayer(person.user_id)}
                      className="min-h-[44px] flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[var(--ksl-saffron)] border-[var(--ksl-saffron)] text-white'
                            : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="w-4 h-4" />
                      </span>
                      <Avatar
                        src={person.avatar_url}
                        name={person.display_name}
                        sizeClass="w-9 h-9 text-xs"
                      />
                      <span className="font-bold text-sm text-[var(--ksl-text)] truncate">
                        {person.display_name}
                        {isMe ? ' (You)' : ''}
                      </span>
                    </button>

                    {isSelected ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="relative w-32">
                          <span
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--ksl-text-muted)]"
                            aria-hidden="true"
                          >
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Amount paid by ${person.display_name}`}
                            value={val}
                            onChange={(e) =>
                              handlePayerInputChange(person.user_id, e.target.value)
                            }
                            onFocus={scrollInputIntoView}
                            placeholder="0"
                            className={`${CONTROL_INPUT_CLASSES} pl-7 pr-2.5 font-bold ksl-num`}
                          />
                        </div>

                        {canFillRest ? (
                          <button
                            type="button"
                            onClick={() => handleFillRemainingPayer(person.user_id)}
                            className={getButtonClasses({
                              variant: 'secondary',
                              size: 'sm',
                              className: 'text-[var(--ksl-saffron-text)] whitespace-nowrap',
                            })}
                          >
                            Fill rest
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* How should it split? (4 Split Modes) */}
        <div className="space-y-3 pt-3 border-t border-[var(--ksl-border)]">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-[var(--ksl-text)]">How should this split?</h3>
            <p className="text-xs text-[var(--ksl-text-muted)]">
              Choose equal split, exact rupee amounts, percentages, or bill items.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Split mode"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            {SPLIT_MODES.map((mode) => {
              const active = splitType === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSplitType(mode.id)}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--ksl-saffron)] border-[var(--ksl-saffron)] text-white shadow-ksl-sm'
                      : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-[var(--ksl-text)] hover:bg-[var(--ksl-surface-subtle)]'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          {/* MODE 1: EQUAL */}
          {splitType === 'equal' ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--ksl-text)] ksl-num">
                    Divide equally among ({splitUserIds.length}/{participants.length})
                  </p>
                  {equalPreview ? (
                    <p className="text-xs font-bold text-[var(--ksl-teal-text)] ksl-num">
                      {equalPreview.minShare === equalPreview.maxShare
                        ? `${formatPaise(equalPreview.minShare)} each`
                        : `${formatPaise(equalPreview.minShare)} – ${formatPaise(equalPreview.maxShare)} each (exact paise split)`}
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--ksl-text-subtle)]">
                      Select who shares this bill
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSplitUserIds(participants.map((p) => p.user_id))}
                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitUserIds([])}
                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {participants.map((person) => {
                  const checked = splitUserIds.includes(person.user_id);
                  const sharePaise = equalPreview?.shareMap?.[person.user_id];
                  const isMe = person.user_id === currentUserId;

                  return (
                    <button
                      key={person.user_id}
                      type="button"
                      onClick={() => handleToggleSplitUser(person.user_id)}
                      className={`min-h-[52px] px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[var(--ksl-saffron-soft)]/55 border-[var(--ksl-saffron)]'
                          : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] opacity-85'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[var(--ksl-saffron)] border-[var(--ksl-saffron)] text-white'
                              : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Check className="w-4 h-4" />
                        </span>
                        <span className="font-semibold text-sm text-[var(--ksl-text)] truncate">
                          {person.display_name}
                          {isMe ? ' (You)' : ''}
                        </span>
                      </span>

                      {checked && sharePaise !== undefined ? (
                        <span className="text-xs font-extrabold text-[var(--ksl-saffron-text)] shrink-0 ksl-num">
                          {formatPaise(sharePaise)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* MODE 2: EXACT AMOUNTS (CUSTOM) */}
          {splitType === 'custom' ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[var(--ksl-text)]">
                    Enter exact ₹ per person
                  </span>
                  {parsedTotal.paise !== null ? (
                    <Badge
                      variant={
                        customAnalysis.remainingPaise === 0 &&
                        customAnalysis.invalidIds.size === 0
                          ? 'teal'
                          : customAnalysis.remainingPaise !== null &&
                              customAnalysis.remainingPaise < 0
                            ? 'danger'
                            : 'warn'
                      }
                      icon={
                        customAnalysis.remainingPaise === 0 &&
                        customAnalysis.invalidIds.size === 0
                          ? CheckCircle2
                          : null
                      }
                      className="ksl-num"
                    >
                      <span aria-live="polite">
                        {customAnalysis.remainingPaise === 0 &&
                        customAnalysis.invalidIds.size === 0
                          ? 'Matches total'
                          : customAnalysis.remainingPaise !== null &&
                              customAnalysis.remainingPaise < 0
                            ? `Over by ${formatPaise(-customAnalysis.remainingPaise)}`
                            : `Remaining: ${formatPaise(
                                customAnalysis.remainingPaise !== null
                                  ? customAnalysis.remainingPaise
                                  : parsedTotal.paise
                              )}`}
                      </span>
                    </Badge>
                  ) : null}
                </div>

                {parsedTotal.paise !== null ? (
                  <button
                    type="button"
                    onClick={handleFillCustomEvenly}
                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    Fill evenly
                  </button>
                ) : null}
              </div>

              <div className="space-y-2">
                {participants.map((person) => {
                  const isMe = person.user_id === currentUserId;
                  const val = customTexts[person.user_id] ?? '';
                  const canFill =
                    parsedTotal.paise !== null &&
                    customAnalysis.remainingPaise !== null &&
                    customAnalysis.remainingPaise > 0;

                  return (
                    <div
                      key={person.user_id}
                      className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={person.avatar_url}
                          name={person.display_name}
                          sizeClass="w-9 h-9 text-xs"
                        />
                        <span className="font-bold text-sm text-[var(--ksl-text)] truncate">
                          {person.display_name}
                          {isMe ? ' (You)' : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="relative w-32">
                          <span
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--ksl-text-muted)]"
                            aria-hidden="true"
                          >
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Exact share for ${person.display_name}`}
                            value={val}
                            onChange={(e) =>
                              setCustomTexts((prev) => ({
                                ...prev,
                                [person.user_id]: e.target.value,
                              }))
                            }
                            onFocus={scrollInputIntoView}
                            placeholder="0"
                            className={`${CONTROL_INPUT_CLASSES} pl-7 pr-2.5 font-bold ksl-num`}
                          />
                        </div>

                        {canFill ? (
                          <button
                            type="button"
                            onClick={() => handleFillRemainingCustom(person.user_id)}
                            className={getButtonClasses({
                              variant: 'secondary',
                              size: 'sm',
                              className: 'text-[var(--ksl-saffron-text)] whitespace-nowrap',
                            })}
                          >
                            Fill rest
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* MODE 3: PERCENTAGE */}
          {splitType === 'percentage' ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[var(--ksl-text)]">
                    Enter % per person (up to 2 decimals)
                  </span>
                  <Badge
                    variant={
                      percentAnalysis.remainingBps === 0 &&
                      percentAnalysis.invalidIds.size === 0
                        ? 'teal'
                        : percentAnalysis.remainingBps < 0
                          ? 'danger'
                          : 'warn'
                    }
                    icon={
                      percentAnalysis.remainingBps === 0 &&
                      percentAnalysis.invalidIds.size === 0
                        ? CheckCircle2
                        : null
                    }
                    className="ksl-num"
                  >
                    <span aria-live="polite">
                      {percentAnalysis.remainingBps === 0 &&
                      percentAnalysis.invalidIds.size === 0
                        ? 'Total: 100%'
                        : percentAnalysis.remainingBps < 0
                          ? `Over by ${
                              percentAnalysis.remainingBps < -10000
                                ? `${(Math.abs(percentAnalysis.remainingBps) / 100).toFixed(2)}%`
                                : `${bpsToPercentString(-percentAnalysis.remainingBps)}%`
                            }`
                          : `Remaining: ${bpsToPercentString(percentAnalysis.remainingBps)}%`}
                    </span>
                  </Badge>
                </div>

                <button
                  type="button"
                  onClick={handleFillPercentEvenly}
                  className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  Split 100% evenly
                </button>
              </div>

              <div className="space-y-2">
                {participants.map((person) => {
                  const isMe = person.user_id === currentUserId;
                  const val = percentTexts[person.user_id] ?? '';
                  const computedPaise = percentAnalysis.previewMap?.[person.user_id];

                  return (
                    <div
                      key={person.user_id}
                      className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={person.avatar_url}
                          name={person.display_name}
                          sizeClass="w-9 h-9 text-xs"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[var(--ksl-text)] truncate">
                            {person.display_name}
                            {isMe ? ' (You)' : ''}
                          </p>
                          {computedPaise !== undefined ? (
                            <p className="text-xs font-bold text-[var(--ksl-teal-text)] ksl-num">
                              Share: {formatPaise(computedPaise)}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="relative w-32">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Percentage for ${person.display_name}`}
                            value={val}
                            onChange={(e) =>
                              setPercentTexts((prev) => ({
                                ...prev,
                                [person.user_id]: e.target.value,
                              }))
                            }
                            onFocus={scrollInputIntoView}
                            placeholder="0"
                            className={`${CONTROL_INPUT_CLASSES} pr-8 font-bold ksl-num`}
                          />
                          <Percent
                            className="w-4 h-4 text-[var(--ksl-text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* MODE 4: BY ITEM */}
          {splitType === 'by_item' ? (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[var(--ksl-text)] ksl-num">
                    Items ({itemRows.length})
                  </span>
                  {parsedTotal.paise !== null ? (
                    <Badge
                      variant={
                        itemAnalysis.remainingPaise === 0 && !itemAnalysis.hasInvalid
                          ? 'teal'
                          : itemAnalysis.remainingPaise !== null &&
                              itemAnalysis.remainingPaise < 0
                            ? 'danger'
                            : 'warn'
                      }
                      icon={
                        itemAnalysis.remainingPaise === 0 && !itemAnalysis.hasInvalid
                          ? CheckCircle2
                          : null
                      }
                      className="ksl-num"
                    >
                      <span aria-live="polite">
                        {itemAnalysis.remainingPaise === 0 && !itemAnalysis.hasInvalid
                          ? 'Items match total'
                          : itemAnalysis.remainingPaise !== null &&
                              itemAnalysis.remainingPaise < 0
                            ? `Over by ${formatPaise(-itemAnalysis.remainingPaise)}`
                            : `Remaining: ${formatPaise(
                                itemAnalysis.remainingPaise !== null
                                  ? itemAnalysis.remainingPaise
                                  : parsedTotal.paise
                              )}`}
                      </span>
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddItemRow(false)}
                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Add item</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddItemRow(true)}
                    className={getButtonClasses({ variant: 'soft', size: 'sm' })}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>+ Extras (tax/tip)</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {itemRows.map((row, idx) => (
                  <div
                    key={row.key}
                    className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] p-3.5 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 min-w-0">
                        <input
                          type="text"
                          maxLength={80}
                          aria-label={`Item ${idx + 1} name`}
                          value={row.name}
                          onChange={(e) =>
                            handleUpdateItemRow(row.key, { name: e.target.value })
                          }
                          onFocus={scrollInputIntoView}
                          placeholder="Item (e.g. Dosa, Tax)"
                          className={`sm:col-span-2 ${CONTROL_INPUT_CLASSES}`}
                        />

                        <div className="relative">
                          <span
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--ksl-text-muted)]"
                            aria-hidden="true"
                          >
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Item ${idx + 1} amount`}
                            value={row.amountText}
                            onChange={(e) =>
                              handleUpdateItemRow(row.key, { amountText: e.target.value })
                            }
                            onFocus={scrollInputIntoView}
                            placeholder="0"
                            className={`${CONTROL_INPUT_CLASSES} pl-7 pr-2.5 font-bold ksl-num`}
                          />
                        </div>
                      </div>

                      {itemRows.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(row.key)}
                          aria-label={`Remove item ${idx + 1}`}
                          className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--ksl-danger-border)] bg-[var(--ksl-danger-soft)] hover:opacity-90 text-[var(--ksl-danger-text)] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-subtle)] inline-flex items-center gap-1 ksl-num">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          <span>Shared by ({row.assignedUserIds.length})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateItemRow(row.key, {
                              assignedUserIds: participants.map((p) => p.user_id),
                            })
                          }
                          className="min-h-[44px] px-2.5 text-xs font-bold text-[var(--ksl-saffron-text)] hover:underline cursor-pointer"
                        >
                          Select all
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {participants.map((person) => {
                          const selected = row.assignedUserIds.includes(person.user_id);
                          return (
                            <button
                              key={person.user_id}
                              type="button"
                              onClick={() => handleToggleItemAssignee(row.key, person.user_id)}
                              className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[var(--ksl-saffron-soft)]/70 border-[var(--ksl-saffron)] text-[var(--ksl-text)]'
                                  : 'bg-[var(--ksl-surface-subtle)] border-[var(--ksl-border)] text-[var(--ksl-text-muted)]'
                              }`}
                            >
                              <Check
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  selected ? 'text-[var(--ksl-saffron-text)]' : 'opacity-25'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate max-w-[140px]">
                                {person.display_name}
                                {person.user_id === currentUserId ? ' (You)' : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {itemAnalysis.previewShares ? (
                <div className="rounded-2xl bg-[var(--ksl-teal-soft)] border border-[var(--ksl-border)] p-3.5 space-y-1.5">
                  <p className="text-xs font-extrabold text-[var(--ksl-teal-text)] inline-flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Per-person total from items</span>
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-[var(--ksl-text)] ksl-num">
                    {itemAnalysis.previewShares.map((s) => {
                      const person = participants.find((p) => p.user_id === s.user_id);
                      return (
                        <span key={s.user_id}>
                          {person?.display_name || 'Member'}: {formatPaise(s.share_paise)}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </form>
    </SheetModal>
  );
}
