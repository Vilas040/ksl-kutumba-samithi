import { describe, expect, it } from 'vitest';
import { validateUpiId, UPI_ID_REGEX } from './contactHelpers';
import { buildUpiPayLink } from './upi';

describe('UPI ID Validation & Audit Tests (Unified)', () => {
  describe('validateUpiId behavior', () => {
    it('accepts standard valid UPI IDs and normalizes uppercase to lowercase', () => {
      expect(validateUpiId('vilas@okhdfcbank')).toEqual({
        value: 'vilas@okhdfcbank',
        error: null,
      });

      expect(validateUpiId('9876543210@ybl')).toEqual({
        value: '9876543210@ybl',
        error: null,
      });

      expect(validateUpiId('USER.NAME-123@OKAXIS')).toEqual({
        value: 'user.name-123@okaxis',
        error: null,
      });
    });

    it('trims pasted leading and trailing whitespace', () => {
      expect(validateUpiId('  vilas@okaxis  \n')).toEqual({
        value: 'vilas@okaxis',
        error: null,
      });
    });

    it('treats empty string, whitespace-only, null, and undefined as null value without error', () => {
      expect(validateUpiId('')).toEqual({ value: null, error: null });
      expect(validateUpiId('   ')).toEqual({ value: null, error: null });
      expect(validateUpiId(null)).toEqual({ value: null, error: null });
      expect(validateUpiId(undefined)).toEqual({ value: null, error: null });
    });

    it('rejects malformed inputs and very long inputs', () => {
      // Missing @
      expect(validateUpiId('invalidupi')).toEqual({
        value: null,
        error: expect.stringMatching(/valid UPI ID/i),
      });

      // Missing handle
      expect(validateUpiId('user@')).toEqual({
        value: null,
        error: expect.stringMatching(/valid UPI ID/i),
      });

      // Missing username
      expect(validateUpiId('@handle')).toEqual({
        value: null,
        error: expect.stringMatching(/valid UPI ID/i),
      });

      // Internal spaces
      expect(validateUpiId('user name@handle')).toEqual({
        value: null,
        error: expect.stringMatching(/valid UPI ID/i),
      });

      // Too long (>256 chars before @)
      const hugeUsername = 'a'.repeat(257);
      expect(validateUpiId(`${hugeUsername}@okaxis`)).toEqual({
        value: null,
        error: expect.stringMatching(/valid UPI ID/i),
      });
    });

    it('normalizes pasted text with zero-width spaces cleanly', () => {
      // Zero-width space (\u200B) pasted from web/email is stripped
      const pastedWithZeroWidth = 'vilas\u200B@okaxis';
      const result = validateUpiId(pastedWithZeroWidth);

      expect(result.error).toBeNull();
      expect(result.value).toBe('vilas@okaxis');
    });
  });

  describe('Unified Rule: Profile Save and Link Builder Parity', () => {
    it('accepts bank handles with digits and hyphens across both profile validation and link builder', () => {
      const handleWithDigit = 'user@axisbank1';
      const handleWithHyphen = 'user@post-bank';

      // 1. buildUpiPayLink accepts them
      expect(() =>
        buildUpiPayLink({ vpa: handleWithDigit, name: 'User', amountPaise: 100 })
      ).not.toThrow();

      expect(() =>
        buildUpiPayLink({ vpa: handleWithHyphen, name: 'User', amountPaise: 100 })
      ).not.toThrow();

      // 2. validateUpiId also accepts them now with the unified rule
      const digitResult = validateUpiId(handleWithDigit);
      const hyphenResult = validateUpiId(handleWithHyphen);

      expect(digitResult).toEqual({ value: 'user@axisbank1', error: null });
      expect(hyphenResult).toEqual({ value: 'user@post-bank', error: null });
    });
  });
});
