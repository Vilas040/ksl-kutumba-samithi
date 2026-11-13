import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabase';

const ADMIN_NOTES_UPDATED_EVENT = 'ksl:admin-notes-updated';

export function emitAdminNotesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMIN_NOTES_UPDATED_EVENT));
  }
}

export function useAdminNotes() {
  const { session, user } = useAuth();
  const isLoggedIn = Boolean(session && user?.id);

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activePopupNote, setActivePopupNote] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Queue of note IDs waiting to be popped up
  const unseenQueueRef = useRef([]);
  const inFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const isMissingRef = useRef(false);

  const refreshNotes = useCallback(async () => {
    if (!supabase || !isLoggedIn || isMissingRef.current) {
      if (isMountedRef.current) {
        setNotes([]);
        setActivePopupNote(null);
      }
      return;
    }

    if (inFlightRef.current) return;
    inFlightRef.current = true;

    try {
      const { data, error } = await supabase.rpc('get_my_admin_notes');
      if (!isMountedRef.current) return;

      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setNotes([]);
        setActivePopupNote(null);
        return;
      }

      if (Array.isArray(data)) {
        setNotes(data);

        // Find notes whose seen_at is empty
        const unseen = data.filter((n) => !n.seen_at);
        unseenQueueRef.current = unseen;

        // If no active popup note right now, pop the first unseen note
        setActivePopupNote((current) => {
          if (current) return current;
          return unseen.length > 0 ? unseen[0] : null;
        });
      }
    } catch {
      // Non-fatal, retry on next tick or focus
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [isLoggedIn]);

  // Mark single note as seen (called when popup opens)
  const markSeen = useCallback(
    async (noteId) => {
      if (!supabase || !noteId || !isLoggedIn) return;

      // Optimistically mark as seen in local state
      const nowIso = new Date().toISOString();
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, seen_at: n.seen_at || nowIso } : n))
      );

      try {
        await supabase.rpc('mark_admin_note_seen', { note_id: noteId });
      } catch {
        // Silently handled
      }
    },
    [isLoggedIn]
  );

  // Dismiss current popup and move to the next unseen note in the queue
  const dismissCurrentPopup = useCallback(
    (dismissedId) => {
      setActivePopupNote(null);
      // Filter out the dismissed note from the queue
      const remaining = unseenQueueRef.current.filter((n) => n.id !== dismissedId);
      unseenQueueRef.current = remaining;

      // If more unseen notes remain, show the next one after a short pause
      if (remaining.length > 0) {
        const nextNote = remaining[0];
        window.setTimeout(() => {
          if (isMountedRef.current) {
            setActivePopupNote(nextNote);
          }
        }, 120);
      }
    },
    []
  );

  // Mark all notes as read (called when bottom sheet opens)
  const markAllRead = useCallback(async () => {
    if (!supabase || !isLoggedIn) return;

    let previousNotes = [];
    setNotes((prev) => {
      previousNotes = prev;
      const nowIso = new Date().toISOString();
      return prev.map((n) => ({
        ...n,
        seen_at: n.seen_at || nowIso,
        read_at: n.read_at || nowIso,
      }));
    });

    try {
      const { error } = await supabase.rpc('mark_admin_notes_read');
      if (error && isMountedRef.current) {
        // Revert optimistic update on error
        setNotes(previousNotes);
      }
    } catch {
      if (isMountedRef.current) {
        setNotes(previousNotes);
      }
    }
  }, [isLoggedIn]);

  // Main lifecycle: initial load, focus/visibility listeners, realtime, 60s fallback
  useEffect(() => {
    isMountedRef.current = true;

    if (!supabase || !isLoggedIn || !user?.id) {
      setNotes([]);
      setActivePopupNote(null);
      return undefined;
    }

    refreshNotes();

    // Supabase Realtime subscription on admin_notes table
    let channel = null;
    try {
      channel = supabase
        .channel(`ksl-admin-notes-${user.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'admin_notes' },
          () => {
            refreshNotes();
          }
        )
        .subscribe();
    } catch {
      // Fallback polling handles updates
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshNotes();
      }
    };

    const onFocus = () => {
      refreshNotes();
    };

    const onAdminNotesUpdated = () => {
      refreshNotes();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener(ADMIN_NOTES_UPDATED_EVENT, onAdminNotesUpdated);

    // Fallback polling every 60 seconds
    const intervalTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshNotes();
      }
    }, 60000);

    return () => {
      isMountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(ADMIN_NOTES_UPDATED_EVENT, onAdminNotesUpdated);
      window.clearInterval(intervalTimer);

      if (channel) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  }, [isLoggedIn, user?.id, refreshNotes]);

  // Calculate unread count (notes with read_at === null)
  const unreadCount = notes.filter((n) => !n.read_at).length;

  return {
    notes,
    loading,
    unreadCount,
    activePopupNote,
    dismissCurrentPopup,
    markSeen,
    markAllRead,
    refreshNotes,
    sheetOpen,
    setSheetOpen,
  };
}

