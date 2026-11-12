export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+49', label: 'Germany (+49)' },
  { code: '+81', label: 'Japan (+81)' },
];

export const PHONE_E164_REGEX = /^\+[1-9][0-9]{7,14}$/;
export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export function buildE164Phone(countryCode, rawNumber) {
  const digits = String(rawNumber || '').replace(/\D/g, '');
  if (!digits) {
    return { value: null, error: null };
  }

  const prefix = String(countryCode || '+91').trim();
  const combined = `${prefix}${digits}`;

  if (!PHONE_E164_REGEX.test(combined)) {
    return {
      value: null,
      error:
        'Enter a valid phone number (8 to 15 digits total with country code).',
    };
  }

  return { value: combined, error: null };
}

export function parseE164Phone(e164) {
  if (!e164 || typeof e164 !== 'string') {
    return { countryCode: '+91', localNumber: '' };
  }

  const sortedCodes = [...COUNTRY_CODES].sort(
    (a, b) => b.code.length - a.code.length
  );
  for (const item of sortedCodes) {
    if (e164.startsWith(item.code)) {
      return {
        countryCode: item.code,
        localNumber: e164.slice(item.code.length),
      };
    }
  }

  return {
    countryCode: '+91',
    localNumber: e164.replace(/^\+/, ''),
  };
}

export function validateUpiId(rawUpi) {
  const trimmed = String(rawUpi || '').trim();
  if (!trimmed) {
    return { value: null, error: null };
  }

  if (!UPI_ID_REGEX.test(trimmed)) {
    return {
      value: null,
      error: 'Enter a valid UPI ID (for example: name@okaxis or 9876543210@ybl).',
    };
  }

  return { value: trimmed, error: null };
}

export function buildWhatsAppUrl(phoneE164) {
  if (!phoneE164) return null;
  const digitsOnly = String(phoneE164).replace(/\D/g, '');
  if (!digitsOnly) return null;
  return `https://wa.me/${digitsOnly}`;
}

