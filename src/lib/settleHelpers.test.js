import { describe, expect, it } from 'vitest';
import {
  SEVEN_DAYS_MS,
  buildBatchItemsAllocation,
  computeDailyPairNetting,
  filterLastSevenDays,
  validateBatchItemsPayload,
} from './settleHelpers';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

function makePairEntry({
  eventId,
  spentAt,
  payerId,
  payeeId,
  amountPaise,
  mySharePaise = amountPaise,
}) {
  return {
    event_id: eventId,
    expense_id: `exp-${eventId}`,
    title: `Entry ${eventId}`,
    category: 'tea',
    spent_at: spentAt,
    entry_date: spentAt.slice(0, 10),
    my_share_paise: mySharePaise,
    balances: [
      { user_id: payerId, display_name: payerId === A ? 'Aarav' : payerId === B ? 'Bhavna' : 'Chetan', net_paise: -amountPaise },
      { user_id: payeeId, display_name: payeeId === A ? 'Aarav' : payeeId === B ? 'Bhavna' : 'Chetan', net_paise: amountPaise },
    ],
  };
}

describe('computeDailyPairNetting', () => {
  it('nets A owes B 340 minus B owes A 90 into A owes B 250', () => {
    const entries = [
      makePairEntry({
        eventId: 'e1',
        spentAt: '2026-11-12T08:00:00+05:30',
        payerId: A,
        payeeId: B,
        amountPaise: 34000,
      }),
      makePairEntry({
        eventId: 'e2',
        spentAt: '2026-11-12T10:00:00+05:30',
        payerId: B,
        payeeId: A,
        amountPaise: 9000,
      }),
    ];

    const resA = computeDailyPairNetting(entries, A);
    expect(resA.youOwe).toHaveLength(1);
    expect(resA.youWillReceive).toHaveLength(0);
    expect(resA.youOwe[0].other_user_id).toBe(B);
    expect(resA.youOwe[0].net_paise).toBe(25000);
    expect(resA.youOwe[0].entry_count).toBe(2);
    expect(resA.totalOwedPaise).toBe(25000);
    expect(resA.youOwe[0].batch_items).toEqual([
      { event_id: 'e1', amount_paise: 25000 },
    ]);

    const resB = computeDailyPairNetting(entries, B);
    expect(resB.youOwe).toHaveLength(0);
    expect(resB.youWillReceive).toHaveLength(1);
    expect(resB.youWillReceive[0].other_user_id).toBe(A);
    expect(resB.youWillReceive[0].net_paise).toBe(25000);
    expect(resB.totalReceivePaise).toBe(25000);
  });

  it('aggregates across many entries and allocates batch items in oldest-first order', () => {
    const entries = [
      makePairEntry({ eventId: 'e1', spentAt: '2026-11-10T09:00:00+05:30', payerId: A, payeeId: B, amountPaise: 10000 }),
      makePairEntry({ eventId: 'e2', spentAt: '2026-11-11T09:00:00+05:30', payerId: A, payeeId: B, amountPaise: 12000 }),
      makePairEntry({ eventId: 'e3', spentAt: '2026-11-12T09:00:00+05:30', payerId: A, payeeId: B, amountPaise: 12000 }),
      makePairEntry({ eventId: 'e4', spentAt: '2026-11-12T12:00:00+05:30', payerId: B, payeeId: A, amountPaise: 4000 }),
      makePairEntry({ eventId: 'e5', spentAt: '2026-11-12T15:00:00+05:30', payerId: B, payeeId: A, amountPaise: 5000 }),
    ];

    const res = computeDailyPairNetting(entries, A);
    expect(res.youOwe).toHaveLength(1);
    expect(res.youOwe[0].net_paise).toBe(25000);
    expect(res.youOwe[0].entry_count).toBe(5);
    // e1 gets full 10000, e2 gets full 12000, e3 gets remaining 3000 (<= 12000)
    expect(res.youOwe[0].batch_items).toEqual([
      { event_id: 'e1', amount_paise: 10000 },
      { event_id: 'e2', amount_paise: 12000 },
      { event_id: 'e3', amount_paise: 3000 },
    ]);
  });

  it('returns zero lists when mutual debts cancel out exactly to zero', () => {
    const entries = [
      makePairEntry({ eventId: 'e1', spentAt: '2026-11-12T08:00:00+05:30', payerId: A, payeeId: B, amountPaise: 15000 }),
      makePairEntry({ eventId: 'e2', spentAt: '2026-11-12T09:00:00+05:30', payerId: B, payeeId: A, amountPaise: 15000 }),
    ];

    const resA = computeDailyPairNetting(entries, A);
    expect(resA.youOwe).toHaveLength(0);
    expect(resA.youWillReceive).toHaveLength(0);
    expect(resA.totalOwedPaise).toBe(0);
    expect(resA.totalReceivePaise).toBe(0);
  });

  it('handles three people at once across shared and 1:1 entries', () => {
    // Entry 1: Lunch ₹300 for A, B, C, paid by B -> A owes B 100, C owes B 100
    // Entry 2: Coffee ₹150 for A, C, paid by A -> C owes A 75
    // Entry 3: Auto ₹50 for A, B, paid by A -> B owes A 25
    const entries = [
      {
        event_id: 'e-lunch',
        expense_id: 'exp-1',
        title: 'Lunch',
        category: 'lunch',
        spent_at: '2026-11-12T13:00:00+05:30',
        entry_date: '2026-11-12',
        my_share_paise: 10000,
        balances: [
          { user_id: A, display_name: 'Aarav', net_paise: -10000 },
          { user_id: B, display_name: 'Bhavna', net_paise: 20000 },
          { user_id: C, display_name: 'Chetan', net_paise: -10000 },
        ],
      },
      makePairEntry({
        eventId: 'e-coffee',
        spentAt: '2026-11-12T16:00:00+05:30',
        payerId: C,
        payeeId: A,
        amountPaise: 7500,
      }),
      makePairEntry({
        eventId: 'e-auto',
        spentAt: '2026-11-12T18:00:00+05:30',
        payerId: B,
        payeeId: A,
        amountPaise: 2500,
      }),
    ];

    const resA = computeDailyPairNetting(entries, A);
    // From A's view: owes B 100 - 25 = 75; will receive 75 from C
    expect(resA.youOwe).toHaveLength(1);
    expect(resA.youOwe[0].other_user_id).toBe(B);
    expect(resA.youOwe[0].net_paise).toBe(7500);

    expect(resA.youWillReceive).toHaveLength(1);
    expect(resA.youWillReceive[0].other_user_id).toBe(C);
    expect(resA.youWillReceive[0].net_paise).toBe(7500);
  });
});

