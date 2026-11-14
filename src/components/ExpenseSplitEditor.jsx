import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Info,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import { Badge, CONTROL_INPUT_CLASSES, ThinButton, getButtonClasses } from './ui';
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

export const SPLIT_MODES = [
  { id: 'equal', label: 'Equal' },
  { id: 'custom', label: 'Exact amounts' },
  { id: 'percentage', label: 'Percentage' },
  { id: 'by_item', label: 'By item' },
];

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

export function validateAndBuildSplitPayload({
  splitType,
  amountPaise,
  participants,
  splitUserIds,
  customTexts,
  percentTexts,
  itemRows,
}) {
  if (splitType === 'equal') {
    if (!splitUserIds || splitUserIds.length === 0) {
      return {
        error: {
          message: 'Pick at least one person to split this expense equally among.',
          code: 'SPLIT_REQ',
        },
      };
    }
    try {
      splitEquallyPaise(amountPaise, splitUserIds);
    } catch (err) {
      return {
        error: { message: err?.message || 'Invalid equal split.', code: 'SPLIT_BAD' },
      };
    }
    return {
      equalIdsForRpc: splitUserIds,
      splitDataPayload: { user_ids: splitUserIds },
    };
  }

  if (splitType === 'custom') {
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
          return {
            error: {
              message: `Check ${p.display_name}'s custom amount: ${err?.message || 'invalid amount'}`,
              code: 'CUSTOM_BAD',
            },
          };
        }
      }
      shares.push({ user_id: p.user_id, share_paise: sharePaise });
    }
    try {
      splitCustomPaise(amountPaise, shares);
    } catch (err) {
      return {
        error: {
          message: err?.message || 'Custom amounts must match the expense total.',
          code: 'CUSTOM_SUM',
        },
      };
    }
    return {
      equalIdsForRpc: null,
      splitDataPayload: { shares },
    };
  }

  if (splitType === 'percentage') {
    const percentages = [];
    for (const p of participants) {
      const raw = String(percentTexts[p.user_id] ?? '').trim();
      let bps = 0;
      if (raw) {
        try {
          bps = parsePercentToBps(raw);
        } catch (err) {
          return {
            error: {
              message: `Check ${p.display_name}'s percentage: ${err?.message || 'invalid %'}`,
              code: 'PCT_BAD',
            },
          };
        }
      }
      percentages.push({ user_id: p.user_id, bps });
    }
    try {
      splitPercentagePaise(amountPaise, percentages);
    } catch (err) {
      return {
        error: {
          message: err?.message || 'Percentages must add up to 100%.',
          code: 'PCT_SUM',
        },
      };
    }
    return {
      equalIdsForRpc: null,
      splitDataPayload: { percentages },
    };
  }

  if (splitType === 'by_item') {
    if (!itemRows || itemRows.length === 0) {
      return { error: { message: 'Add at least one item.', code: 'ITEM_REQ' } };
    }
    const items = [];
    for (let idx = 0; idx < itemRows.length; idx += 1) {
      const row = itemRows[idx];
      const itemName = row.name.trim();
      if (!itemName || itemName.length > 80) {
        return {
          error: {
            message: `Item ${idx + 1} needs a name (1–80 characters).`,
            code: 'ITEM_NAME',
          },
        };
      }
      let itemPaise;
      try {
        const basePaise = parseRupeesToPaise(row.amountText, {
          allowZero: false,
          maxPaise: MAX_EXPENSE_PAISE,
        });
        const taxPaise = row.taxText?.trim()
          ? parseRupeesToPaise(row.taxText, {
              allowZero: true,
              maxPaise: MAX_EXPENSE_PAISE,
            })
          : 0n;
        itemPaise = basePaise + taxPaise;
      } catch (err) {
        return {
          error: {
            message: `Check "${itemName}" amount: ${err?.message || 'invalid amount'}`,
            code: 'ITEM_AMT',
          },
        };
      }
      if (!row.assignedUserIds || row.assignedUserIds.length === 0) {
        return {
          error: {
            message: `Pick at least one person who shared "${itemName}".`,
            code: 'ITEM_USERS',
          },
        };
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
      return {
        error: {
          message: err?.message || 'Items must add up exactly to the expense total.',
          code: 'ITEM_SUM',
        },
      };
    }
    return {
      equalIdsForRpc: null,
      splitDataPayload: { items },
    };
  }

  return { error: { message: 'Unsupported split type.', code: 'SPLIT_MODE' } };
}

