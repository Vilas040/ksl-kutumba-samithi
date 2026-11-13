import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth';
import { hasRequiredRole } from '../lib/authHelpers';
import { supabase } from '../lib/supabase';

export function emitChatUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ksl:chat-updated'));
  }
}

export function useChatUnread() {
  const { session, user, role } = useAuth();
  const isMemberOrAdmin = Boolean(session && user?.id && hasRequiredRole(role, 'member'));

  const [unreadTotal, setUnreadTotal] = useState(0);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const inFlightRef = useRef(false);
  const isMissingRef = useRef(false);

  const refreshUnread = useCallback(async () => {
    if (!supabase || !isMemberOrAdmin || isMissingRef.current) {
      setUnreadTotal(0);
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data, error } = await supabase.rpc('get_my_conversations');
      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setUnreadTotal(0);
        return;
      }
      if (Array.isArray(data)) {
        const total = data.reduce(
          (acc, row) => acc + Math.max(0, Number(row?.unread_count || 0)),
          0
        );
        setUnreadTotal(total);
      }
    } catch {
      // Non-fatal; next tick or focus will retry
    } finally {
      inFlightRef.current = false;
    }
  }, [isMemberOrAdmin]);

  useEffect(() => {
    if (!supabase || !isMemberOrAdmin || !user?.id) {
      setUnreadTotal(0);
      setRealtimeConnected(false);
      return undefined;
    }

    refreshUnread();

    let channel = null;
    try {
      channel = supabase
        .channel(`ksl-unread-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'messages' },
          () => {
            refreshUnread();
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'conversation_members',
            filter: `user_id=eq.${user.id}`,
          },
          () => {
            refreshUnread();
          }
        )
        .subscribe((status) => {
          setRealtimeConnected(status === 'SUBSCRIBED');
        });
    } catch {
      setRealtimeConnected(false);
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshUnread();
      }
    };

    const onChatUpdated = () => {
      refreshUnread();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('ksl:chat-updated', onChatUpdated);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshUnread();
      }
    }, 30000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('ksl:chat-updated', onChatUpdated);
      window.clearInterval(pollInterval);
      if (channel) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  }, [isMemberOrAdmin, user?.id, refreshUnread]);

  return { unreadTotal, realtimeConnected, refreshUnread };
}