describe('batch items validation', () => {
  it('accepts items adding up cleanly to total without exceeding per-entry cap', () => {
    const items = buildBatchItemsAllocation(
      [
        { event_id: 'e1', spent_at: '2026-11-10T10:00:00Z', owed_paise: 15000 },
        { event_id: 'e2', spent_at: '2026-11-11T10:00:00Z', owed_paise: 20000 },
      ],
      25000
    );
    expect(items).toEqual([
      { event_id: 'e1', amount_paise: 15000 },
      { event_id: 'e2', amount_paise: 10000 },
    ]);

    const sumCheck = items.reduce((a, b) => a + b.amount_paise, 0);
    expect(sumCheck).toBe(25000);
    expect(
      validateBatchItemsPayload(items, 25000, { e1: 15000, e2: 20000 })
    ).toBe(true);
  });

  it('rejects when an item exceeds what is owed in that entry', () => {
    expect(() =>
      validateBatchItemsPayload(
        [
          { event_id: 'e1', amount_paise: 16000 },
          { event_id: 'e2', amount_paise: 9000 },
        ],
        25000,
        { e1: 15000, e2: 20000 }
      )
    ).toThrow(/exceeds what you owe/i);
  });

  it('rejects when item sum does not equal expected total', () => {
    expect(() =>
      validateBatchItemsPayload(
        [{ event_id: 'e1', amount_paise: 10000 }],
        25000,
        { e1: 15000 }
      )
    ).toThrow(/must add up exactly/i);
  });
});

describe('filterLastSevenDays', () => {
  it('keeps a payment at 6 days 23 hours and drops one at 7 days 1 hour', () => {
    const nowMs = Date.UTC(2026, 10, 12, 12, 0, 0);
    const sixDays23HoursAgo = new Date(nowMs - (SEVEN_DAYS_MS - 3600_000)).toISOString();
    const sevenDays1HourAgo = new Date(nowMs - (SEVEN_DAYS_MS + 3600_000)).toISOString();

    const rows = [
      { id: 'keep-me', created_at: sixDays23HoursAgo },
      { id: 'drop-me', created_at: sevenDays1HourAgo },
    ];

    const filtered = filterLastSevenDays(rows, nowMs);
    expect(filtered.map((r) => r.id)).toEqual(['keep-me']);
  });
});

