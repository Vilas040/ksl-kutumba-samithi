import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth';
import { hasRequiredRole } from '../lib/authHelpers';
import { supabase } from '../lib/supabase';

export function emitSaalaUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ksl:saala-updated'));
  }
}

export function useSaalaWaitingCount() {
  const { session, user, role } = useAuth();
  const isMemberOrAdmin = Boolean(session && user?.id && hasRequiredRole(role, 'member'));

  const [saalaWaitingCount, setSaalaWaitingCount] = useState(0);
  const inFlightRef = useRef(false);
  const isMissingRef = useRef(false);

  const refreshSaalaWaiting = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || isMissingRef.current) {
      setSaalaWaitingCount(0);
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data, error } = await supabase.rpc('get_saala_waiting_count');
      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setSaalaWaitingCount(0);
        return;
      }
      if (data !== null && data !== undefined) {
        setSaalaWaitingCount(Math.max(0, Number(data) || 0));
      }
    } catch {
      // Non-fatal if migration hasn't been applied yet or offline
    } finally {
      inFlightRef.current = false;
    }
  }, [isMemberOrAdmin]);

  useEffect(() => {
    if (!supabase || !isMemberOrAdmin || !user?.id) {
      setSaalaWaitingCount(0);
      return undefined;
    }

    refreshSaalaWaiting();

    let channel = null;
    try {
      channel = supabase
        .channel(`ksl-saala-waiting-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'saala_contributions' },
          () => {
            refreshSaalaWaiting();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'saala_repayments' },
          () => {
            refreshSaalaWaiting();
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'saala_requests' },
          () => {
            refreshSaalaWaiting();
          }
        )
        .subscribe();
    } catch {
      // Fallback polling still handles updates cleanly
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshSaalaWaiting();
      }
    };

    const onUpdated = () => {
      refreshSaalaWaiting();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('ksl:saala-updated', onUpdated);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshSaalaWaiting();
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('ksl:saala-updated', onUpdated);
      window.clearInterval(pollInterval);
      if (channel) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  }, [isMemberOrAdmin, user?.id, refreshSaalaWaiting]);

  return { saalaWaitingCount, refreshSaalaWaiting };
}

