import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Home, ImageOff, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { batchSignPostImagesDetailed, formatPostError } from '../lib/postHelpers';
import PostCard from '../components/PostCard';
import VisitorOtpLoginForm from '../components/VisitorOtpLoginForm';
import AuthLayout from '../layouts/AuthLayout';

export default function SharedPostPublicPage() {
  const { postId } = useParams();
  const { session, user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [signedUrls, setSignedUrls] = useState({});
  const [loadingPost, setLoadingPost] = useState(true);
  const [postError, setPostError] = useState(null);
  const [notFound, setNotFound] = useState(false);

  // Fetch post when authenticated
  const fetchSharedPost = useCallback(async () => {
    if (!supabase || !postId || !session) return;
    setLoadingPost(true);
    setPostError(null);
    setNotFound(false);

    try {
      const { data, error } = await supabase.rpc('get_post_by_id', {
        p_post_id: postId,
      });

      if (error) {
        if (error.code === '22P02' || error.code === 'PGRST116') {
          setNotFound(true);
        } else {
          setPostError(formatPostError(error, 'Could not load this post.'));
        }
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row || !row.id) {
        setNotFound(true);
        return;
      }

      const { urls } = await batchSignPostImagesDetailed([row]);
      setPost(row);
      setSignedUrls(urls);
    } catch (err) {
      setPostError(formatPostError(err, 'Failed to load photo post.'));
    } finally {
      setLoadingPost(false);
    }
  }, [postId, session]);

  useEffect(() => {
    if (session) {
      fetchSharedPost();
    }
  }, [session, fetchSharedPost]);

  // Likes handling
  async function handleToggleLike(targetPost) {
    if (!session || !user?.id) return;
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
    }
  }

  // 1. Auth loading state
  if (authLoading) {
    return (
      <AuthLayout showHome={false}>
        <div className="flex flex-col items-center justify-center py-24 text-[var(--muted)] gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" aria-hidden="true" />
          <p className="text-xs font-semibold">Checking your access...</p>
        </div>
      </AuthLayout>
    );
  }

  // 2. Unauthenticated: Render visitor login form (Zero anonymous data leak)
  if (!session) {
    return (
      <AuthLayout showHome={true}>
        <div className="py-6 sm:py-10">
          <VisitorOtpLoginForm
            title="A friend shared a photo with you"
            subtitle="Log in as a visitor to see it"
            onSuccess={() => {
              // Session hydration in useAuth will trigger re-render
            }}
          />
        </div>
      </AuthLayout>
    );
  }

  // 3. Authenticated: Render Single-Post View
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] pb-16 safe-top safe-bottom safe-x">
      {/* Top navigation bar */}
      <header className="sticky top-0 z-20 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--border)] px-4 py-2.5 flex items-center justify-between max-w-xl mx-auto">
        <Link
          to="/posts"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--muted)] hover:text-[var(--text)] min-h-[44px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>More posts</span>
        </Link>
        <Link
          to="/"
          aria-label="Home"
          className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
        >
          <Home className="w-5 h-5" />
        </Link>
      </header>

      <main className="max-w-xl mx-auto pt-4 px-2">
        {loadingPost ? (
          <div className="flex flex-col items-center justify-center py-24 text-[var(--muted)] gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" aria-hidden="true" />
            <p className="text-xs font-semibold">Loading photo...</p>
          </div>
        ) : notFound || !post ? (
          <div className="text-center p-8 space-y-4 max-w-sm mx-auto my-12 rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm">
            <div className="w-12 h-12 rounded-full bg-[var(--surface-2)] flex items-center justify-center mx-auto text-[var(--muted)]">
              <ImageOff className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display font-bold text-base text-[var(--text)]">
                This post is not available
              </h2>
              <p className="text-xs text-[var(--muted)]">
                It may have been removed or the link is invalid.
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-ksl-sm cursor-pointer hover:opacity-95 transition-opacity"
            >
              <Home className="w-4 h-4" />
              <span>Go to Home</span>
            </Link>
          </div>
        ) : (
          <PostCard
            post={post}
            currentUserId={user?.id}
            signedUrlMap={signedUrls}
            isDetail={true}
            isFirstImage={true}
            onToggleLike={handleToggleLike}
          />
        )}
      </main>
    </div>
  );
}