export default function ExpenseSplitEditor({
  participants,
  currentUserId,
  totalPaise,
  splitType,
  setSplitType,
  splitUserIds,
  setSplitUserIds,
  customTexts,
  setCustomTexts,
  percentTexts,
  setPercentTexts,
  itemRows,
  setItemRows,
  nextItemKey,
  heading = 'How should this split?',
  subtitle = 'Choose equal split, exact rupee amounts, percentages, or bill items.',
}) {
  const [showItemGuide, setShowItemGuide] = useState(false);
  const [showTaxColumn, setShowTaxColumn] = useState(() =>
    itemRows.some((r) => Boolean(r.taxText && r.taxText.trim()))
  );
  const equalPreview = useMemo(() => {
    if (totalPaise === null || splitUserIds.length === 0) {
      return null;
    }
    try {
      const shares = splitEquallyPaise(totalPaise, splitUserIds);
      const minShare = shares[shares.length - 1].share_paise;
      const maxShare = shares[0].share_paise;
      const shareMap = Object.fromEntries(
        shares.map((s) => [s.user_id, s.share_paise])
      );
      return { minShare, maxShare, shareMap };
    } catch {
      return null;
    }
  }, [totalPaise, splitUserIds]);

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
      totalPaise !== null ? totalPaise - totalCustomPaise : null;

    return { entries, invalidIds, totalCustomPaise, remainingPaise };
  }, [participants, customTexts, totalPaise]);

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
      totalPaise !== null &&
      remainingBps === 0 &&
      invalidIds.size === 0 &&
      entries.length > 0
    ) {
      try {
        const shares = splitPercentagePaise(totalPaise, entries);
        previewMap = Object.fromEntries(shares.map((s) => [s.user_id, s.share_paise]));
      } catch {
        previewMap = null;
      }
    }

    return { entries, invalidIds, totalBps, remainingBps, previewMap };
  }, [participants, percentTexts, totalPaise]);

  const itemAnalysis = useMemo(() => {
    const validItems = [];
    let hasInvalid = false;

    for (const row of itemRows) {
      const name = row.name.trim();
      const raw = row.amountText.trim();
      const rawTax = row.taxText?.trim() || '';
      const parsed = raw
        ? validateRupeesInput(raw, { allowZero: false, maxPaise: MAX_EXPENSE_PAISE })
        : { paise: null };
      const parsedTax = rawTax
        ? validateRupeesInput(rawTax, { allowZero: true, maxPaise: MAX_EXPENSE_PAISE })
        : { paise: 0 };

      if (!name || parsed.paise === null || parsedTax.paise === null || row.assignedUserIds.length === 0) {
        hasInvalid = true;
      } else {
        validItems.push({
          name,
          amount_paise: parsed.paise + (parsedTax.paise || 0),
          assigned_user_ids: row.assignedUserIds,
        });
      }
    }

    let validSumPaise = 0;
    for (const row of itemRows) {
      const parsed = row.amountText.trim()
        ? validateRupeesInput(row.amountText, { allowZero: false, maxPaise: MAX_EXPENSE_PAISE })
        : { paise: null };
      const parsedTax = row.taxText?.trim()
        ? validateRupeesInput(row.taxText, { allowZero: true, maxPaise: MAX_EXPENSE_PAISE })
        : { paise: 0 };
      if (parsed.paise !== null && parsedTax.paise !== null) {
        validSumPaise += parsed.paise + (parsedTax.paise || 0);
      }
    }

    const remainingPaise =
      totalPaise !== null ? totalPaise - validSumPaise : null;

    let previewShares = null;
    if (
      !hasInvalid &&
      validItems.length > 0 &&
      totalPaise !== null &&
      remainingPaise === 0
    ) {
      try {
        previewShares = splitByItemsPaise(totalPaise, validItems);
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
  }, [itemRows, totalPaise]);

  function handleToggleSplitUser(userId) {
    setSplitUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  function handleFillCustomEvenly() {
    if (totalPaise === null || participants.length === 0) return;
    const shares = splitEquallyPaise(
      totalPaise,
      participants.map((p) => p.user_id)
    );
    const next = {};
    for (const s of shares) {
      next[s.user_id] = paiseToInputString(s.share_paise);
    }
    setCustomTexts(next);
  }

  function handleFillRemainingCustom(userId) {
    if (totalPaise === null) return;
    let others = 0;
    for (const p of participants) {
      if (p.user_id === userId) continue;
      const res = validateRupeesInput(String(customTexts[p.user_id] || ''), {
        allowZero: true,
        maxPaise: MAX_EXPENSE_PAISE,
      });
      if (res.paise !== null) others += res.paise;
    }
    const target = totalPaise - others;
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

  function handleResetCustom() {
    setCustomTexts({});
  }

  function handleResetPercent() {
    setPercentTexts({});
  }

  function handleAddItemRow() {
    const allIds = participants.map((p) => p.user_id);
    setItemRows((prev) => [
      ...prev,
      {
        key: nextItemKey(),
        name: '',
        amountText: '',
        taxText: '',
        assignedUserIds: allIds,
      },
    ]);
  }

  function handleResetItems() {
    const allIds = participants.map((p) => p.user_id);
    setItemRows([
      {
        key: nextItemKey(),
        name: '',
        amountText: '',
        taxText: '',
        assignedUserIds: allIds,
      },
    ]);
    setShowTaxColumn(false);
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

  return (
    <div className="space-y-3 pt-3 border-t border-[var(--ksl-border)]">
      <div className="space-y-0.5">
        <h3 className="text-sm font-bold text-[var(--ksl-text-primary)]">{heading}</h3>
        <p className="text-xs text-[var(--ksl-text-secondary)]">{subtitle}</p>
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
                  ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                  : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
              }`}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      {/* MODE 1: EQUAL */}
      {splitType === 'equal' ? (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--ksl-text-primary)] ksl-num">
                Divide equally among ({splitUserIds.length}/{participants.length})
              </p>
              {equalPreview ? (
                <p className="text-xs font-bold text-[var(--ksl-accent-text)] ksl-num">
                  {equalPreview.minShare === equalPreview.maxShare
                    ? `${formatPaise(equalPreview.minShare)} each`
                    : `${formatPaise(equalPreview.minShare)} – ${formatPaise(equalPreview.maxShare)} each (exact paise split)`}
                </p>
              ) : (
                <p className="text-xs text-[var(--ksl-text-muted)]">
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
                      ? 'bg-[var(--ksl-accent-soft)]/55 border-[var(--ksl-accent)]'
                      : 'bg-[var(--ksl-surface)] border-[var(--ksl-border)] opacity-85'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[var(--ksl-accent)] border-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                          : 'bg-[var(--ksl-surface)] border-[var(--ksl-border-strong)] text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-5 h-5" />
                    </span>
                    <span className="font-semibold text-sm text-[var(--ksl-text-primary)] truncate">
                      {person.display_name}
                      {isMe ? ' (You)' : ''}
                    </span>
                  </span>

                  {checked && sharePaise !== undefined ? (
                    <span className="text-xs font-semibold text-[var(--ksl-accent-text)] shrink-0 ksl-num">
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
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--ksl-text-primary)]">
                Enter exact ₹ per person
              </span>
              {totalPaise !== null ? (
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
                              : totalPaise
                          )}`}
                  </span>
                </Badge>
              ) : null}
            </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {totalPaise !== null ? (
              <ThinButton
                variant="secondary"
                onClick={handleFillCustomEvenly}
              >
                Fill evenly
              </ThinButton>
            ) : null}
            <ThinButton
              variant="ghost"
              onClick={handleResetCustom}
              title="Clear all amounts"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </ThinButton>
          </div>
        </div>

        <div className="space-y-1.5">
          {participants.map((person) => {
            const isMe = person.user_id === currentUserId;
            const val = customTexts[person.user_id] ?? '';
            const canFill =
              totalPaise !== null &&
              customAnalysis.remainingPaise !== null &&
              customAnalysis.remainingPaise > 0;

            return (
              <div
                key={person.user_id}
                className="rounded-xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] p-2 sm:p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={person.avatar_url}
                    name={person.display_name}
                    sizeClass="w-7 h-7 text-[10px]"
                  />
                  <span className="font-bold text-xs sm:text-sm text-[var(--ksl-text-primary)] truncate">
                    {person.display_name}
                    {isMe ? ' (You)' : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <div className="relative w-28">
                    <span
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--ksl-text-secondary)]"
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
                      className={`${CONTROL_INPUT_CLASSES} min-h-[36px] pl-6 pr-6 py-1 text-xs sm:text-sm font-bold ksl-num`}
                    />
                    {val ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomTexts((prev) => ({
                            ...prev,
                            [person.user_id]: '',
                          }))
                        }
                        aria-label={`Clear amount for ${person.display_name}`}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    ) : null}
                  </div>

                    {canFill ? (
                      <ThinButton
                        variant="secondary"
                        onClick={() => handleFillRemainingCustom(person.user_id)}
                        className="text-[var(--ksl-accent-text)] whitespace-nowrap"
                      >
                        Fill rest
                      </ThinButton>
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
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--ksl-text-primary)]">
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

            <div className="flex flex-wrap items-center gap-1.5">
              <ThinButton
                variant="secondary"
                onClick={handleFillPercentEvenly}
              >
                Split 100% evenly
              </ThinButton>
              <ThinButton
                variant="ghost"
                onClick={handleResetPercent}
                title="Clear all percentages"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Reset</span>
              </ThinButton>
            </div>
          </div>

          <div className="space-y-1.5">
            {participants.map((person) => {
              const isMe = person.user_id === currentUserId;
              const val = percentTexts[person.user_id] ?? '';
              const computedPaise = percentAnalysis.previewMap?.[person.user_id];

              return (
                <div
                  key={person.user_id}
                  className="rounded-xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] p-2 sm:p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name}
                      sizeClass="w-7 h-7 text-[10px]"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-xs sm:text-sm text-[var(--ksl-text-primary)] truncate">
                        {person.display_name}
                        {isMe ? ' (You)' : ''}
                      </p>
                      {computedPaise !== undefined ? (
                        <p className="text-[11px] font-bold text-[var(--ksl-accent-text)] ksl-num">
                          Share: {formatPaise(computedPaise)}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="relative w-28">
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
                        className={`${CONTROL_INPUT_CLASSES} min-h-[36px] pl-2.5 pr-10 py-1 text-xs sm:text-sm font-bold ksl-num`}
                      />
                      {val ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPercentTexts((prev) => ({
                              ...prev,
                              [person.user_id]: '',
                            }))
                          }
                          aria-label={`Clear percent for ${person.display_name}`}
                          className="absolute right-6 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null}
                      <Percent
                        className="w-3.5 h-3.5 text-[var(--ksl-text-secondary)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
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
              <span className="text-xs font-bold text-[var(--ksl-text-primary)] ksl-num">
                Items ({itemRows.length})
              </span>
              <button
                type="button"
                onClick={() => setShowItemGuide((prev) => !prev)}
                aria-label="How by item split works"
                title="How by item split works"
                className="w-5 h-5 rounded-full bg-[var(--ksl-surface-muted)] text-[var(--ksl-accent-text)] border border-[var(--ksl-border)] inline-flex items-center justify-center text-xs font-bold hover:bg-[var(--ksl-accent-soft)] transition-colors cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {totalPaise !== null ? (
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
                              : totalPaise
                          )}`}
                  </span>
                </Badge>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <ThinButton
                variant="secondary"
                onClick={handleAddItemRow}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Add item</span>
              </ThinButton>
              <ThinButton
                variant={showTaxColumn ? 'teal' : 'secondary'}
                onClick={() => setShowTaxColumn((prev) => !prev)}
                title="Toggle Tip / Tax column"
              >
                <Percent className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{showTaxColumn ? 'Tax active' : '+ Tip / Tax'}</span>
              </ThinButton>
              <ThinButton
                variant="ghost"
                onClick={handleResetItems}
                title="Reset all items"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Reset</span>
              </ThinButton>
            </div>
          </div>

          {/* Quick explanation guide for by-item mode */}
          {showItemGuide ? (
            <div className="rounded-xl bg-[var(--ksl-accent-soft)]/60 border border-[var(--ksl-accent)]/30 p-3 text-xs text-[var(--ksl-text-primary)] space-y-1.5 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5 text-[var(--ksl-accent-text)]">
                <Info className="w-3.5 h-3.5" />
                <span>How By Item Split Works</span>
              </p>
              <ol className="list-decimal pl-4 space-y-1 text-[var(--ksl-text-secondary)]">
                <li><strong>List items:</strong> Type each dish or purchase with its ₹ price.</li>
                <li><strong>Pick people:</strong> Select only the friends who shared that specific item.</li>
                <li><strong>Tip/Tax (optional):</strong> Tap &ldquo;+ Tip / Tax&rdquo; to add tax or tip per item. It calculates automatically.</li>
              </ol>
            </div>
          ) : null}

          <div className="space-y-2.5">
            {itemRows.map((row, idx) => (
              <div
                key={row.key}
                className="rounded-xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] p-2.5 sm:p-3 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <div className={`flex-1 grid gap-2 min-w-0 ${showTaxColumn ? 'grid-cols-1 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
                    <div className="relative sm:col-span-2">
                      <input
                        type="text"
                        maxLength={80}
                        aria-label={`Item ${idx + 1} name`}
                        value={row.name}
                        onChange={(e) =>
                          handleUpdateItemRow(row.key, { name: e.target.value })
                        }
                        onFocus={scrollInputIntoView}
                        placeholder="Item (e.g. Masala Dosa)"
                        className={`${CONTROL_INPUT_CLASSES} pr-6`}
                      />
                      {row.name ? (
                        <button
                          type="button"
                          onClick={() => handleUpdateItemRow(row.key, { name: '' })}
                          aria-label={`Clear name for item ${idx + 1}`}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null}
                    </div>

                    <div className="relative">
                      <span
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--ksl-text-secondary)]"
                        aria-hidden="true"
                      >
                        ₹
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Item ${idx + 1} price`}
                        value={row.amountText}
                        onChange={(e) =>
                          handleUpdateItemRow(row.key, { amountText: e.target.value })
                        }
                        onFocus={scrollInputIntoView}
                        placeholder="Price"
                        className={`${CONTROL_INPUT_CLASSES} min-h-[36px] pl-6 pr-6 py-1 text-xs sm:text-sm font-bold ksl-num`}
                      />
                      {row.amountText ? (
                        <button
                          type="button"
                          onClick={() => handleUpdateItemRow(row.key, { amountText: '' })}
                          aria-label={`Clear price for item ${idx + 1}`}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null}
                    </div>

                    {showTaxColumn ? (
                      <div className="relative">
                        <span
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--ksl-text-secondary)]"
                          aria-hidden="true"
                        >
                          +₹
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Item ${idx + 1} tax/tip`}
                          value={row.taxText || ''}
                          onChange={(e) =>
                            handleUpdateItemRow(row.key, { taxText: e.target.value })
                          }
                          onFocus={scrollInputIntoView}
                          placeholder="Tax/tip"
                          className={`${CONTROL_INPUT_CLASSES} min-h-[36px] pl-7 pr-6 py-1 text-xs sm:text-sm font-bold ksl-num`}
                        />
                        {row.taxText ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateItemRow(row.key, { taxText: '' })}
                            aria-label={`Clear tax for item ${idx + 1}`}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {itemRows.length > 1 ? (
                    <ThinButton
                      variant="dangerSoft"
                      size="iconThin"
                      onClick={() => handleRemoveItemRow(row.key)}
                      aria-label={`Remove item ${idx + 1}`}
                      title="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </ThinButton>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--ksl-text-muted)] inline-flex items-center gap-1 ksl-num">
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
                      className="min-h-[44px] px-2.5 text-xs font-bold text-[var(--ksl-accent-text)] hover:underline cursor-pointer"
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
                              ? 'bg-[var(--ksl-accent-soft)]/70 border-[var(--ksl-accent)] text-[var(--ksl-text-primary)]'
                              : 'bg-[var(--ksl-surface-muted)] border-[var(--ksl-border)] text-[var(--ksl-text-secondary)]'
                          }`}
                        >
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              selected ? 'text-[var(--ksl-accent-text)]' : 'opacity-25'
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
            <div className="rounded-2xl bg-[var(--ksl-accent-soft)] border border-[var(--ksl-border)] p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--ksl-accent-text)] inline-flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Per-person total from items</span>
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-[var(--ksl-text-primary)] ksl-num">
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
  );
}

