import { useCallback, useEffect, useState } from 'react';
import {
  computeServerClockOffsetMs,
  getAdjustedNowMs,
} from '../lib/organiseHelpers';
import { supabase } from '../lib/supabase';

const ORGANISE_UPDATED_EVENT = 'ksl:organise-updated';

let cachedOffsetMs = null;
let inflightSyncPromise = null;

export function emitOrganiseUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ORGANISE_UPDATED_EVENT));
  }
}

export function subscribeOrganiseUpdated(listener) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(ORGANISE_UPDATED_EVENT, listener);
  return () => window.removeEventListener(ORGANISE_UPDATED_EVENT, listener);
}

export function __resetServerClockCacheForTest() {
  cachedOffsetMs = null;
  inflightSyncPromise = null;
}

async function syncServerClockOnce() {
  if (cachedOffsetMs !== null) return cachedOffsetMs;
  if (!supabase) return 0;

  if (!inflightSyncPromise) {
    inflightSyncPromise = (async () => {
      try {
        const before = Date.now();
        const { data, error } = await supabase.rpc('get_server_time');
        const after = Date.now();
        if (error || !data) {
          cachedOffsetMs = 0;
          return 0;
        }
        const offset = computeServerClockOffsetMs({
          serverIso: data,
          clientBeforeMs: before,
          clientAfterMs: after,
        });
        cachedOffsetMs = offset;
        return offset;
      } catch {
        return 0;
      } finally {
        inflightSyncPromise = null;
      }
    })();
  }

  return inflightSyncPromise;
}

/**
 * Syncs server clock offset once per session and ticks at `intervalMs` (default 1000ms).
 */
export function useServerClock({ enabled = true, intervalMs = 1000 } = {}) {
  const [offsetMs, setOffsetMs] = useState(() => cachedOffsetMs ?? 0);
  const [synced, setSynced] = useState(() => cachedOffsetMs !== null);
  const [nowMs, setNowMs] = useState(() =>
    getAdjustedNowMs(cachedOffsetMs ?? 0)
  );

  const resync = useCallback(async () => {
    const offset = await syncServerClockOnce();
    setOffsetMs(offset);
    setSynced(true);
    setNowMs(getAdjustedNowMs(offset));
    return offset;
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    syncServerClockOnce().then((offset) => {
      if (!active) return;
      setOffsetMs(offset);
      setSynced(true);
      setNowMs(getAdjustedNowMs(offset));
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !intervalMs || intervalMs <= 0) return undefined;
    setNowMs(getAdjustedNowMs(offsetMs));
    const timer = window.setInterval(() => {
      setNowMs(getAdjustedNowMs(offsetMs));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [enabled, intervalMs, offsetMs]);

  return { nowMs, offsetMs, synced, resync };
}

