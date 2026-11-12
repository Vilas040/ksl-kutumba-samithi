import { createClient } from '@supabase/supabase-js';

function cleanEnvValue(value) {
  if (typeof value !== 'string') return '';
  let cleaned = value.trim();
  while (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function inspectUrl(rawUrl) {
  if (!rawUrl) {
    return {
      isValid: false,
      looksLikeSupabaseHost: false,
      host: null,
      reason: 'Not set',
    };
  }
  try {
    const parsed = new URL(rawUrl);
    const isHttps = parsed.protocol === 'https:';
    const looksLikeSupabaseHost =
      isHttps &&
      (parsed.hostname.endsWith('.supabase.co') ||
        parsed.hostname.endsWith('.supabase.in'));
    return {
      isValid: isHttps || parsed.protocol === 'http:',
      looksLikeSupabaseHost,
      host: parsed.host,
      reason: !isHttps
        ? 'URL should start with https://'
        : looksLikeSupabaseHost
          ? 'Valid Supabase host'
          : 'Host does not end with .supabase.co',
    };
  } catch {
    return {
      isValid: false,
      looksLikeSupabaseHost: false,
      host: null,
      reason: 'Invalid URL format',
    };
  }
}

function classifySupabaseKey(key) {
  if (!key) {
    return {
      kind: 'missing',
      label: 'Not set',
      length: 0,
      isSafePublicKey: false,
    };
  }

  const length = key.length;

  if (key.startsWith('sb_publishable_')) {
    return {
      kind: 'publishable',
      label: 'publishable (sb_publishable_)',
      length,
      isSafePublicKey: true,
    };
  }

  if (key.startsWith('sb_secret_')) {
    return {
      kind: 'secret',
      label: 'secret or service_role (DANGEROUS, remove it)',
      length,
      isSafePublicKey: false,
    };
  }

  const parts = key.split('.');
  if (parts.length === 3 && key.startsWith('eyJ')) {
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(
        base64.length + ((4 - (base64.length % 4)) % 4),
        '='
      );
      const payload = JSON.parse(atob(padded));
      if (payload?.role === 'service_role') {
        return {
          kind: 'secret',
          label: 'secret or service_role (DANGEROUS, remove it)',
          length,
          isSafePublicKey: false,
        };
      }
      if (payload?.role === 'anon') {
        return {
          kind: 'legacy_anon',
          label: 'legacy anon (JWT)',
          length,
          isSafePublicKey: true,
        };
      }
    } catch {
      // Fall through if JWT payload cannot be decoded
    }
    return {
      kind: 'legacy_anon',
      label: 'legacy anon (JWT)',
      length,
      isSafePublicKey: true,
    };
  }

  return {
    kind: 'unknown',
    label: 'unknown format',
    length,
    isSafePublicKey: false,
  };
}

const supabaseUrl = cleanEnvValue(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);

const urlInfo = inspectUrl(supabaseUrl);
const keyInfo = classifySupabaseKey(supabaseAnonKey);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabaseConfigStatus = {
  hasUrl: Boolean(supabaseUrl),
  hasAnonKey: Boolean(supabaseAnonKey),
  urlValid: urlInfo.isValid,
  urlLooksValid: urlInfo.looksLikeSupabaseHost,
  urlHost: urlInfo.host,
  urlReason: urlInfo.reason,
  keyKind: keyInfo.kind,
  keyTypeLabel: keyInfo.label,
  keyLength: keyInfo.length,
  isSecretKey: keyInfo.kind === 'secret',
};

export const supabase =
  isSupabaseConfigured && urlInfo.isValid && keyInfo.kind !== 'secret'
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export { supabaseUrl };
