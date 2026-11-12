import { describe, expect, it } from 'vitest';
import {
  MAX_EXPENSE_PAISE,
  applyConfirmedSettlementsToBalances,
  bpsToPercentString,
  computeWhoOwesWhom,
  formatPaise,
  paiseToFixedRupeesString,
  paiseToInputString,
  parsePercentToBps,
  parseRupeesToPaise,
  splitByItemsPaise,
  splitCustomPaise,
  splitEquallyPaise,
  splitPercentagePaise,
  sumPaise,
  validateRupeesInput,
} from './money';

describe('parseRupeesToPaise', () => {
  it('parses whole, single-decimal, and grouped rupee strings accurately without floats', () => {
    expect(parseRupeesToPaise('250')).toBe(25000);
    expect(parseRupeesToPaise('250.5')).toBe(25050);
    expect(parseRupeesToPaise('1,250.75')).toBe(125075);
    expect(parseRupeesToPaise('1,00,000')).toBe(10000000);
    expect(parseRupeesToPaise('₹ 99.05')).toBe(9905);
    expect(parseRupeesToPaise('0.01')).toBe(1);
    // IEEE-754 float trap: 19.99 * 100 === 1998.9999999999998
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('10,00,000')).toBe(MAX_EXPENSE_PAISE);
  });

  it('handles zero only when allowZero is enabled', () => {
    expect(() => parseRupeesToPaise('0')).toThrow();
    expect(() => parseRupeesToPaise('0.00')).toThrow();
    expect(parseRupeesToPaise('0', { allowZero: true })).toBe(0);
    expect(parseRupeesToPaise('0.00', { allowZero: true })).toBe(0);
  });

  it('rejects malformed, negative, >2 decimal, and over-limit inputs', () => {
    const badInputs = [
      '',
      '   ',
      '₹',
      '-250',
      '+250',
      '250.',
      '.50',
      '250.123',
      '12.3.4',
      '1,2.50',
      '1e5',
      'abc',
      '10,00,000.01', // exceeds MAX_EXPENSE_PAISE
      null,
      undefined,
      250.5,
    ];

    for (const input of badInputs) {
      expect(() => parseRupeesToPaise(input)).toThrow();
    }

    const res = validateRupeesInput('12.345');
    expect(res.paise).toBeNull();
    expect(res.error).toMatch(/2 decimal/i);
  });

  it('supports very large amounts cleanly when maxPaise is null', () => {
    expect(parseRupeesToPaise('90071992547409.95', { maxPaise: null })).toBe(
      9007199254740995n
    );
  });
});

describe('formatPaise', () => {
  it('formats paise using en-IN grouping and ₹ symbol', () => {
    expect(formatPaise(0)).toBe('₹0');
    expect(formatPaise(0, { showZeroDecimals: true })).toBe('₹0.00');
    expect(formatPaise(25000)).toBe('₹250');
    expect(formatPaise(25050)).toBe('₹250.50');
    expect(formatPaise(125075)).toBe('₹1,250.75');
    expect(formatPaise(10000000)).toBe('₹1,00,000');
    expect(formatPaise(-125075)).toBe('-₹1,250.75');
    expect(formatPaise(125075, { alwaysSign: true })).toBe('+₹1,250.75');
  });

  it('formats bigint-scale amounts without losing precision', () => {
    expect(formatPaise(9007199254740995n)).toBe('₹9,00,71,99,25,47,409.95');
  });

  it('converts paise back into plain rupee strings for form editing', () => {
    expect(paiseToInputString(25000)).toBe('250');
    expect(paiseToInputString(25050)).toBe('250.50');
    expect(paiseToInputString(1)).toBe('0.01');
  });
});

