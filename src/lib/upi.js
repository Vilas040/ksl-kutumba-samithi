import { paiseToFixedRupeesString } from './money';
import { isValidUpiId, normalizeUpiId } from './upiId';

/**
 * Builds an NPCI-compatible upi://pay deep link without any floating-point math.
 * Accepts integer paise (number or BigInt).
 */
export function buildUpiPayLink({ vpa, name, amountPaise, note = '' }) {
  const cleanVpa = normalizeUpiId(vpa);
  if (!isValidUpiId(cleanVpa)) {
    throw new Error('Receiver does not have a valid UPI ID.');
  }

  const amountStr = paiseToFixedRupeesString(amountPaise);
  if (amountStr === '0.00') {
    throw new Error('UPI payment amount must be more than ₹0.');
  }

  // Keep only printable ASCII characters (0x20-0x7E), collapse whitespace, trim, cap at 60.
  // If fewer than 2 characters remain, fallback to 'KSL Member'.
  const asciiName = String(name || '')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

  const cleanName = asciiName.length >= 2 ? asciiName : 'KSL Member';

  const cleanNote = String(note || 'KSL Settlement')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);

  const params = [
    `pa=${encodeURIComponent(cleanVpa)}`,
    `pn=${encodeURIComponent(cleanName)}`,
    `am=${amountStr}`,
    'cu=INR',
  ];

  if (cleanNote) {
    params.push(`tn=${encodeURIComponent(cleanNote)}`);
  }

  return `upi://pay?${params.join('&')}`;
}

