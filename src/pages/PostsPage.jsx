import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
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
import { EmptyState, PostFeedSkeleton } from '../components/ui';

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
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // FAB hide/show on scroll
  const [fabVisible, setFabVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  // Realtime "New posts" pill
  const [hasNewPostsPill, setHasNewPostsPill] = useState(false);

  // Pull-to-refresh touch state
  const [pullY, setPullY] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const touchStartYRef = useRef(0);

  // Sentinel for infinite scroll IntersectionObserver
  const sentinelRef = useRef(null);
  const loadingMoreRef = useRef(false);
  loadingMoreRef.current = loadingMore;
  const hasMoreRef = useRef(false);
  hasMoreRef.current = hasMore;
  const postsRef = useRef([]);
  postsRef.current = posts;

  // Track window scroll for FAB hide/reveal
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop;
      const delta = currentY - lastScrollYRef.current;

      if (delta > 10 && currentY > 60) {
        // Scrolling down -> hide FAB
        setFabVisible(false);
      } else if (delta < -8) {
        // Scrolling up -> show FAB
        setFabVisible(true);
      }
      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch feed (cursor-based pagination, 20 per page)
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
      setHasNewPostsPill(false);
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
      setRefreshing(false);
      setPullY(0);
      setIsPulling(false);
    }
  }, []);

  useEffect(() => {
    fetchFeed(null);
  }, [fetchFeed]);

  // Realtime subscription for new posts
  useEffect(() => {
    if (!supabase) return undefined;

    const channel = supabase
      .channel('ksl-posts-feed-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          // If another user created a post, surface the "New posts" pill
          if (payload.new && payload.new.author_id !== user?.id) {
            setHasNewPostsPill(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  // IntersectionObserver for auto-pagination
  useEffect(() => {
    if (!sentinelRef.current) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMoreRef.current &&
          !loadingMoreRef.current &&
          postsRef.current.length > 0
        ) {
          const lastPost = postsRef.current[postsRef.current.length - 1];
          fetchFeed(lastPost);
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [fetchFeed]);

  // Pull-to-refresh touch handlers
  const handleTouchStart = (e) => {
    const currentScrollY = window.scrollY || document.documentElement.scrollTop;
    if (currentScrollY <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
      setIsPulling(true);
    }
  };

  const handleTouchMove = (e) => {
    if (!isPulling || refreshing) return;
    const currentScrollY = window.scrollY || document.documentElement.scrollTop;
    if (currentScrollY > 0) {
      setPullY(0);
      return;
    }

    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY > 0) {
      // Apply smooth resistance damping
      const damped = Math.min(75, deltaY * 0.4);
      setPullY(damped);
    }
  };

  const handleTouchEnd = () => {
    if (!isPulling || refreshing) return;
    setIsPulling(false);
    if (pullY >= 50) {
      setRefreshing(true);
      fetchFeed(null);
    } else {
      setPullY(0);
    }
  };

  // Likes handling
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
      // Rollback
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

  // Caption update handling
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

  // Delete post handling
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
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="min-h-full pb-28 sm:pb-32 overscroll-y-contain relative"
    >
      {/* 1. SLIM STICKY HEADER: No "KSL Moments" badge, no intro paragraph */}
      <header className="sticky top-0 z-20 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--border)] px-4 py-2 flex items-center justify-between min-h-[52px]">
        <h1 className="font-display font-bold text-lg sm:text-xl text-[var(--text)] tracking-tight">
          Photo posts
        </h1>

        <button
          type="button"
          onClick={() => {
            if (loading || refreshing) return;
            fetchFeed(null);
          }}
          disabled={loading || refreshing}
          aria-label="Refresh photo feed"
          className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-5 h-5 shrink-0 ${
              loading || refreshing ? 'animate-spin text-[var(--primary)]' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </header>

      {/* Pull to refresh visual indicator */}
      {pullY > 0 || refreshing ? (
        <div
          style={{ height: `${refreshing ? 48 : pullY}px` }}
          className="w-full flex items-center justify-center overflow-hidden transition-all duration-150"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            <RefreshCw
              style={{
                transform: refreshing ? undefined : `rotate(${pullY * 4}deg)`,
              }}
              className={`w-4 h-4 ${refreshing ? 'animate-spin text-[var(--primary)]' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? 'Refreshing...' : pullY >= 50 ? 'Release to refresh' : 'Pull to refresh'}</span>
          </div>
        </div>
      ) : null}

      {/* Floating "New posts" Realtime Pill */}
      {hasNewPostsPill ? (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 animate-bounce">
          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              fetchFeed(null);
            }}
            className="px-4 py-1.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] shadow-ksl-md font-bold text-xs flex items-center gap-1.5 cursor-pointer hover:opacity-95 transition-opacity"
          >
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New posts</span>
          </button>
        </div>
      ) : null}

      {/* Alert / Errors */}
      {actionError ? (
        <div className="mx-3 sm:mx-auto max-w-xl mt-3">
          <div
            role="alert"
            className="rounded-2xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/20 p-3.5 text-xs font-semibold text-[var(--accent-red)] break-words"
          >
            <p>{actionError.message}</p>
          </div>
        </div>
      ) : null}

      {/* Main Feed Content */}
      <div className="pt-3 space-y-4">
        {error ? (
          <div className="mx-3 sm:mx-auto max-w-xl text-center p-8 rounded-[20px] bg-[var(--surface)] border border-[var(--border)] space-y-3">
            <p className="text-sm font-semibold text-[var(--accent-red)]">{error.message}</p>
            <button
              type="button"
              onClick={() => fetchFeed(null)}
              className="min-h-[44px] px-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-semibold text-xs inline-flex items-center gap-2 cursor-pointer hover:opacity-95 transition-opacity"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : loading && posts.length === 0 ? (
          <PostFeedSkeleton count={2} />
        ) : posts.length === 0 ? (
          <div className="mx-3 sm:mx-auto max-w-xl pt-6">
            <EmptyState
              illustration="photos"
              title="No photos yet"
              description={
                canPost
                  ? 'Be the first to share a hangout photo with KSL Kutumba Samithi!'
                  : 'No photos have been shared yet. Check back soon!'
              }
              action={
                canPost ? (
                  <Link
                    to="/posts/new"
                    className="min-h-[44px] px-5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-semibold text-xs inline-flex items-center gap-2 cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Share first photo</span>
                  </Link>
                ) : null
              }
            />
          </div>
        ) : (
          <>
            {posts.map((post, index) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={user?.id}
                signedUrlMap={signedUrls}
                isFirstImage={index === 0}
                onToggleLike={handleToggleLike}
                onUpdateCaption={handleUpdateCaption}
                onRequestDelete={setDeleteTarget}
              />
            ))}

            {/* Pagination Sentinel & Loading Indicator */}
            <div ref={sentinelRef} className="py-4 flex justify-center min-h-[44px]">
              {loadingMore ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" aria-hidden="true" />
                  <span>Loading more photos...</span>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* 2. FLOATING ACTION BUTTON (FAB): 56px caramel circle, auto-hiding on scroll-down */}
      {canPost ? (
        <Link
          to="/posts/new"
          aria-label="Create new post"
          style={{
            bottom: 'calc(60px + env(safe-area-inset-bottom, 0px) + 16px)',
          }}
          className={`fixed right-4 sm:right-6 sm:bottom-6 z-30 w-14 h-14 rounded-full bg-[var(--primary)] text-[var(--on-primary)] shadow-[0_8px_20px_-4px_rgba(217,142,74,0.5)] hover:shadow-[0_12px_28px_-4px_rgba(217,142,74,0.65)] flex items-center justify-center transition-all duration-300 ease-out active:scale-95 ${
            fabVisible
              ? 'translate-y-0 opacity-100 pointer-events-auto'
              : 'translate-y-24 opacity-0 pointer-events-none'
          }`}
        >
          <Plus className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
        </Link>
      ) : null}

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
