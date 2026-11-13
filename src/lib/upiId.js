/**
 * Canonical UPI ID validation and normalization rules.
 * Single source of truth for all UPI ID processing in KSL Kutumba Samithi.
 */

export const CANONICAL_UPI_ID_REGEX =
  /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$/;

/**
 * Normalizes a raw UPI ID string according to strict rules:
 * 1. Applies Unicode NFKC normalization
 * 2. Removes zero-width, invisible, and control characters (U+200B..U+200D, U+2060, U+FEFF, U+00AD, \x00-\x1F, \x7F)
 * 3. Converts non-breaking spaces (U+00A0, U+202F, etc.) to plain spaces
 * 4. Trims both ends
 * 5. Lowercases the entire string (UPI IDs are case-insensitive)
 *
 * Note: Internal spaces are preserved so invalid IDs like "name @okaxis" are rejected by validation.
 * An empty or blank input returns null (never an empty string).
 *
 * @param {unknown} raw - Raw input value
 * @returns {string|null} - Normalized UPI ID or null
 */
export function normalizeUpiId(raw) {
  if (raw === null || raw === undefined) return null;

  let str = String(raw);

  // 1. Unicode NFKC normalization
  str = str.normalize('NFKC');

  // 2. Remove zero-width, invisible, and control characters
  // U+200B (zero-width space), U+200C (ZWNJ), U+200D (ZWJ), U+2060 (word joiner),
  // U+FEFF (BOM / zero-width no-break space), U+00AD (soft hyphen), control chars (\x00-\x1F, \x7F)
  str = str.replace(/[\u200B-\u200D\u2060\uFEFF\u00AD\x00-\x1F\x7F]/g, '');

  // 3. Convert non-breaking spaces to plain spaces
  // U+00A0, U+202F, U+2007, U+2000-U+200A
  str = str.replace(/[\u00A0\u202F\u2007\u2000-\u200A]/g, ' ');

  // 4. Trim leading and trailing whitespace
  str = str.trim();

  // 5. Lowercase
  str = str.toLowerCase();

  // 6. Return null if empty
  if (!str) return null;

  return str;
}

/**
 * Checks whether a normalized or raw UPI ID matches the canonical NPCI-compatible pattern.
 *
 * @param {string} id - The UPI ID to check
 * @returns {boolean}
 */
export function isValidUpiId(id) {
  if (!id || typeof id !== 'string') return false;
  return CANONICAL_UPI_ID_REGEX.test(id);
}

/**
 * Normalizes and validates a raw UPI ID input.
 * Returns { value, error } consistent with profile validation and form helpers.
 *
 * @param {unknown} rawUpi - Raw input from form or API
 * @returns {{ value: string|null, error: string|null }}
 */
export function validateUpiId(rawUpi) {
  const normalized = normalizeUpiId(rawUpi);
  if (!normalized) {
    return { value: null, error: null };
  }

  if (!isValidUpiId(normalized)) {
    return {
      value: null,
      error: 'Enter a valid UPI ID (for example: name@okaxis or 9876543210@ybl).',
    };
  }

  return { value: normalized, error: null };
}

