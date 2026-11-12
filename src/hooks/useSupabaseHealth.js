import { useCallback, useEffect, useState } from 'react';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigStatus,
} from '../lib/supabase';

const HEALTH_TIMEOUT_MS = 8000;

function withTimeout(promise, ms) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const err = new Error('Health check timed out.');
      err.name = 'TimeoutError';
      reject(err);
    }, ms);
  });

  return Promise.race([promise, timeoutPromise]).finally(() =>
    clearTimeout(timeoutId)
  );
}

export function useSupabaseHealth() {
  const [state, setState] = useState({
    status: 'checking', // 'checking' | 'ok' | 'error'
    message: 'Checking Supabase connection...',
    details: null,
    checkedAt: null,
  });

  const checkHealth = useCallback(async () => {
    setState({
      status: 'checking',
      message: 'Checking Supabase connection...',
      details: null,
      checkedAt: null,
    });

    const timestamp = () => new Date().toLocaleTimeString();

    if (!isSupabaseConfigured) {
      const missing = [];
      if (!supabaseConfigStatus.hasUrl) missing.push('VITE_SUPABASE_URL');
      if (!supabaseConfigStatus.hasAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');

      setState({
        status: 'error',
        message: `Missing environment variable(s): ${missing.join(', ')}.`,
        details:
          'Copy .env.example to .env, add your Supabase URL and public key, then restart the dev server.',
        checkedAt: timestamp(),
      });
      return;
    }

    if (!supabaseConfigStatus.urlValid) {
      setState({
        status: 'error',
        message: 'VITE_SUPABASE_URL is not a valid URL.',
        details:
          'It should look like https://your-project-id.supabase.co (without extra text).',
        checkedAt: timestamp(),
      });
      return;
    }

    if (supabaseConfigStatus.keyKind === 'secret') {
      setState({
        status: 'error',
        message:
          'Wrong key type: secret or service_role key detected (DANGEROUS — remove it).',
        details:
          'Never put a secret or service_role key in .env or browser code. Replace VITE_SUPABASE_ANON_KEY with your Publishable (sb_publishable_...) or legacy anon public key, then restart npm run dev.',
        checkedAt: timestamp(),
      });
      return;
    }

    if (supabaseConfigStatus.keyKind === 'unknown') {
      setState({
        status: 'error',
        message:
          'Wrong key type: VITE_SUPABASE_ANON_KEY does not match a Supabase publishable or legacy anon JWT key.',
        details:
          'Copy either the Publishable key (starts with sb_publishable_) or the legacy anon public key (starts with eyJ...) from Supabase Dashboard -> Project Settings -> API Keys.',
        checkedAt: timestamp(),
      });
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({
        status: 'error',
        message: 'No internet connection.',
        details:
          'Your device appears to be offline. Reconnect to Wi-Fi or mobile data and re-check.',
        checkedAt: timestamp(),
      });
      return;
    }

    if (!supabase) {
      setState({
        status: 'error',
        message: 'Supabase client could not be initialized.',
        details: 'Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.',
        checkedAt: timestamp(),
      });
      return;
    }

    try {
      const started = performance.now();

      // 1. Verify supabase-js auth session check
      const { error: sessionError } = await withTimeout(
        supabase.auth.getSession(),
        HEALTH_TIMEOUT_MS
      );
      if (sessionError) {
        throw sessionError;
      }

      // 2. Harmless request via supabase-js client (handles sb_publishable_ & legacy anon properly)
      const { error: queryError, status: httpStatus } = await withTimeout(
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        HEALTH_TIMEOUT_MS
      );

      const latencyMs = Math.round(performance.now() - started);

      if (queryError) {
        const msg = String(queryError.message || '').toLowerCase();
        const code = String(queryError.code || '');

        if (
          httpStatus === 401 ||
          msg.includes('invalid api key') ||
          msg.includes('jwt') ||
          msg.includes('unauthorized')
        ) {
          setState({
            status: 'error',
            message: 'Supabase rejected the API key (HTTP 401).',
            details:
              'Confirm VITE_SUPABASE_ANON_KEY belongs to the same project as VITE_SUPABASE_URL, has no extra characters, and restart npm run dev after editing .env.',
            checkedAt: timestamp(),
          });
          return;
        }

        if (
          msg.includes('failed to fetch') ||
          msg.includes('networkerror') ||
          msg.includes('load failed') ||
          httpStatus === 0
        ) {
          setState({
            status: 'error',
            message: 'No internet connection or Supabase server unreachable.',
            details:
              'Check your internet connection and verify VITE_SUPABASE_URL is correct and the project is not paused.',
            checkedAt: timestamp(),
          });
          return;
        }

        // Table not created yet (e.g. before running 001_profiles_roles.sql):
        // Supabase gateway accepted the key and PostgREST responded!
        if (httpStatus === 404 || code === 'PGRST205' || code === '42P01') {
          setState({
            status: 'ok',
            message:
              'OK — Connected to Supabase (profiles table not created yet).',
            details: `Project host: ${supabaseConfigStatus.urlHost} (${latencyMs} ms). Run supabase/migrations/001_profiles_roles.sql in SQL Editor when ready for login.`,
            checkedAt: timestamp(),
          });
          return;
        }

        setState({
          status: 'error',
          message: `Supabase returned an error (HTTP ${httpStatus || 'unknown'}).`,
          details:
            queryError.message ||
            'Check your Supabase project status and configuration.',
          checkedAt: timestamp(),
        });
        return;
      }

      setState({
        status: 'ok',
        message: 'OK — Connected to Supabase successfully.',
        details: `Project host: ${supabaseConfigStatus.urlHost} (${latencyMs} ms)`,
        checkedAt: timestamp(),
      });
    } catch (err) {
      const raw = String(err?.message || '').toLowerCase();
      if (err?.name === 'TimeoutError') {
        setState({
          status: 'error',
          message: 'Connection timed out after 8 seconds.',
          details:
            'Your internet may be slow or the Supabase project may be waking up/paused.',
          checkedAt: timestamp(),
        });
      } else if (
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        raw.includes('failed to fetch') ||
        raw.includes('networkerror') ||
        raw.includes('load failed')
      ) {
        setState({
          status: 'error',
          message: 'No internet connection or Supabase host unreachable.',
          details:
            'Check your Wi-Fi / mobile data and verify VITE_SUPABASE_URL is spelled correctly.',
          checkedAt: timestamp(),
        });
      } else {
        setState({
          status: 'error',
          message: err?.message || 'Unable to verify Supabase connection.',
          details:
            'Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env and restart the dev server.',
          checkedAt: timestamp(),
        });
      }
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return { ...state, recheck: checkHealth };
}
