import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth';
import { hasRequiredRole } from '../lib/authHelpers';
import { supabase } from '../lib/supabase';

export function emitSettleUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ksl:settle-updated'));
  }
}

export function useSettleWaitingCount() {
  const { session, user, role } = useAuth();
  const isMemberOrAdmin = Boolean(session && user?.id && hasRequiredRole(role, 'member'));

  const [waitingCount, setWaitingCount] = useState(0);
  const inFlightRef = useRef(false);
  const isMissingRef = useRef(false);

  const refreshWaiting = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || isMissingRef.current) {
      setWaitingCount(0);
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data, error } = await supabase.rpc('get_my_waiting_settlement_count');
      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setWaitingCount(0);
        return;
      }
      if (data !== null && data !== undefined) {
        setWaitingCount(Math.max(0, Number(data) || 0));
      }
    } catch {
      // Non-fatal if migration hasn't been applied yet or offline
    } finally {
      inFlightRef.current = false;
    }
  }, [isMemberOrAdmin]);

  useEffect(() => {
    if (!supabase || !isMemberOrAdmin || !user?.id) {
      setWaitingCount(0);
      return undefined;
    }

    refreshWaiting();

    let channel = null;
    try {
      channel = supabase
        .channel(`ksl-settle-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'settlement_batches',
            filter: `to_user=eq.${user.id}`,
          },
          () => {
            refreshWaiting();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'settlements',
            filter: `to_user=eq.${user.id}`,
          },
          () => {
            refreshWaiting();
          }
        )
        .subscribe();
    } catch {
      // Fallback polling still handles updates cleanly
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshWaiting();
      }
    };

    const onSettleUpdated = () => {
      refreshWaiting();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('ksl:settle-updated', onSettleUpdated);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshWaiting();
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('ksl:settle-updated', onSettleUpdated);
      window.clearInterval(pollInterval);
      if (channel) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  }, [isMemberOrAdmin, user?.id, refreshWaiting]);

  return { waitingCount, refreshWaiting };
}