describe('splitEquallyPaise', () => {
  it('splits 100 paise among 3 people deterministically as 34, 33, 33', () => {
    const shares = splitEquallyPaise(100, ['u-c', 'u-a', 'u-b']);
    expect(shares).toEqual([
      { user_id: 'u-a', share_paise: 34 },
      { user_id: 'u-b', share_paise: 33 },
      { user_id: 'u-c', share_paise: 33 },
    ]);
    expect(sumPaise(shares.map((s) => s.share_paise))).toBe(100);
  });

  it('splits 1 paisa among 3 people as 1, 0, 0 sorted by user_id', () => {
    const shares = splitEquallyPaise(1, [
      'ff000000-0000-0000-0000-000000000003',
      'aa000000-0000-0000-0000-000000000001',
      'bb000000-0000-0000-0000-000000000002',
    ]);
    expect(shares).toEqual([
      { user_id: 'aa000000-0000-0000-0000-000000000001', share_paise: 1 },
      { user_id: 'bb000000-0000-0000-0000-000000000002', share_paise: 0 },
      { user_id: 'ff000000-0000-0000-0000-000000000003', share_paise: 0 },
    ]);
    expect(sumPaise(shares.map((s) => s.share_paise))).toBe(1);
  });

  it('conserves exact total for max expense amounts and arbitrary BigInts', () => {
    const ids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7'];
    const maxShares = splitEquallyPaise(MAX_EXPENSE_PAISE, ids);
    expect(sumPaise(maxShares.map((s) => s.share_paise))).toBe(MAX_EXPENSE_PAISE);
    expect(maxShares[0].share_paise).toBe(14285715);
    expect(maxShares[6].share_paise).toBe(14285714);

    const huge = 9007199254740995n;
    const hugeShares = splitEquallyPaise(huge, ['u3', 'u1', 'u2']);
    expect(sumPaise(hugeShares.map((s) => s.share_paise))).toBe(huge);
    expect(hugeShares).toEqual([
      { user_id: 'u1', share_paise: 3002399751580332n },
      { user_id: 'u2', share_paise: 3002399751580332n },
      { user_id: 'u3', share_paise: 3002399751580331n },
    ]);
  });

  it('deduplicates repeated userIds and rejects empty/invalid inputs', () => {
    const shares = splitEquallyPaise(10, ['u2', 'u1', 'u2']);
    expect(shares).toEqual([
      { user_id: 'u1', share_paise: 5 },
      { user_id: 'u2', share_paise: 5 },
    ]);

    expect(() => splitEquallyPaise(100, [])).toThrow();
    expect(() => splitEquallyPaise(-5, ['u1'])).toThrow();
    expect(() => splitEquallyPaise(10.5, ['u1'])).toThrow();
  });
});

describe('computeWhoOwesWhom', () => {
  it('computes directional BigInt transfers for ₹500 paid ₹300(A) + ₹200(B) split among 4', () => {
    // 50000 paise split equally among 4 = 12500 paise each
    // Nets: A +17500, B +7500, C -12500, D -12500
    const transfers = computeWhoOwesWhom([
      { user_id: 'u-d', display_name: 'Dev', net_paise: -12500 },
      { user_id: 'u-b', display_name: 'Bhavya', net_paise: 7500 },
      { user_id: 'u-a', display_name: 'Aarav', net_paise: 17500 },
      { user_id: 'u-c', display_name: 'Charan', net_paise: -12500 },
    ]);

    expect(transfers).toEqual([
      {
        from_user_id: 'u-c',
        from_name: 'Charan',
        to_user_id: 'u-a',
        to_name: 'Aarav',
        amount_paise: 12500n,
      },
      {
        from_user_id: 'u-d',
        from_name: 'Dev',
        to_user_id: 'u-a',
        to_name: 'Aarav',
        amount_paise: 5000n,
      },
      {
        from_user_id: 'u-d',
        from_name: 'Dev',
        to_user_id: 'u-b',
        to_name: 'Bhavya',
        amount_paise: 7500n,
      },
    ]);

    const paidByC = transfers
      .filter((t) => t.from_user_id === 'u-c')
      .reduce((acc, t) => acc + t.amount_paise, 0n);
    const paidByD = transfers
      .filter((t) => t.from_user_id === 'u-d')
      .reduce((acc, t) => acc + t.amount_paise, 0n);
    const receivedByA = transfers
      .filter((t) => t.to_user_id === 'u-a')
      .reduce((acc, t) => acc + t.amount_paise, 0n);
    const receivedByB = transfers
      .filter((t) => t.to_user_id === 'u-b')
      .reduce((acc, t) => acc + t.amount_paise, 0n);

    expect(paidByC).toBe(12500n);
    expect(paidByD).toBe(12500n);
    expect(receivedByA).toBe(17500n);
    expect(receivedByB).toBe(7500n);
  });

  it('throws a clear error when net balances do not sum to zero', () => {
    expect(() =>
      computeWhoOwesWhom([
        { user_id: 'u-a', display_name: 'A', net_paise: 10000 },
        { user_id: 'u-b', display_name: 'B', net_paise: -5000 },
      ])
    ).toThrow(/do not add up to zero/i);
  });

  it('returns an empty list when everyone is settled and preserves BigInt precision', () => {
    expect(
      computeWhoOwesWhom([
        { user_id: 'u-a', display_name: 'A', net_paise: 0 },
        { user_id: 'u-b', display_name: 'B', net_paise: 0 },
      ])
    ).toEqual([]);

    const bigTransfers = computeWhoOwesWhom([
      { user_id: 'u-a', display_name: 'A', net_paise: 9007199254740995n },
      { user_id: 'u-b', display_name: 'B', net_paise: -9007199254740995n },
    ]);
    expect(bigTransfers[0].amount_paise).toBe(9007199254740995n);
  });
});

