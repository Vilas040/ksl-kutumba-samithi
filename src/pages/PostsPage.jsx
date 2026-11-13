import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Camera,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { hasRequiredRole } from '../lib/authHelpers';
import {
  POSTS_PAGE_SIZE,
  batchSignPostImagesDetailed,
  formatPostError,
} from '../lib/postHelpers';
import PostCard from '../components/PostCard';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  EmptyState,
  PageHeader,
  PostFeedSkeleton,
  getButtonClasses,
} from '../components/ui';

export default function PostsPage() {
  const { session, user, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canPost = hasRequiredRole(role, 'member');

  const [posts, setPosts] = useState([]);
  const [signedUrls, setSignedUrls] = useState({});
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null); // { message, code } | null
  const [actionError, setActionError] = useState(null); // { message, code } | null

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchFeed = useCallback(async (cursorPost = null) => {
    if (!supabase) {
      setError({ message: 'App is not connected right now.', code: 'NO_CLIENT' });
      setLoading(false);
      return;
    }

    const isLoadMore = Boolean(cursorPost);
    if (isLoadMore) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError(null);
      setActionError(null);
    }

    try {
      const { data, error: rpcError } = await supabase.rpc('get_posts_feed', {
        p_cursor_created_at: cursorPost?.created_at || null,
        p_cursor_id: cursorPost?.id || null,
        p_limit: POSTS_PAGE_SIZE + 1,
      });

      if (rpcError) {
        setError(
          formatPostError(
            rpcError,
            'Could not load photo posts right now. Please try again.'
          )
        );
        return;
      }

      const rows = Array.isArray(data) ? data : [];
      const moreAvailable = rows.length > POSTS_PAGE_SIZE;
      const pageRows = moreAvailable ? rows.slice(0, POSTS_PAGE_SIZE) : rows;

      const { urls: nextUrls, error: signErr } =
        await batchSignPostImagesDetailed(pageRows);
      setSignedUrls((prev) => (isLoadMore ? { ...prev, ...nextUrls } : nextUrls));
      setPosts((prev) => (isLoadMore ? [...prev, ...pageRows] : pageRows));
      setHasMore(moreAvailable);
      if (signErr) {
        setActionError(signErr);
      }
    } catch (err) {
      setError(
        formatPostError(
          err,
          'Could not load photo posts. Check your internet connection.'
        )
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchFeed(null);
  }, [fetchFeed]);

  async function handleToggleLike(post) {
    if (!session || !user?.id) {
      navigate(`/login?returnTo=${encodeURIComponent(location.pathname)}`, {
        state: { from: location },
      });
      return;
    }

    setActionError(null);
    const wasLiked = Boolean(post.liked_by_me);
    const prevCount = Number(post.like_count ?? 0);
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    // Optimistic update
    setPosts((prev) =>
      prev.map((item) =>
        item.id === post.id
          ? { ...item, liked_by_me: nextLiked, like_count: nextCount }
          : item
      )
    );

    const { error: likeErr } = nextLiked
      ? await supabase
          .from('post_likes')
          .insert({ post_id: post.id, user_id: user.id })
      : await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', user.id);

    if (likeErr) {
      // Roll back
      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id
            ? { ...item, liked_by_me: wasLiked, like_count: prevCount }
            : item
        )
      );
      setActionError(
        formatPostError(
          likeErr,
          'Could not update like right now. Please try again.'
        )
      );
    }
  }

  async function handleUpdateCaption(postId, nextCaption) {
    if (!supabase || !user?.id) return false;
    setActionError(null);
    const { error: updErr } = await supabase
      .from('posts')
      .update({ caption: nextCaption })
      .eq('id', postId)
      .eq('author_id', user.id);

    if (updErr) {
      setActionError(formatPostError(updErr, 'Could not update that caption.'));
      return false;
    }

    setPosts((prev) =>
      prev.map((item) =>
        item.id === postId ? { ...item, caption: nextCaption } : item
      )
    );
    return true;
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !supabase || !user?.id || deleting) return;
    setDeleting(true);
    setActionError(null);

    try {
      const storagePaths = (deleteTarget.images || [])
        .map((img) => img?.storage_path)
        .filter(Boolean);

      const { data: deletedRows, error: delErr } = await supabase
        .from('posts')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('author_id', user.id)
        .select('id');

      if (delErr || !deletedRows || deletedRows.length === 0) {
        setActionError(
          formatPostError(
            delErr,
            'Could not delete that post. Only the author can delete it.'
          )
        );
        return;
      }

      if (storagePaths.length > 0) {
        await supabase.storage.from('post-images').remove(storagePaths);
      }

      setPosts((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="ksl-stagger max-w-2xl mx-auto space-y-5">
      <PageHeader
        kicker="KSL Moments"
        kickerIcon={Camera}
        kickerVariant="saffron"
        title="Photo Posts"
        subtitle={
          canPost
            ? 'Share hangout photos, drop likes, and catch up with the group.'
            : 'Browse group memories, drop likes, and join the conversation in comments.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => fetchFeed(null)}
              disabled={loading}
              aria-label="Refresh posts"
              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
            >
              <RefreshCw
                className={`w-5 h-5 shrink-0 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {canPost ? (
              <Link
                to="/posts/new"
                className={getButtonClasses({ variant: 'primary', size: 'sm' })}
              >
                <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>New post</span>
              </Link>
            ) : null}
          </>
        }
      />

      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 text-sm font-semibold text-[var(--ksl-danger-text)] break-words space-y-1"
        >
          <p>{actionError.message}</p>
          {actionError.code ? (
            <p className="text-xs opacity-75 font-mono">Code: {actionError.code}</p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-6 text-center space-y-3"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--ksl-danger-text)] break-words">
              {error.message}
            </p>
            {error.code ? (
              <p className="text-xs opacity-75 font-mono text-[var(--ksl-danger-text)]">
                Code: {error.code}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => fetchFeed(null)}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            <RefreshCw className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      ) : loading ? (
        <PostFeedSkeleton count={2} />
      ) : posts.length === 0 ? (
        <EmptyState
          illustration="photos"
          title="No photo posts yet"
          description={
            canPost
              ? 'Be the first to share a hangout photo with KSL Kutumba Samithi!'
              : 'No photos have been shared yet. Check back soon!'
          }
          action={
            canPost ? (
              <Link
                to="/posts/new"
                className={getButtonClasses({ variant: 'primary' })}
              >
                <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Share first photo</span>
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="space-y-5">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={user?.id}
              signedUrlMap={signedUrls}
              onToggleLike={handleToggleLike}
              onUpdateCaption={handleUpdateCaption}
              onRequestDelete={setDeleteTarget}
            />
          ))}

          {hasMore ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => fetchFeed(posts[posts.length - 1])}
                className={getButtonClasses({ variant: 'secondary' })}
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
                    <span>Loading more...</span>
                  </>
                ) : (
                  <span>Load more</span>
                )}
              </button>
            </div>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this post?"
        message="This permanently removes the post, its comments, likes, and uploaded photos."
        confirmLabel="Yes, delete"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
