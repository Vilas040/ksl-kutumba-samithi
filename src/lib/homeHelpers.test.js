import { describe, expect, it } from 'vitest';
import {
  computeHomeBalance,
  formatBirthdayCountdown,
  formatBirthdayDisplay,
  formatBirthdayNames,
  groupBirthdaysByDate,
  validateBirthdayDate,
} from './homeHelpers';

describe('validateBirthdayDate', () => {
  it('accepts valid dates without year', () => {
    expect(validateBirthdayDate(15, 8).valid).toBe(true);
    expect(validateBirthdayDate(29, 2).valid).toBe(true); // 29 Feb allowed when year omitted
  });

  it('accepts valid dates with leap year', () => {
    expect(validateBirthdayDate(29, 2, 2000).valid).toBe(true);
    expect(validateBirthdayDate(29, 2, 2020).valid).toBe(true);
  });

  it('rejects 29 Feb in non-leap year', () => {
    const res = validateBirthdayDate(29, 2, 2021);
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/leap year/i);
  });

  it('rejects invalid days in 30-day months', () => {
    const res = validateBirthdayDate(31, 4); // April has 30 days
    expect(res.valid).toBe(false);
  });

  it('rejects missing day or month', () => {
    expect(validateBirthdayDate(null, 5).valid).toBe(false);
    expect(validateBirthdayDate(12, null).valid).toBe(false);
  });

  it('rejects out of range years', () => {
    expect(validateBirthdayDate(1, 1, 1930).valid).toBe(false);
    const futureYear = new Date().getFullYear();
    expect(validateBirthdayDate(1, 1, futureYear).valid).toBe(false);
  });
});

describe('formatBirthdayDisplay', () => {
  it('formats day and month', () => {
    expect(formatBirthdayDisplay(24, 12)).toBe('24 Dec');
  });

  it('formats day, month and year', () => {
    expect(formatBirthdayDisplay(15, 8, 1995)).toBe('15 Aug 1995');
  });
});

describe('formatBirthdayCountdown', () => {
  it('handles Today, Tomorrow, and N days', () => {
    expect(formatBirthdayCountdown(0)).toBe('Today');
    expect(formatBirthdayCountdown(1)).toBe('Tomorrow');
    expect(formatBirthdayCountdown(41)).toBe('in 41 days');
  });
});

describe('formatBirthdayNames', () => {
  it('formats 1 person', () => {
    expect(formatBirthdayNames(['Ananya'])).toBe('Ananya');
  });

  it('formats 2 people sharing date', () => {
    expect(formatBirthdayNames(['Ananya', 'Karthik'])).toBe('Ananya & Karthik');
  });

  it('formats 3+ people sharing date', () => {
    expect(formatBirthdayNames(['Ananya', 'Karthik', 'Vilas', 'Krithik'])).toBe(
      'Ananya, Karthik and 2 more'
    );
  });
});

describe('groupBirthdaysByDate', () => {
  const sample = [
    { display_name: 'Ananya', next_date: '2026-11-20', days_left: 7 },
    { display_name: 'Karthik', next_date: '2026-11-20', days_left: 7 },
    { display_name: 'Vilas', next_date: '2026-12-05', days_left: 22 },
  ];

  it('groups by first date and second date', () => {
    const { firstGroup, secondGroup } = groupBirthdaysByDate(sample);
    expect(firstGroup).toHaveLength(2);
    expect(secondGroup).toHaveLength(1);
    expect(secondGroup[0].display_name).toBe('Vilas');
  });
});

describe('computeHomeBalance', () => {
  it('computes settled state when zero balances', () => {
    const res = computeHomeBalance({
      dailyNetting: { totalOwedPaise: 0, totalReceivePaise: 0 },
      occasionEvents: [],
    });
    expect(res.status).toBe('settled');
    expect(res.netPaise).toBe(0n);
  });

  it('prioritizes owe state whenever user owes money, even if incoming is greater', () => {
    const res = computeHomeBalance({
      dailyNetting: { totalOwedPaise: 2000, totalReceivePaise: 5000 },
      occasionEvents: [{ kind: 'occasion', my_net_paise: 1000 }],
    });
    // totalReceive = 5000 + 1000 = 6000
    // totalOwe = 2000
    // Strictly prioritize debts owed to others
    expect(res.status).toBe('owe');
    expect(res.netPaise).toBe(4000n);
    expect(res.totalReceivePaise).toBe(6000n);
    expect(res.totalOwePaise).toBe(2000n);
  });

  it('computes receive state when user owes nothing and incoming is greater than zero', () => {
    const res = computeHomeBalance({
      dailyNetting: { totalOwedPaise: 0, totalReceivePaise: 5000 },
      occasionEvents: [{ kind: 'occasion', my_net_paise: 1000 }],
    });
    expect(res.status).toBe('receive');
    expect(res.totalReceivePaise).toBe(6000n);
    expect(res.totalOwePaise).toBe(0n);
  });

  it('computes owe state when outgoing is greater', () => {
    const res = computeHomeBalance({
      dailyNetting: { totalOwedPaise: 8000, totalReceivePaise: 2000 },
      occasionEvents: [{ kind: 'occasion', my_net_paise: -3000 }],
    });
    // totalReceive = 2000
    // totalOwe = 8000 + 3000 = 11000
    // net = -9000
    expect(res.status).toBe('owe');
    expect(res.netPaise).toBe(-9000n);
  });
});

