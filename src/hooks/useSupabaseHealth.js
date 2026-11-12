import { useCallback, useEffect, useState } from 'react';
import {
  isSupabaseConfigured,
  supabase,
  supabaseAnonKey,
  supabaseConfigStatus,
  supabaseUrl,
} from '../lib/supabase';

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

    if (!isSupabaseConfigured || !supabase) {
      const missing = [];
      if (!supabaseConfigStatus.hasUrl) missing.push('VITE_SUPABASE_URL');
      if (!supabaseConfigStatus.hasAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');

      setState({
        status: 'error',
        message: `Missing environment variable(s): ${missing.join(', ')}.`,
        details:
          'Copy .env.example to .env, add your Supabase URL and anon key, then restart the dev server.',
        checkedAt: new Date().toLocaleTimeString(),
      });
      return;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(supabaseUrl);
    } catch {
      setState({
        status: 'error',
        message: 'VITE_SUPABASE_URL is not a valid URL.',
        details: 'It should look like https://your-project-id.supabase.co',
        checkedAt: new Date().toLocaleTimeString(),
      });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const started = performance.now();

      // Verify Supabase client session call works cleanly
      const { error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        throw sessionError;
      }

      // Ping PostgREST root to validate both network reachability and anon key
      const endpoint = `${parsedUrl.origin}/rest/v1/`;
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
        signal: controller.signal,
      });

      const latencyMs = Math.round(performance.now() - started);

      if (!response.ok) {
        throw new Error(
          response.status === 401 || response.status === 403
            ? `Supabase rejected the anon key (HTTP ${response.status}). Check VITE_SUPABASE_ANON_KEY.`
            : `Supabase returned HTTP ${response.status} ${response.statusText}.`
        );
      }

      setState({
        status: 'ok',
        message: 'OK — Connected to Supabase successfully.',
        details: `Project host: ${parsedUrl.host} (${latencyMs} ms)`,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      setState({
        status: 'error',
        message: isTimeout
          ? 'Connection timed out after 8 seconds.'
          : err?.message || 'Unable to reach Supabase.',
        details:
          'Verify your internet connection, VITE_SUPABASE_URL, and VITE_SUPABASE_ANON_KEY in .env (or Vercel environment variables).',
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return { ...state, recheck: checkHealth };
}

