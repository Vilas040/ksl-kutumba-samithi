import { paiseToFixedRupeesString } from './money';

const UPI_VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

/**
 * Builds an NPCI-compatible upi://pay deep link without any floating-point math.
 * Accepts integer paise (number or BigInt).
 */
export function buildUpiPayLink({ vpa, name, amountPaise, note = '' }) {
  const cleanVpa = String(vpa || '').trim();
  if (!UPI_VPA_REGEX.test(cleanVpa)) {
    throw new Error('Receiver does not have a valid UPI ID.');
  }

  const amountStr = paiseToFixedRupeesString(amountPaise);
  if (amountStr === '0.00') {
    throw new Error('UPI payment amount must be more than ₹0.');
  }

  const cleanName = String(name || 'KSL Friend').trim().slice(0, 60) || 'KSL Friend';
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

