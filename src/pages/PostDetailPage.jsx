import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import {
  MAX_COMMENT_LENGTH,
  batchSignPostImagesDetailed,
  formatPostError,
  formatPostTime,
} from '../lib/postHelpers';
import Avatar from '../components/Avatar';
import PostCard from '../components/PostCard';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  Card,
  CONTROL_INPUT_CLASSES,
  PostFeedSkeleton,
  getButtonClasses,
} from '../components/ui';

export default function PostDetailPage() {
  const { id } = useParams();
  const { session, user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [post, setPost] = useState(null);
  const [signedUrls, setSignedUrls] = useState({});
  const [comments, setComments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // { message, code } | null
  const [commentsLoadError, setCommentsLoadError] = useState(null);
  const [notFound, setNotFound] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [commentError, setCommentError] = useState(null);

  const [deletePostOpen, setDeletePostOpen] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);

  const [deleteCommentTarget, setDeleteCommentTarget] = useState(null);
  const [deletingComment, setDeletingComment] = useState(false);

  const loadPostAndComments = useCallback(async () => {
    if (!supabase || !id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setCommentsLoadError(null);
    setNotFound(false);

    try {
      const [postRes, commentsRes] = await Promise.all([
        supabase.rpc('get_post_by_id', { p_post_id: id }),
        supabase
          .from('post_comments')
          .select(
            'id, post_id, author_id, body, created_at, profiles:author_id(display_name, avatar_url)'
          )
          .eq('post_id', id)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true }),
      ]);

      if (postRes.error) {
        if (postRes.error.code === '22P02') {
          setNotFound(true);
          return;
        }
        setError(
          formatPostError(postRes.error, 'Could not load this post right now.')
        );
        return;
      }

      const row = Array.isArray(postRes.data) ? postRes.data[0] : postRes.data;
      if (!row) {
        setNotFound(true);
        return;
      }

      const { urls, error: signErr } = await batchSignPostImagesDetailed([row]);
      setPost(row);
      setSignedUrls(urls);
      if (signErr) {
        setError(signErr);
      }
      if (commentsRes.error) {
        setComments([]);
        setCommentsLoadError(
          formatPostError(
            commentsRes.error,
            'Could not load comments right now.'
          )
        );
      } else {
        setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
      }
    } catch (err) {
      setError(
        formatPostError(
          err,
          'Could not load this post. Check your internet connection.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadPostAndComments();
  }, [loadPostAndComments]);

  async function handleToggleLike(targetPost) {
    if (!session || !user?.id) {
      navigate(`/login?returnTo=${encodeURIComponent(location.pathname)}`, {
        state: { from: location },
      });
      return;
    }

    const wasLiked = Boolean(targetPost.liked_by_me);
    const prevCount = Number(targetPost.like_count ?? 0);
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    setPost((prev) =>
      prev ? { ...prev, liked_by_me: nextLiked, like_count: nextCount } : prev
    );

    const { error: likeErr } = nextLiked
      ? await supabase
          .from('post_likes')
          .insert({ post_id: targetPost.id, user_id: user.id })
      : await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', targetPost.id)
          .eq('user_id', user.id);

    if (likeErr) {
      setPost((prev) =>
        prev ? { ...prev, liked_by_me: wasLiked, like_count: prevCount } : prev
      );
      setError(formatPostError(likeErr, 'Could not update like right now.'));
    }
  }

  async function handleUpdateCaption(postId, nextCaption) {
    if (!supabase || !user?.id) return false;
    const { error: updErr } = await supabase
      .from('posts')
      .update({ caption: nextCaption })
      .eq('id', postId)
      .eq('author_id', user.id);

    if (updErr) return false;
    setPost((prev) => (prev ? { ...prev, caption: nextCaption } : prev));
    return true;
  }

  async function handleConfirmDeletePost() {
    if (!post || !supabase || !user?.id || deletingPost) return;
    setDeletingPost(true);
    try {
      const storagePaths = (post.images || [])
        .map((img) => img?.storage_path)
        .filter(Boolean);

      const { data: deletedRows, error: delErr } = await supabase
        .from('posts')
        .delete()
        .eq('id', post.id)
        .eq('author_id', user.id)
        .select('id');

      if (delErr || !deletedRows || deletedRows.length === 0) {
        setError(formatPostError(delErr, 'Could not delete this post.'));
        return;
      }

      if (storagePaths.length > 0) {
        await supabase.storage.from('post-images').remove(storagePaths);
      }

      navigate('/posts', { replace: true });
    } finally {
      setDeletingPost(false);
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!post || !supabase || !user?.id || sendingComment) return;

    setCommentError(null);
    const cleanBody = commentText.trim();
    if (!cleanBody) {
      setCommentError({ message: 'Write a comment first.', code: null });
      return;
    }
    if (cleanBody.length > MAX_COMMENT_LENGTH) {
      setCommentError({
        message: `Comment must be under ${MAX_COMMENT_LENGTH} characters.`,
        code: null,
      });
      return;
    }

    setSendingComment(true);
    try {
      const { data, error: insErr } = await supabase
        .from('post_comments')
        .insert({
          post_id: post.id,
          author_id: user.id,
          body: cleanBody,
        })
        .select('id, post_id, author_id, body, created_at')
        .single();

      if (insErr) {
        setCommentError(
          formatPostError(
            insErr,
            'Could not post your comment right now. Please try again.'
          )
        );
        return;
      }

      const nextComment = {
        ...data,
        profiles: {
          display_name: profile?.display_name || 'You',
          avatar_url: profile?.avatar_url || null,
        },
      };

      setComments((prev) => [...prev, nextComment]);
      setPost((prev) =>
        prev ? { ...prev, comment_count: Number(prev.comment_count ?? 0) + 1 } : prev
      );
      setCommentText('');
    } finally {
      setSendingComment(false);
    }
  }

  async function handleConfirmDeleteComment() {
    if (!deleteCommentTarget || !supabase || deletingComment) return;
    setDeletingComment(true);
    setCommentError(null);

    try {
      const { data: deletedRows, error: delErr } = await supabase
        .from('post_comments')
        .delete()
        .eq('id', deleteCommentTarget.id)
        .select('id');

      if (delErr || !deletedRows || deletedRows.length === 0) {
        setCommentError(
          formatPostError(delErr, 'Could not delete that comment.')
        );
        return;
      }

      setComments((prev) => prev.filter((c) => c.id !== deleteCommentTarget.id));
      setPost((prev) =>
        prev
          ? {
              ...prev,
              comment_count: Math.max(0, Number(prev.comment_count ?? 1) - 1),
            }
          : prev
      );
      setDeleteCommentTarget(null);
    } finally {
      setDeletingComment(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <PostFeedSkeleton count={1} />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="max-w-xl mx-auto py-6">
        <Card padding="p-6 sm:p-8" className="text-center space-y-4">
          <h1 className="text-xl font-semibold text-[var(--ksl-text-primary)]">
            Post not found
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)]">
            This photo post may have been deleted or the link is no longer valid.
          </p>
          <div className="flex justify-center">
            <Link to="/posts" className={getButtonClasses({ variant: 'primary' })}>
              <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Back to Posts</span>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <Link to="/posts" className={getButtonClasses({ variant: 'secondary', size: 'sm' })}>
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Back to Posts</span>
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 text-sm font-semibold text-[var(--ksl-danger-text)] break-words space-y-1"
        >
          <p>{error.message}</p>
          {error.code ? (
            <p className="text-xs opacity-75 font-mono">Code: {error.code}</p>
          ) : null}
        </div>
      ) : null}

      {post ? (
        <>
          <PostCard
            post={post}
            currentUserId={user?.id}
            signedUrlMap={signedUrls}
            isDetail
            onToggleLike={handleToggleLike}
            onUpdateCaption={handleUpdateCaption}
            onRequestDelete={() => setDeletePostOpen(true)}
          />

          {/* Comments */}
          <Card as="section" padding="p-4 sm:p-6" className="space-y-4">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
                Comments ({comments.length})
              </h2>
            </div>

            {commentsLoadError ? (
              <div
                role="alert"
                className="rounded-xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ksl-danger-text)] break-words space-y-0.5"
              >
                <p>{commentsLoadError.message}</p>
                {commentsLoadError.code ? (
                  <p className="text-xs opacity-75 font-mono">
                    Code: {commentsLoadError.code}
                  </p>
                ) : null}
              </div>
            ) : comments.length === 0 ? (
              <p className="text-sm text-[var(--ksl-text-secondary)] py-2">
                No comments yet. Be the first to say something!
              </p>
            ) : (
              <ul className="space-y-3">
                {comments.map((comment) => {
                  const canDelete =
                    Boolean(user?.id) &&
                    (comment.author_id === user.id || post.author_id === user.id);
                  const authorName =
                    comment.profiles?.display_name || 'KSL Friend';
                  const authorAvatar = comment.profiles?.avatar_url || null;

                  return (
                    <li
                      key={comment.id}
                      className="rounded-2xl bg-[var(--ksl-bg)] border border-[var(--ksl-border)] p-3.5 flex items-start justify-between gap-3 min-w-0"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <Avatar
                          src={authorAvatar}
                          name={authorName}
                          sizeClass="w-9 h-9 text-sm"
                          roundedClass="rounded-full"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-bold text-sm text-[var(--ksl-text-primary)] break-words">
                              {authorName}
                            </span>
                            <span className="text-xs text-[var(--ksl-text-secondary)]">
                              {formatPostTime(comment.created_at)}
                            </span>
                          </div>
                          <p className="text-sm text-[var(--ksl-text-primary)] leading-relaxed whitespace-pre-wrap break-words">
                            {comment.body}
                          </p>
                        </div>
                      </div>

                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => setDeleteCommentTarget(comment)}
                          aria-label="Delete comment"
                          className={getButtonClasses({ variant: 'dangerSoft', size: 'icon', className: 'shrink-0' })}
                        >
                          <Trash2 className="w-5 h-5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Add Comment Composer */}
            <form onSubmit={handleAddComment} className="space-y-3 pt-2 border-t border-[var(--ksl-border)]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="comment-input"
                    className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
                  >
                    Add a comment
                  </label>
                  <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
                    {commentText.length} / {MAX_COMMENT_LENGTH}
                  </span>
                </div>
                <textarea
                  id="comment-input"
                  rows={2}
                  maxLength={MAX_COMMENT_LENGTH}
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    if (commentError) setCommentError(null);
                  }}
                  onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
                  placeholder="Write a comment..."
                  className={`${CONTROL_INPUT_CLASSES} min-h-[52px]`}
                />
              </div>

              {commentError ? (
                <div
                  role="alert"
                  className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-3.5 py-2.5 break-words space-y-0.5"
                >
                  <p>{commentError.message}</p>
                  {commentError.code ? (
                    <p className="text-xs opacity-75 font-mono">
                      Code: {commentError.code}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={sendingComment || !commentText.trim()}
                className={getButtonClasses({
                  variant: 'primary',
                  className: 'w-full sm:w-auto',
                })}
              >
                {sendingComment ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>Post comment</span>
                  </>
                )}
              </button>
            </form>
          </Card>
        </>
      ) : null}

      <ConfirmDialog
        open={deletePostOpen}
        title="Delete this post?"
        message="This permanently removes the post, its comments, likes, and uploaded photos."
        confirmLabel="Yes, delete"
        destructive
        busy={deletingPost}
        onConfirm={handleConfirmDeletePost}
        onCancel={() => {
          if (!deletingPost) setDeletePostOpen(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteCommentTarget)}
        title="Delete this comment?"
        message="This comment will be removed permanently."
        confirmLabel="Yes, delete"
        destructive
        busy={deletingComment}
        onConfirm={handleConfirmDeleteComment}
        onCancel={() => {
          if (!deletingComment) setDeleteCommentTarget(null);
        }}
      />
    </div>
  );
}
