import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import {
  MAX_CAPTION_LENGTH,
  formatPostTime,
  sharePostLink,
} from '../lib/postHelpers';

export default function PostCard({
  post,
  currentUserId,
  signedUrlMap = {},
  isDetail = false,
  onToggleLike,
  onUpdateCaption,
  onRequestDelete,
}) {
  const isOwner = Boolean(currentUserId && post?.author_id === currentUserId);
  const images = Array.isArray(post?.images) ? post.images : [];

  const [editing, setEditing] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(post?.caption || '');
  const [savingCaption, setSavingCaption] = useState(false);
  const [editError, setEditError] = useState('');

  const [shareLabel, setShareLabel] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const scrollerRef = useRef(null);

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
      } else {
        setEditError('Could not save caption right now.');
      }
    } finally {
      setSavingCaption(false);
    }
  }

  async function handleShare() {
    const outcome = await sharePostLink(post.id, post.author_name);
    if (outcome === 'copied') {
      setShareLabel('Link copied');
      setTimeout(() => setShareLabel(''), 2200);
    }
  }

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

  return (
    <article className="rounded-3xl bg-white/95 border border-[#EADFD2] shadow-xs overflow-hidden min-w-0">
      {/* Header */}
      <div className="p-4 sm:px-5 sm:pt-5 sm:pb-3 flex items-center justify-between gap-2 min-w-0">
        {isDetail ? (
          <div className="flex items-center gap-3 min-w-0 min-h-[44px]">
            <Avatar
              src={post.author_avatar_url}
              name={post.author_name}
              sizeClass="w-11 h-11 text-base"
              roundedClass="rounded-xl"
            />
            <div className="min-w-0">
              <p className="font-bold text-sm sm:text-base text-[#231B15] truncate">
                {post.author_name || 'KSL Friend'}
              </p>
              <p className="text-xs text-[#7A5438]">
                {formatPostTime(post.created_at)}
              </p>
            </div>
          </div>
        ) : (
          <Link
            to={`/posts/${post.id}`}
            className="flex items-center gap-3 min-w-0 min-h-[44px] pr-2 rounded-xl group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E86A33]"
          >
            <Avatar
              src={post.author_avatar_url}
              name={post.author_name}
              sizeClass="w-11 h-11 text-base"
              roundedClass="rounded-xl"
            />
            <div className="min-w-0">
              <p className="font-bold text-sm sm:text-base text-[#231B15] truncate group-hover:text-[#C94F1D] transition-colors">
                {post.author_name || 'KSL Friend'}
              </p>
              <p className="text-xs text-[#7A5438] group-hover:underline">
                {formatPostTime(post.created_at)}
              </p>
            </div>
          </Link>
        )}

        {isOwner ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCaptionDraft(post.caption || '');
                setEditError('');
                setEditing((v) => !v);
              }}
              aria-label="Edit caption"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] border border-[#EADFD2] text-[#4A3A2E] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onRequestDelete?.(post)}
              aria-label="Delete post"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Images */}
      {images.length === 1 ? (
        <div className="bg-[#FAF2E8] border-y border-[#F2E9DF] overflow-hidden">
          {(() => {
            const img = images[0];
            const src = signedUrlMap[img.storage_path] || '';
            const ratio =
              img.width && img.height ? `${img.width} / ${img.height}` : '4 / 3';
            return src ? (
              <img
                src={src}
                alt={post.caption || `Photo by ${post.author_name}`}
                width={img.width}
                height={img.height}
                loading="lazy"
                style={{ aspectRatio: ratio }}
                className="w-full max-h-[70dvh] object-contain mx-auto bg-[#FAF2E8]"
              />
            ) : (
              <div
                style={{ aspectRatio: ratio }}
                className="w-full max-h-[60dvh] bg-[#F4E9DC] flex items-center justify-center text-xs text-[#8C7461]"
              >
                Loading photo...
              </div>
            );
          })()}
        </div>
      ) : images.length > 1 ? (
        <div className="relative bg-[#FAF2E8] border-y border-[#F2E9DF] w-full max-w-full overflow-hidden">
          <div
            ref={scrollerRef}
            onScroll={handleGalleryScroll}
            className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
          >
            {images.map((img, idx) => {
              const src = signedUrlMap[img.storage_path] || '';
              return (
                <div
                  key={img.id || `${img.storage_path}-${idx}`}
                  className="w-full shrink-0 snap-center flex items-center justify-center bg-[#FAF2E8]"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={
                        post.caption
                          ? `${post.caption} (${idx + 1} of ${images.length})`
                          : `Photo ${idx + 1} of ${images.length} by ${post.author_name}`
                      }
                      width={img.width}
                      height={img.height}
                      loading="lazy"
                      style={{ aspectRatio: '4 / 3' }}
                      className="w-full max-h-[65dvh] object-contain bg-[#FAF2E8]"
                    />
                  ) : (
                    <div
                      style={{ aspectRatio: '4 / 3' }}
                      className="w-full max-h-[65dvh] bg-[#F4E9DC] flex items-center justify-center text-xs text-[#8C7461]"
                    >
                      Loading photo {idx + 1}...
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Photo count badge */}
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-bold pointer-events-none">
            {activeSlide + 1} / {images.length}
          </span>

          {/* Prev / Next arrows for pointer/keyboard */}
          {activeSlide > 0 ? (
            <button
              type="button"
              onClick={() => goToSlide(activeSlide - 1)}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          ) : null}

          {activeSlide < images.length - 1 ? (
            <button
              type="button"
              onClick={() => goToSlide(activeSlide + 1)}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          ) : null}

          {/* Slide dots */}
          <div className="flex items-center justify-center gap-1.5 py-2 bg-[#FAF2E8]">
            {images.map((_, idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full transition-all ${
                  idx === activeSlide ? 'w-5 bg-[#E86A33]' : 'w-2 bg-[#D8C7B6]'
                }`}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* Caption & Edit Form */}
      <div className="p-4 sm:px-5 sm:py-4 space-y-3 min-w-0">
        {editing ? (
          <form onSubmit={handleSaveCaption} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor={`edit-caption-${post.id}`}
                className="block text-xs font-semibold text-[#5C4B3E]"
              >
                Edit caption ({captionDraft.trim().length}/{MAX_CAPTION_LENGTH})
              </label>
              <textarea
                id={`edit-caption-${post.id}`}
                rows={3}
                maxLength={MAX_CAPTION_LENGTH}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
                placeholder="Write a caption..."
                className="w-full min-h-[84px] p-3 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15]"
              />
            </div>

            {editError ? (
              <p role="alert" className="text-xs font-medium text-[#DC2626]">
                {editError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingCaption}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{savingCaption ? 'Saving...' : 'Save'}</span>
              </button>
              <button
                type="button"
                disabled={savingCaption}
                onClick={() => setEditing(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#F7EFE4] border border-[#D8C7B6] text-[#4A3A2E] font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        ) : post.caption ? (
          <p className="text-sm sm:text-base text-[#231B15] leading-relaxed whitespace-pre-wrap break-words">
            {post.caption}
          </p>
        ) : null}

        {/* Action Bar: Like, Comment, Share */}
        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleLike?.(post)}
              aria-pressed={Boolean(post.liked_by_me)}
              aria-label={post.liked_by_me ? 'Unlike post' : 'Like post'}
              className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                post.liked_by_me
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  : 'bg-[#FFFBF5] border-[#EADFD2] text-[#4A3A2E] hover:bg-[#F7EFE4]'
              }`}
            >
              <Heart
                className={`w-4 h-4 shrink-0 ${post.liked_by_me ? 'fill-[#DC2626] text-[#DC2626]' : ''}`}
                aria-hidden="true"
              />
              <span>{post.like_count ?? 0}</span>
            </button>

            <Link
              to={`/posts/${post.id}`}
              aria-label={`Comments (${post.comment_count ?? 0})`}
              className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl bg-[#FFFBF5] border border-[#EADFD2] hover:bg-[#F7EFE4] text-sm font-semibold text-[#4A3A2E] inline-flex items-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{post.comment_count ?? 0}</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Share post"
            className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl bg-[#FFFBF5] border border-[#EADFD2] hover:bg-[#F7EFE4] text-sm font-semibold text-[#4A3A2E] inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {shareLabel ? (
              <Check className="w-4 h-4 shrink-0 text-[#2D6A4F]" aria-hidden="true" />
            ) : (
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{shareLabel || 'Share'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
