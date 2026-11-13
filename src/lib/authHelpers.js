export const EXPECTED_OTP_LENGTH = 6;
export const MIN_OTP_LENGTH = 6;
export const MAX_OTP_LENGTH = 10;
export const RESEND_COOLDOWN_SECONDS = 60;

export function getFriendlyAuthError(error) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'No internet connection. Please check your Wi-Fi or mobile data and try again.';
  }

  const rawMessage = String(error?.message || error || '').toLowerCase();
  const status = Number(error?.status || error?.code || 0);

  if (
    rawMessage.includes('failed to fetch') ||
    rawMessage.includes('networkerror') ||
    rawMessage.includes('load failed') ||
    rawMessage.includes('network request failed') ||
    rawMessage.includes('timeout')
  ) {
    return 'No internet connection or server unreachable. Please check your connection and try again.';
  }

  if (
    status === 429 ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('too many') ||
    rawMessage.includes('over_email_send_rate_limit') ||
    rawMessage.includes('for security purposes, you can only request this after')
  ) {
    return 'Too many requests. Please wait a minute before trying again.';
  }

  if (
    rawMessage.includes('expired') ||
    rawMessage.includes('otp_expired') ||
    rawMessage.includes('invalid') ||
    rawMessage.includes('token') ||
    status === 401 ||
    status === 403
  ) {
    return 'That code is wrong or has expired. Please check the digits or request a new code.';
  }

  if (rawMessage.includes('email')) {
    return 'Please enter a valid email address and try again.';
  }

  return 'Something went wrong while signing in. Please try again.';
}

export function formatRoleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'member') return 'Member';
  if (role === 'visitor') return 'Visitor';
  return 'Guest';
}

export function hasRequiredRole(userRole, requiredRole) {
  if (!userRole) return false;
  if (requiredRole === 'visitor') {
    return ['visitor', 'member', 'admin'].includes(userRole);
  }
  if (requiredRole === 'member') {
    return ['member', 'admin'].includes(userRole);
  }
  if (requiredRole === 'admin') {
    return userRole === 'admin';
  }
  return false;
}

export function getSafeErrorCode(error, fallback = 'ERR_UNKNOWN') {
  const rawCode = String(error?.code || '').trim();
  if (/^[A-Za-z0-9_-]{2,16}$/.test(rawCode)) {
    return rawCode;
  }
  const status = Number(error?.status || error?.statusCode || 0);
  if (status >= 400 && status <= 599) {
    return `HTTP_${status}`;
  }
  const msg = String(error?.message || '').toLowerCase();
  if (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('timeout')
  ) {
    return 'NETWORK';
  }
  return fallback;
}

/**
 * Validates and sanitizes a redirect destination path to prevent open redirects.
 * Accepts only safe, same-origin relative paths starting with a single '/' (e.g. '/p/123').
 */
export function sanitizeRedirectPath(raw, fallback = '/') {
  if (typeof raw !== 'string') return fallback;
  if (/[\r\n\t]/.test(raw)) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /^\/[/\\]/.test(trimmed) ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

