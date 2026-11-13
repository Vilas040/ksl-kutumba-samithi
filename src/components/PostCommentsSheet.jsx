import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Send, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useScrollLock } from '../hooks/useScrollLock';
import Avatar from './Avatar';
import ConfirmDialog from './ConfirmDialog';
import { formatPostError, formatPostTime, MAX_COMMENT_LENGTH } from '../lib/postHelpers';

export default function PostCommentsSheet({
  postId,
  postAuthorId,
  open,
  onClose,
  onCommentCountChange,
}) {
  const { user, profile } = useAuth();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [commentText, setCommentText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [viewportBottomOffset, setViewportBottomOffset] = useState(0);
  const commentsEndRef = useRef(null);
  const inputRef = useRef(null);
  const sheetRef = useRef(null);

  // Keyboard offset tracking via visualViewport
  useEffect(() => {
    if (!open) return undefined;

    const handleViewportChange = () => {
      if (!window.visualViewport) return;
      const vv = window.visualViewport;
      // Calculate how much keyboard has pushed the viewport up
      const offset = window.innerHeight - (vv.height + vv.offsetTop);
      setViewportBottomOffset(Math.max(0, Math.round(offset)));
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
      handleViewportChange();
    }

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
    };
  }, [open]);

  useScrollLock(open);

  // Handle Escape key
  useEffect(() => {
    if (!open) return undefined;

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Fetch comments
  const fetchComments = useCallback(async () => {
    if (!supabase || !postId) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchErr } = await supabase
        .from('post_comments')
        .select('id, post_id, author_id, body, created_at, profiles:author_id(display_name, avatar_url)')
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });

      if (fetchErr) {
        setError(formatPostError(fetchErr, 'Could not load comments right now.'));
      } else {
        setComments(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      setError(formatPostError(err, 'Failed to fetch comments.'));
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    if (open) {
      fetchComments();
      setTimeout(() => inputRef.current?.focus(), 300);
    } else {
      setCommentText('');
      setSendError('');
    }
  }, [open, fetchComments]);

  // Submit comment
  async function handleSendComment(e) {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean || !user?.id || !supabase || sending) return;

    if (clean.length > MAX_COMMENT_LENGTH) {
      setSendError(`Keep comments under ${MAX_COMMENT_LENGTH} characters.`);
      return;
    }

    setSending(true);
    setSendError('');

    const tempId = `temp-${Date.now()}`;
    const optimisticRow = {
      id: tempId,
      post_id: postId,
      author_id: user.id,
      body: clean,
      created_at: new Date().toISOString(),
      profiles: {
        display_name: profile?.display_name || user.email || 'You',
        avatar_url: profile?.avatar_url || null,
      },
    };

    setComments((prev) => [...prev, optimisticRow]);
    setCommentText('');
    onCommentCountChange?.((prev) => Math.max(0, (Number(prev) || 0) + 1));

    // Scroll to bottom
    setTimeout(() => {
      commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);

    try {
      const { data, error: insErr } = await supabase
        .from('post_comments')
        .insert({
          post_id: postId,
          author_id: user.id,
          body: clean,
        })
        .select('id, post_id, author_id, body, created_at, profiles:author_id(display_name, avatar_url)')
        .single();

      if (insErr) {
        // Rollback
        setComments((prev) => prev.filter((c) => c.id !== tempId));
        onCommentCountChange?.((prev) => Math.max(0, (Number(prev) || 0) - 1));
        setCommentText(clean);
        setSendError(formatPostError(insErr, 'Could not post your comment.').message);
      } else if (data) {
        setComments((prev) => prev.map((c) => (c.id === tempId ? data : c)));
      }
    } catch (err) {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      onCommentCountChange?.((prev) => Math.max(0, (Number(prev) || 0) - 1));
      setCommentText(clean);
      setSendError(formatPostError(err, 'Failed to post comment.').message);
    } finally {
      setSending(false);
    }
  }

  // Delete comment
  async function handleConfirmDelete() {
    if (!deleteTarget || !supabase || deleting) return;
    setDeleting(true);

    try {
      const { error: delErr } = await supabase
        .from('post_comments')
        .delete()
        .eq('id', deleteTarget.id);

      if (!delErr) {
        setComments((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        onCommentCountChange?.((prev) => Math.max(0, (Number(prev) || 0) - 1));
        setDeleteTarget(null);
      }
    } finally {
      setDeleting(false);
    }
  }

  if (!open) return null;

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
      className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/60 backdrop-blur-xs transition-opacity duration-200 touch-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div
        ref={sheetRef}
        style={{
          maxHeight: '85dvh',
          paddingBottom: `${viewportBottomOffset}px`,
        }}
        className="w-full max-w-lg mx-auto bg-[var(--surface)] border-t border-[var(--border)] rounded-t-[28px] shadow-2xl flex flex-col overflow-hidden transition-all duration-150 touch-auto"
      >
        {/* Drag handle & Header */}
        <div className="pt-2.5 pb-2 px-4 flex flex-col items-center border-b border-[var(--border)] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--muted)]/40 mb-2" aria-hidden="true" />
          <div className="w-full flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[var(--text)]">
              Comments <span className="text-xs font-normal text-[var(--muted)]">({comments.length})</span>
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Comments List */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 min-h-[160px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-[var(--muted)] gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--primary)]" aria-hidden="true" />
              <p className="text-xs">Loading comments...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/20 text-[var(--accent-red)] text-xs text-center">
              {error.message}
            </div>
          ) : comments.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--muted)]">
              No comments yet. Say something friendly!
            </div>
          ) : (
            comments.map((comment) => {
              const authorProfile = comment.profiles || {};
              const authorName = authorProfile.display_name || 'KSL Friend';
              const canDelete =
                user?.id && (comment.author_id === user.id || postAuthorId === user.id);

              return (
                <div key={comment.id} className="flex items-start gap-3 group">
                  <Avatar
                    src={authorProfile.avatar_url}
                    name={authorName}
                    sizeClass="w-8 h-8 text-xs shrink-0 mt-0.5"
                    roundedClass="rounded-full"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-xs text-[var(--text)] truncate">
                        {authorName}
                      </span>
                      <span className="text-[10px] text-[var(--muted)] shrink-0">
                        {formatPostTime(comment.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--text)] whitespace-pre-wrap break-words leading-relaxed mt-0.5">
                      {comment.body}
                    </p>
                  </div>
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(comment)}
                      aria-label="Delete comment"
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 text-[var(--muted)] hover:text-[var(--accent-red)] transition-opacity cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
          <div ref={commentsEndRef} />
        </div>

        {/* Pinned Input Form */}
        <div className="p-3 border-t border-[var(--border)] bg-[var(--surface)] shrink-0 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))]">
          {sendError ? (
            <p className="text-xs text-[var(--accent-red)] mb-2 px-1">{sendError}</p>
          ) : null}
          <form onSubmit={handleSendComment} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Add a comment..."
              maxLength={MAX_COMMENT_LENGTH}
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] transition-colors"
            />
            <button
              type="submit"
              disabled={sending || !commentText.trim()}
              aria-label="Send comment"
              className="w-11 h-11 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center disabled:opacity-40 transition-opacity cursor-pointer shrink-0"
            >
              {sending ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete comment?"
        message="This permanently deletes this comment."
        confirmLabel="Delete"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

