import { describe, expect, it } from 'vitest';
import {
  buildIstTimestampIso,
  computeCategoryTotals,
  getIstTimeInput,
  sortDailyMembersRecentFirst,
  toIstDateString,
} from './dailyHelpers';
import { DAILY_TEMPLATES } from './dailyTemplates';

describe('IST day boundaries for daily expenses', () => {
  it('treats 2026-11-12T18:29:59Z as Nov 12 23:59 IST and 18:30:00Z as Nov 13 00:00 IST', () => {
    const justBeforeMidnightIst = '2026-11-12T18:29:59Z';
    const midnightIst = '2026-11-12T18:30:00Z';

    expect(toIstDateString(justBeforeMidnightIst)).toBe('2026-11-12');
    expect(getIstTimeInput(justBeforeMidnightIst)).toBe('23:59');

    expect(toIstDateString(midnightIst)).toBe('2026-11-13');
    expect(getIstTimeInput(midnightIst)).toBe('00:00');
  });

  it('builds explicit +05:30 IST timestamps cleanly', () => {
    expect(buildIstTimestampIso('2026-11-12', '21:15')).toBe(
      '2026-11-12T21:15:00+05:30'
    );
  });
});

describe('computeCategoryTotals', () => {
  it('returns an empty list for empty days or zero-share entries', () => {
    expect(computeCategoryTotals([])).toEqual([]);
    expect(
      computeCategoryTotals([{ category: 'tea', my_share_paise: 0 }])
    ).toEqual([]);
  });

  it('sums integer paise shares per category accurately and sorts highest first', () => {
    const totals = computeCategoryTotals([
      { category: 'tea', my_share_paise: 1500 },
      { category: 'lunch', my_share_paise: 12000 },
      { category: 'tea', my_share_paise: 2500 },
      { category: 'snacks', my_share_paise: 4550 },
      { category: 'unknown_custom', my_share_paise: 1000 },
      { category: 'cigarette', my_share_paise: 1800, deleted_at: '2026-11-12T10:00:00Z' },
    ]);

    expect(totals).toEqual([
      { category: 'lunch', label: 'Lunch', share_paise: 12000, entry_count: 1 },
      { category: 'snacks', label: 'Snacks', share_paise: 4550, entry_count: 1 },
      { category: 'tea', label: 'Tea', share_paise: 4000, entry_count: 2 },
      { category: 'other', label: 'Other', share_paise: 1000, entry_count: 1 },
    ]);
  });
});

describe('DAILY_TEMPLATES & member sorting', () => {
  it('contains all required daily template keys and icons', () => {
    const keys = DAILY_TEMPLATES.map((t) => t.key);
    expect(keys).toEqual([
      'tea',
      'breakfast',
      'lunch',
      'dinner',
      'snacks',
      'cigarette',
      'shopping',
      'petrol',
      'metro',
      'bus',
      'auto',
      'fees',
      'other',
    ]);
    for (const tpl of DAILY_TEMPLATES) {
      expect(typeof tpl.label).toBe('string');
      expect(tpl.label.length).toBeGreaterThan(0);
      expect(tpl.icon).toBeDefined();
    }
  });

  it('places current user first, then recently used friends, then alphabetical', () => {
    const sorted = sortDailyMembersRecentFirst(
      [
        { id: 'u3', display_name: 'Arjun' },
        { id: 'u1', display_name: 'Me' },
        { id: 'u4', display_name: 'Zoya' },
        { id: 'u2', display_name: 'Bala' },
      ],
      ['u4', 'u2'],
      'u1'
    );
    expect(sorted.map((m) => m.id)).toEqual(['u1', 'u4', 'u2', 'u3']);
  });
});

