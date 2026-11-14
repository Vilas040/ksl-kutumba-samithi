import { describe, expect, it } from 'vitest';
import {
  computeWeeklyAnalysis,
  generateCreativeInsight,
  getWeekBoundaries,
} from './dailyAnalysisHelpers';

describe('dailyAnalysisHelpers', () => {
  it('correctly calculates Monday to Sunday week boundaries', () => {
    // 2026-11-14 is a Saturday
    const boundaries = getWeekBoundaries('2026-11-14T10:00:00Z');
    expect(boundaries.currMon).toBe('2026-11-09');
    expect(boundaries.currSun).toBe('2026-11-15');
    expect(boundaries.prevMon).toBe('2026-11-02');
    expect(boundaries.prevSun).toBe('2026-11-08');
  });

  it('generates creative insights according to primary category', () => {
    // Fresh start when empty
    const fresh = generateCreativeInsight([], 0n);
    expect(fresh.title).toBe('Fresh Start');

    // Commute insight
    const commuteInsight = generateCreativeInsight(
      [
        { category: 'metro', totalPaise: 4000n },
        { category: 'auto', totalPaise: 3000n },
        { category: 'tea', totalPaise: 2000n },
      ],
      9000n
    );
    expect(commuteInsight.title).toBe('Urban Commuter');
    expect(commuteInsight.icon).toBe('🚇');

    // Petrol insight
    const petrolInsight = generateCreativeInsight(
      [
        { category: 'petrol', totalPaise: 5000n },
        { category: 'tea', totalPaise: 1000n },
      ],
      6000n
    );
    expect(petrolInsight.title).toBe('Road Cruiser');
    expect(petrolInsight.icon).toBe('⛽');

    // Chai insight
    const chaiInsight = generateCreativeInsight(
      [
        { category: 'tea', totalPaise: 3000n },
        { category: 'snacks', totalPaise: 2000n },
      ],
      5000n
    );
    expect(chaiInsight.title).toBe('Chai & Snacks Regular');
    expect(chaiInsight.icon).toBe('☕');

    // Food insight
    const foodInsight = generateCreativeInsight(
      [
        { category: 'lunch', totalPaise: 6000n },
        { category: 'dinner', totalPaise: 4000n },
      ],
      10000n
    );
    expect(foodInsight.title).toBe('Hearty Foodie');
    expect(foodInsight.icon).toBe('🍽️');
  });

  it('computes weekly totals, day bars and category shares', () => {
    const rawEntries = [
      {
        id: '1',
        title: 'Morning Metro',
        category: 'metro',
        spent_at: '2026-11-10T09:00:00Z', // Monday
        amount_paise: 5000n,
        my_share_paise: 5000n,
      },
      {
        id: '2',
        title: 'Lunch with team',
        category: 'lunch',
        spent_at: '2026-11-12T13:00:00Z', // Wednesday
        amount_paise: 8000n,
        my_share_paise: 4000n,
      },
    ];

    const result = computeWeeklyAnalysis({ rawEntries, callerId: 'user-1' });

    expect(result.currentWeekTotalPaise).toBe(9000n);
    expect(result.dailyBars).toHaveLength(7);
    expect(result.categoryShares).toHaveLength(2);
    expect(result.categoryShares[0].category).toBe('metro');
    expect(result.categoryShares[0].totalPaise).toBe(5000n);
  });
});

