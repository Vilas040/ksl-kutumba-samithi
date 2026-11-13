import { describe, expect, it } from 'vitest';
import {
  CANONICAL_UPI_ID_REGEX,
  isValidUpiId,
  normalizeUpiId,
  validateUpiId,
} from './upiId';
import { validateUpiId as contactValidateUpiId } from './contactHelpers';
import { buildUpiPayLink } from './upi';

describe('src/lib/upiId.js', () => {
  describe('normalizeUpiId', () => {
    it('applies Unicode NFKC normalisation (converts full-width to ASCII)', () => {
      // Full-width characters "ｕｓｅｒ＠ｏｋａｘｉｓ" -> "user@okaxis"
      const fullWidth = 'ｕｓｅｒ＠ｏｋａｘｉｓ';
      expect(normalizeUpiId(fullWidth)).toBe('user@okaxis');
    });

    it('removes zero-width and invisible characters', () => {
      // U+200B (ZWSP), U+200C (ZWNJ), U+200D (ZWJ), U+2060 (word joiner), U+FEFF (BOM), U+00AD (soft hyphen)
      const zeroWidth = 'vilas\u200B.\u200Crao\u200D-\u2060123\uFEFF\u00AD@okaxis';
      expect(normalizeUpiId(zeroWidth)).toBe('vilas.rao-123@okaxis');
    });

    it('converts non-breaking spaces to plain spaces', () => {
      // Non-breaking space U+00A0 and narrow NBSP U+202F
      const nbsps = '\u00A0\u00A0vilas@okaxis\u202F\u202F';
      expect(normalizeUpiId(nbsps)).toBe('vilas@okaxis');
    });

    it('trims leading and trailing whitespace', () => {
      expect(normalizeUpiId('   vilas@okaxis   \n\t')).toBe('vilas@okaxis');
    });

    it('stores uppercase as lowercase', () => {
      expect(normalizeUpiId('VILAS.RAO@OKHDFCBANK')).toBe('vilas.rao@okhdfcbank');
    });

    it('preserves internal spaces so that invalid inputs are rejected', () => {
      expect(normalizeUpiId('vilas rao@okaxis')).toBe('vilas rao@okaxis');
      expect(isValidUpiId(normalizeUpiId('vilas rao@okaxis'))).toBe(false);
    });

    it('returns null for empty, whitespace-only, null, or undefined', () => {
      expect(normalizeUpiId('')).toBeNull();
      expect(normalizeUpiId('   ')).toBeNull();
      expect(normalizeUpiId('  \u200B  ')).toBeNull();
      expect(normalizeUpiId(null)).toBeNull();
      expect(normalizeUpiId(undefined)).toBeNull();
    });
  });

  describe('isValidUpiId and validateUpiId', () => {
    it('accepts standard valid UPI IDs with digits and hyphens in the handle', () => {
      const validCases = [
        'name@okaxis',
        'name@axisbank1',
        'name@post-bank',
        '9876543210@ybl',
        'first.last@oksbi',
        'name_1@paytm',
      ];

      for (const id of validCases) {
        expect(isValidUpiId(id)).toBe(true);
        expect(validateUpiId(id)).toEqual({ value: id, error: null });
        expect(contactValidateUpiId(id)).toEqual({ value: id, error: null });
      }
    });

    it('rejects invalid inputs according to canonical rules', () => {
      const invalidCases = [
        'internal space@handle',
        'two@@handles',
        'missinghandle@',
        '@missinguser',
        'user@1handle_starts_with_digit',
        'a'.repeat(257) + '@okhdfc', // over-long username (> 256)
        'user@' + 'a'.repeat(65), // over-long handle (> 64)
      ];

      for (const id of invalidCases) {
        expect(isValidUpiId(id)).toBe(false);
        const res = validateUpiId(id);
        expect(res.value).toBeNull();
        expect(res.error).toMatch(/valid UPI ID/i);
      }
    });

    it('returns { value: null, error: null } when input is blank/empty', () => {
      expect(validateUpiId('')).toEqual({ value: null, error: null });
      expect(validateUpiId('   ')).toEqual({ value: null, error: null });
      expect(validateUpiId(null)).toEqual({ value: null, error: null });
    });
  });

  describe('Parity Test: Profile Validation vs Link Builder', () => {
    it('proves Profile validation and the link builder accept exactly the same set of IDs', () => {
      const testList = [
        'vilas@okaxis',
        'vilas@axisbank1',
        'vilas@post-bank',
        '9876543210@ybl',
        'first.last@oksbi',
        'name_1@paytm',
        '  VILAS@OKHDFC  ', // needs normalization
        'vilas\u200B@okaxis', // zero-width
        'ｕｓｅｒ＠ｏｋａｘｉｓ', // full-width
        'invalid-no-at',
        'two@@ats',
        'user@',
        '@handle',
        'user@1bank',
        'user name@handle',
      ];

      for (const item of testList) {
        const profileResult = validateUpiId(item);
        let linkBuilderAccepted = false;

        try {
          buildUpiPayLink({
            vpa: item,
            name: 'KSL Friend',
            amountPaise: 10000,
          });
          linkBuilderAccepted = true;
        } catch {
          linkBuilderAccepted = false;
        }

        const profileAccepted = profileResult.error === null && profileResult.value !== null;

        // Both MUST agree on validity
        expect(profileAccepted).toBe(linkBuilderAccepted);
      }
    });
  });
});