describe('advanced splits & settlements (Milestone 7)', () => {
  it('parses percentage strings to basis points cleanly without floats', () => {
    expect(parsePercentToBps('33.33')).toBe(3333);
    expect(parsePercentToBps('33.34%')).toBe(3334);
    expect(parsePercentToBps('50')).toBe(5000);
    expect(parsePercentToBps('0.5')).toBe(50);
    expect(bpsToPercentString(3333)).toBe('33.33');
    expect(bpsToPercentString(5000)).toBe('50');
    expect(paiseToFixedRupeesString(1)).toBe('0.01');
    expect(paiseToFixedRupeesString(100)).toBe('1.00');
    expect(paiseToFixedRupeesString(123456789)).toBe('1234567.89');

    expect(() => parsePercentToBps('-5')).toThrow();
    expect(() => parsePercentToBps('33.333')).toThrow();
    expect(() => parsePercentToBps('101')).toThrow();
  });

  it('splits by percentage using largest-remainder method on exact test vectors', () => {
    // 33.33 / 33.33 / 33.34 of 100 paise -> 33, 33, 34
    const p100 = splitPercentagePaise(100, [
      { user_id: 'u-1', bps: 3333 },
      { user_id: 'u-2', bps: 3333 },
      { user_id: 'u-3', bps: 3334 },
    ]);
    expect(p100).toEqual([
      { user_id: 'u-1', bps: 3333, share_paise: 33 },
      { user_id: 'u-2', bps: 3333, share_paise: 33 },
      { user_id: 'u-3', bps: 3334, share_paise: 34 },
    ]);
    expect(sumPaise(p100.map((x) => x.share_paise))).toBe(100);

    // 33.33 / 33.33 / 33.34 of 10001 paise -> 3333, 3333, 3335
    const p10001 = splitPercentagePaise(10001, [
      { user_id: 'u-1', bps: 3333 },
      { user_id: 'u-2', bps: 3333 },
      { user_id: 'u-3', bps: 3334 },
    ]);
    expect(p10001).toEqual([
      { user_id: 'u-1', bps: 3333, share_paise: 3333 },
      { user_id: 'u-2', bps: 3333, share_paise: 3333 },
      { user_id: 'u-3', bps: 3334, share_paise: 3335 },
    ]);
    expect(sumPaise(p10001.map((x) => x.share_paise))).toBe(10001);

    // 50 / 50 of 1 paise -> ties broken ascending by user_id -> u-a gets 1, u-b gets 0
    const pTie = splitPercentagePaise(1, [
      { user_id: 'u-b', bps: 5000 },
      { user_id: 'u-a', bps: 5000 },
    ]);
    expect(pTie).toEqual([
      { user_id: 'u-a', bps: 5000, share_paise: 1 },
      { user_id: 'u-b', bps: 5000, share_paise: 0 },
    ]);

    // Must sum to 10000 bps
    expect(() =>
      splitPercentagePaise(100, [
        { user_id: 'u-a', bps: 5000 },
        { user_id: 'u-b', bps: 4000 },
      ])
    ).toThrow(/100%/i);
  });

  it('rejects custom split amounts that do not add up exactly to total', () => {
    expect(() =>
      splitCustomPaise(10000, [
        { user_id: 'u-a', share_paise: 6000 },
        { user_id: 'u-b', share_paise: 3999 },
      ])
    ).toThrow(/add up exactly/i);

    expect(
      splitCustomPaise(10000, [
        { user_id: 'u-b', share_paise: 3500 },
        { user_id: 'u-a', share_paise: 6500 },
      ])
    ).toEqual([
      { user_id: 'u-a', share_paise: 6500 },
      { user_id: 'u-b', share_paise: 3500 },
    ]);
  });

  it('splits by_item across 3 items + tax for everyone and sums strictly to total', () => {
    // Total 50000 paise (₹500):
    // Item 1: Masala Dosa ₹200 (20000) -> u-a, u-b (10000 each)
    // Item 2: Paneer Tikka ₹150 (15000) -> u-b, u-c (7500 each)
    // Item 3: Extras (tax/tip) ₹150 (15000) -> all 3 (5000 each)
    const result = splitByItemsPaise(50000, [
      { name: 'Masala Dosa', amount_paise: 20000, assigned_user_ids: ['u-a', 'u-b'] },
      { name: 'Paneer Tikka', amount_paise: 15000, assigned_user_ids: ['u-b', 'u-c'] },
      { name: 'Extras (tax/tip)', amount_paise: 15000, assigned_user_ids: ['u-a', 'u-b', 'u-c'] },
    ]);

    expect(result).toEqual([
      { user_id: 'u-a', share_paise: 15000 },
      { user_id: 'u-b', share_paise: 22500 },
      { user_id: 'u-c', share_paise: 12500 },
    ]);
    expect(sumPaise(result.map((r) => r.share_paise))).toBe(50000);
  });

  it('applies ONLY confirmed settlements to net balances while ignoring pending and rejected', () => {
    const initialBalances = [
      { user_id: 'u-a', display_name: 'Aarav', net_paise: 17500 },
      { user_id: 'u-b', display_name: 'Bhavya', net_paise: 7500 },
      { user_id: 'u-c', display_name: 'Charan', net_paise: -12500 },
      { user_id: 'u-d', display_name: 'Dev', net_paise: -12500 },
    ];

    const updated = applyConfirmedSettlementsToBalances(initialBalances, [
      { from_user: 'u-c', to_user: 'u-a', amount_paise: 12500, status: 'confirmed' },
      { from_user: 'u-d', to_user: 'u-a', amount_paise: 5000, status: 'pending' }, // ignored
      { from_user: 'u-d', to_user: 'u-b', amount_paise: 7500, status: 'rejected' }, // ignored
    ]);

    expect(updated.map((r) => [r.user_id, r.net_paise])).toEqual([
      ['u-a', 5000n],
      ['u-b', 7500n],
      ['u-c', 0n],
      ['u-d', -12500n],
    ]);

    // Nets still sum strictly to 0
    expect(updated.reduce((acc, r) => acc + r.net_paise, 0n)).toBe(0n);

    // Remaining transfers derived cleanly by computeWhoOwesWhom
    expect(computeWhoOwesWhom(updated)).toEqual([
      { from_user_id: 'u-d', from_name: 'Dev', to_user_id: 'u-b', to_name: 'Bhavya', amount_paise: 7500n },
      { from_user_id: 'u-d', from_name: 'Dev', to_user_id: 'u-a', to_name: 'Aarav', amount_paise: 5000n },
    ]);
  });
});

