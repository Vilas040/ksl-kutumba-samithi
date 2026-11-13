import { useMemo } from 'react';
import { MONTH_NAMES } from '../lib/homeHelpers';

export default function BirthdayPicker({
  day,
  month,
  year,
  onDayChange,
  onMonthChange,
  onYearChange,
  disabled = false,
}) {
  const currYear = new Date().getFullYear();
  const maxYear = currYear - 5;
  const minYear = 1940;

  const yearsList = useMemo(() => {
    const list = [];
    for (let y = maxYear; y >= minYear; y--) {
      list.push(y);
    }
    return list;
  }, [maxYear, minYear]);

  const daysList = useMemo(() => {
    const list = [];
    for (let d = 1; d <= 31; d++) {
      list.push(d);
    }
    return list;
  }, []);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {/* Day Select */}
      <div className="space-y-1.5">
        <label
          htmlFor="birthday-day"
          className="block text-sm font-semibold text-[var(--text)]"
        >
          Day <span className="text-[var(--accent-red)]">*</span>
        </label>
        <select
          id="birthday-day"
          value={day || ''}
          disabled={disabled}
          onChange={(e) => onDayChange(e.target.value)}
          className="w-full h-12 min-h-[48px] px-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent transition-all cursor-pointer disabled:opacity-50"
        >
          <option value="" disabled>
            Select day
          </option>
          {daysList.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {/* Month Select */}
      <div className="space-y-1.5">
        <label
          htmlFor="birthday-month"
          className="block text-sm font-semibold text-[var(--text)]"
        >
          Month <span className="text-[var(--accent-red)]">*</span>
        </label>
        <select
          id="birthday-month"
          value={month || ''}
          disabled={disabled}
          onChange={(e) => onMonthChange(e.target.value)}
          className="w-full h-12 min-h-[48px] px-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent transition-all cursor-pointer disabled:opacity-50"
        >
          <option value="" disabled>
            Select month
          </option>
          {MONTH_NAMES.map((mName, idx) => (
            <option key={mName} value={idx + 1}>
              {mName}
            </option>
          ))}
        </select>
      </div>

      {/* Year Select (Optional) */}
      <div className="space-y-1.5">
        <label
          htmlFor="birthday-year"
          className="block text-sm font-semibold text-[var(--text)]"
        >
          Year <span className="text-xs font-normal text-[var(--muted)]">(optional)</span>
        </label>
        <select
          id="birthday-year"
          value={year || ''}
          disabled={disabled}
          onChange={(e) => onYearChange(e.target.value)}
          className="w-full h-12 min-h-[48px] px-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent transition-all cursor-pointer disabled:opacity-50"
        >
          <option value="">Year (optional)</option>
          {yearsList.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

