import React, { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import PostImageViewerModal from './PostImageViewerModal';
import PostCommentsSheet from './PostCommentsSheet';
import PostShareSheet from './PostShareSheet';
import { CONTROL_INPUT_CLASSES, getButtonClasses } from './ui';
import { useAuth } from '../hooks/useAuth';
import { hasRequiredRole } from '../lib/authHelpers';
import {
  MAX_CAPTION_LENGTH,
  formatPostTime,
  sharePostLink,
} from '../lib/postHelpers';

// In-memory cache of measured aspect ratios for posts without DB dimensions
const globalRatioCache = new Map();

const MIN_RATIO = 1 / 1.6; // 0.625 (tall limit)
const MAX_RATIO = 2.4;     // (wide limit)

function PostCard({
  post,
  currentUserId,
  signedUrlMap = {},
  isDetail = false,
  isFirstImage = false,
  onToggleLike,
  onUpdateCaption,
  onRequestDelete,
}) {
  const isOwner = Boolean(currentUserId && post?.author_id === currentUserId);
  const images = Array.isArray(post?.images) ? post.images : [];

  const { role } = useAuth();
  const canShare = hasRequiredRole(role, 'member');

  // Share sheet & toast state
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Likes and comments state
  const [localCommentCount, setLocalCommentCount] = useState(
    Number(post?.comment_count ?? 0)
  );

  // Comments sheet state
  const [commentsOpen, setCommentsOpen] = useState(false);

  // Full-screen viewer state
  const [viewerOpen, setViewerOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  // Heart burst animation state (double-tap)
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const heartBurstTimerRef = useRef(null);
  const lastTapTimeRef = useRef(0);

  // Caption expansion & editing
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(post?.caption || '');
  const [savingCaption, setSavingCaption] = useState(false);
  const [editError, setEditError] = useState('');

  // Share feedback
  const [shareFeedback, setShareFeedback] = useState(false);

  // Owner menu open
  const [menuOpen, setMenuOpen] = useState(false);

  // Carousel ref
  const scrollerRef = useRef(null);

  // Dynamic Aspect Ratio Measurement
  const primaryImg = images[activeSlide] || images[0];
  const initialWidth = post?.image_width || primaryImg?.width;
  const initialHeight = post?.image_height || primaryImg?.height;
  const cachedRatio = globalRatioCache.get(post?.id);

  const [measuredRatio, setMeasuredRatio] = useState(
    initialWidth && initialHeight
      ? initialWidth / initialHeight
      : cachedRatio || null
  );

  const handleImageLoad = useCallback(
    (e) => {
      const nw = e.currentTarget.naturalWidth;
      const nh = e.currentTarget.naturalHeight;
      if (nw && nh) {
        const r = nw / nh;
        globalRatioCache.set(post?.id, r);
        setMeasuredRatio((prev) => (prev ? prev : r));
      }
    },
    [post?.id]
  );

  // Determine clamped aspect ratio
  // If unknown, use 4/5 placeholder
  const activeRatio = measuredRatio || 4 / 5;
  const isOutOfRange = activeRatio < MIN_RATIO || activeRatio > MAX_RATIO;
  const clampedFrameRatio = Math.max(MIN_RATIO, Math.min(MAX_RATIO, activeRatio));

  // Double-tap on photo handler
  const handlePhotoClick = (e) => {
    const now = Date.now();
    if (now - lastTapTimeRef.current < 300) {
      // Double tap detected
      e.preventDefault();
      lastTapTimeRef.current = 0;

      // Only likes, never unlikes on double tap
      if (!post.liked_by_me && onToggleLike) {
        onToggleLike(post);
      }

      // Trigger heart burst
      setShowHeartBurst(true);
      if (heartBurstTimerRef.current) clearTimeout(heartBurstTimerRef.current);
      heartBurstTimerRef.current = setTimeout(() => {
        setShowHeartBurst(false);
      }, 700);
    } else {
      lastTapTimeRef.current = now;
      // Single tap after delay opens fullscreen viewer if not a double-tap
      setTimeout(() => {
        if (Date.now() - lastTapTimeRef.current >= 280 && lastTapTimeRef.current !== 0) {
          setViewerOpen(true);
        }
      }, 290);
    }
  };

  // Caption save
  async function handleSaveCaption(e) {
    e.preventDefault();
    if (!onUpdateCaption || savingCaption) return;
    setEditError('');
    const trimmed = captionDraft.trim();
    if (trimmed.length > MAX_CAPTION_LENGTH) {
      setEditError(`Keep captions under ${MAX_CAPTION_LENGTH} characters.`);
      return;
    }

    setSavingCaption(true);
    try {
      const ok = await onUpdateCaption(post.id, trimmed || null);
      if (ok) {
        setEditing(false);
        setMenuOpen(false);
      } else {
        setEditError('Could not save caption right now.');
      }
    } finally {
      setSavingCaption(false);
    }
  }

  // Share
  async function handleShare() {
    const outcome = await sharePostLink(post.id, post.author_name);
    if (outcome === 'copied' || outcome === 'shared') {
      setShareFeedback(true);
      setTimeout(() => setShareFeedback(false), 2000);
    }
  }

  // Gallery scroll
  function handleGalleryScroll() {
    const el = scrollerRef.current;
    if (!el || !el.clientWidth) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeSlide && idx >= 0 && idx < images.length) {
      setActiveSlide(idx);
    }
  }

  function goToSlide(nextIndex) {
    const el = scrollerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(images.length - 1, nextIndex));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setActiveSlide(clamped);
  }

  const currentImageUrl =
    images.length > 0
      ? signedUrlMap[images[activeSlide]?.storage_path] ||
        signedUrlMap[images[0]?.storage_path] ||
        ''
      : '';

  return (
    <>
      <article
        style={{
          contentVisibility: 'auto',
          containIntrinsicSize: '1px 550px',
        }}
        className="mx-3 sm:mx-auto max-w-xl rounded-[20px] bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm overflow-hidden"
      >
        {/* Top row: Avatar, name, time, more menu */}
        <div className="px-4 py-3 sm:px-5 flex items-center justify-between gap-3">
          <Link
            to={
              currentUserId && post.author_id === currentUserId
                ? '/profile'
                : `/members/${post.author_id}`
            }
            className="flex items-center gap-3 min-w-0 group"
          >
            <Avatar
              src={post.author_avatar_url}
              name={post.author_name}
              sizeClass="w-10 h-10 text-sm shrink-0"
              roundedClass="rounded-full"
            />
            <div className="min-w-0">
              <p className="font-semibold text-sm text-[var(--text)] truncate group-hover:text-[var(--primary)] transition-colors">
                {post.author_name || 'KSL Friend'}
              </p>
              <p className="text-xs text-[var(--muted)]">
                {formatPostTime(post.created_at)}
              </p>
            </div>
          </Link>

          {isOwner ? (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Post options"
                className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
              </button>

              {menuOpen ? (
                <div
                  className="absolute right-0 top-12 z-20 w-40 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-md py-1 overflow-hidden"
                  onBlur={() => setMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCaptionDraft(post.caption || '');
                      setEditError('');
                      setEditing(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 text-[var(--muted)]" />
                    <span>Edit caption</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRequestDelete?.(post);
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[var(--accent-red)] hover:bg-[var(--accent-red)]/10 flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete post</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Photo Frame (Edge to edge inside card) */}
        <div
          style={{
            aspectRatio: `${clampedFrameRatio}`,
          }}
          className={`relative w-full overflow-hidden select-none cursor-pointer flex items-center justify-center ${
            isOutOfRange ? 'bg-[var(--surface-2)]' : 'bg-[var(--surface)]'
          }`}
          onClick={handlePhotoClick}
        >
          {images.length === 1 ? (
            currentImageUrl ? (
              <img
                src={currentImageUrl}
                alt={post.caption || `Photo by ${post.author_name}`}
                loading={isFirstImage ? 'eager' : 'lazy'}
                fetchPriority={isFirstImage ? 'high' : 'auto'}
                decoding={isFirstImage ? 'sync' : 'async'}
                onLoad={handleImageLoad}
                style={{
                  aspectRatio: `${clampedFrameRatio}`,
                }}
                className={`w-full h-full transition-opacity duration-200 ${
                  isOutOfRange ? 'object-contain' : 'object-cover'
                }`}
              />
            ) : (
              <div className="w-full h-full ksl-skeleton flex items-center justify-center text-xs text-[var(--muted)]">
                Loading photo...
              </div>
            )
          ) : images.length > 1 ? (
            <div className="relative w-full h-full">
              <div
                ref={scrollerRef}
                onScroll={handleGalleryScroll}
                className="w-full h-full flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
                style={{
                  overscrollBehaviorX: 'contain',
                  overscrollBehaviorY: 'auto',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {images.map((img, idx) => {
                  const src = signedUrlMap[img.storage_path] || '';
                  return (
                    <div
                      key={img.id || `${img.storage_path}-${idx}`}
                      className={`w-full h-full shrink-0 snap-center flex items-center justify-center ${
                        isOutOfRange ? 'bg-[var(--surface-2)]' : 'bg-[var(--surface)]'
                      }`}
                    >
                      {src ? (
                        <img
                          src={src}
                          alt={
                            post.caption
                              ? `${post.caption} (${idx + 1} of ${images.length})`
                              : `Photo ${idx + 1} of ${images.length} by ${post.author_name}`
                          }
                          loading={isFirstImage && idx === 0 ? 'eager' : 'lazy'}
                          fetchPriority={isFirstImage && idx === 0 ? 'high' : 'auto'}
                          decoding={isFirstImage && idx === 0 ? 'sync' : 'async'}
                          onLoad={handleImageLoad}
                          style={{
                            aspectRatio: `${clampedFrameRatio}`,
                          }}
                          className={`w-full h-full ${
                            isOutOfRange ? 'object-contain' : 'object-cover'
                          }`}
                        />
                      ) : (
                        <div className="w-full h-full ksl-skeleton flex items-center justify-center text-xs text-[var(--muted)]">
                          Loading photo {idx + 1}...
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Photo Count Pill */}
              <span className="tabular-nums absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-white text-[11px] font-bold pointer-events-none">
                {activeSlide + 1}/{images.length}
              </span>

              {/* Prev / Next controls */}
              {activeSlide > 0 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToSlide(activeSlide - 1);
                  }}
                  aria-label="Previous photo"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
              ) : null}

              {activeSlide < images.length - 1 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToSlide(activeSlide + 1);
                  }}
                  aria-label="Next photo"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : (
            <div className="w-full h-full bg-[var(--surface-2)] flex items-center justify-center text-xs text-[var(--muted)]">
              No photo available
            </div>
          )}

          {/* Double-tap Floating Heart Burst Animation */}
          {showHeartBurst ? (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
              <Heart
                className="w-24 h-24 text-white fill-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.5)] ksl-heart-burst"
                aria-hidden="true"
              />
            </div>
          ) : null}
        </div>

        {/* Multi-image indicator dots */}
        {images.length > 1 ? (
          <div className="flex items-center justify-center gap-1.5 py-1.5 bg-[var(--surface)]">
            {images.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === activeSlide
                    ? 'w-4 bg-[var(--primary)]'
                    : 'w-1.5 bg-[var(--border)]'
                }`}
              />
            ))}
          </div>
        ) : null}

        {/* Action Bar (Below photo): Heart, Comment, Share */}
        <div className="px-2 py-1 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {/* Heart / Like Button */}
            <button
              type="button"
              onClick={() => onToggleLike?.(post)}
              aria-pressed={Boolean(post.liked_by_me)}
              aria-label={post.liked_by_me ? 'Unlike photo' : 'Like photo'}
              className="h-11 min-h-[44px] min-w-[44px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer active:scale-95 select-none"
            >
              <Heart
                className={`w-6 h-6 shrink-0 transition-transform duration-150 ${
                  post.liked_by_me
                    ? 'fill-[var(--accent-red)] text-[var(--accent-red)] ksl-heart-pop'
                    : 'text-[var(--text)]'
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums font-mono text-xs font-semibold text-[var(--text)]">
                {post.like_count ?? 0}
              </span>
            </button>

            {/* Comment Button */}
            <button
              type="button"
              onClick={() => {
                if (isDetail) {
                  document.getElementById('comments-section')?.scrollIntoView({ behavior: 'smooth' });
                } else {
                  setCommentsOpen(true);
                }
              }}
              aria-label={`Comments (${localCommentCount})`}
              className="h-11 min-h-[44px] min-w-[44px] px-2.5 rounded-full inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer active:scale-95 select-none"
            >
              <MessageCircle className="w-6 h-6 shrink-0 text-[var(--text)]" aria-hidden="true" />
              <span className="tabular-nums font-mono text-xs font-semibold text-[var(--text)]">
                {localCommentCount}
              </span>
            </button>

            {/* Share Button (members and admins only) */}
            {canShare ? (
              <button
                type="button"
                onClick={() => setShareSheetOpen(true)}
                aria-label="Share post"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer active:scale-95 select-none"
              >
                <Send
                  className="w-6 h-6 shrink-0 text-[var(--text)] transition-transform duration-150"
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </div>
        </div>

        {/* Likes line, Caption & Comments link */}
        <div className="px-4 pb-4 space-y-1.5 min-w-0">
          {Number(post.like_count ?? 0) > 0 ? (
            <p className="text-xs font-bold text-[var(--text)] tabular-nums">
              {post.like_count} {post.like_count === 1 ? 'like' : 'likes'}
            </p>
          ) : null}

          {/* Caption with 2-line clamp & "...more" */}
          {editing ? (
            <form onSubmit={handleSaveCaption} className="space-y-2 pt-1">
              <textarea
                rows={2}
                maxLength={MAX_CAPTION_LENGTH}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Write a caption..."
                className={`${CONTROL_INPUT_CLASSES} text-sm`}
              />
              {editError ? (
                <p className="text-xs font-semibold text-[var(--accent-red)]">{editError}</p>
              ) : null}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingCaption}
                  className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{savingCaption ? 'Saving...' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingCaption}
                  onClick={() => setEditing(false)}
                  className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>
            </form>
          ) : post.caption ? (
            <div className="text-sm text-[var(--text)] leading-relaxed break-words">
              <span className="font-semibold mr-1.5">{post.author_name}</span>
              {captionExpanded ? (
                <span>
                  <span className="whitespace-pre-wrap">{post.caption}</span>{' '}
                  <button
                    type="button"
                    onClick={() => setCaptionExpanded(false)}
                    className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer inline-block ml-1"
                  >
                    less
                  </button>
                </span>
              ) : (
                <span>
                  <span className="line-clamp-2 inline">{post.caption}</span>
                  {post.caption.length > 80 || post.caption.includes('\n') ? (
                    <button
                      type="button"
                      onClick={() => setCaptionExpanded(true)}
                      className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer inline-block ml-1"
                    >
                      ...more
                    </button>
                  ) : null}
                </span>
              )}
            </div>
          ) : null}

          {/* View all N comments button */}
          {!isDetail && localCommentCount > 0 ? (
            <button
              type="button"
              onClick={() => setCommentsOpen(true)}
              className="text-xs text-[var(--muted)] hover:text-[var(--text)] font-medium block pt-0.5 cursor-pointer"
            >
              View all {localCommentCount} {localCommentCount === 1 ? 'comment' : 'comments'}
            </button>
          ) : null}
        </div>
      </article>

      {/* Fullscreen Photo Viewer */}
      <PostImageViewerModal
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        src={currentImageUrl}
        alt={post.caption || `Photo by ${post.author_name}`}
        width={primaryImg?.width}
        height={primaryImg?.height}
        canShare={canShare}
        onShare={() => {
          setViewerOpen(false);
          setShareSheetOpen(true);
        }}
      />

      {/* Comments Bottom Sheet */}
      <PostCommentsSheet
        postId={post.id}
        postAuthorId={post.author_id}
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCommentCountChange={(next) => {
          setLocalCommentCount(next);
        }}
      />

      {/* Share Bottom Sheet (members and admins only) */}
      {canShare ? (
        <PostShareSheet
          open={shareSheetOpen}
          onClose={() => setShareSheetOpen(false)}
          post={post}
          thumbnailUrl={currentImageUrl}
          onToast={(msg) => {
            setToastMessage(msg);
            setTimeout(() => setToastMessage(''), 2500);
          }}
        />
      ) : null}

      {/* Toast feedback */}
      {toastMessage ? (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-ksl-lg font-bold text-xs flex items-center gap-2 pointer-events-none transition-all duration-200"
        >
          <Check className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      ) : null}
    </>
  );
}

export default React.memo(PostCard);
