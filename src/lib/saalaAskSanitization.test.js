import { describe, it, expect } from 'vitest';
import { parseRupeesToPaise } from './money';

describe('Saala Amount Input Sanitization', () => {
  it('parses typical user inputs including trailing /- and currency labels', () => {
    expect(parseRupeesToPaise('₹ 1000')).toBe(100000);
    expect(parseRupeesToPaise('Rs. 500/-')).toBe(50000);
    expect(parseRupeesToPaise('INR 250')).toBe(25000);
    expect(parseRupeesToPaise('1,500/-')).toBe(150000);
  });

  it('handles spaces and comma groupings', () => {
    expect(parseRupeesToPaise('10,000')).toBe(1000000);
    expect(parseRupeesToPaise('500')).toBe(50000);
  });
});

