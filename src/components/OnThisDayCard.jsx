import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Image as ImageIcon, Pause, Play } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';

export default function OnThisDayCard() {
  const { session } = useAuth();
  const navigate = useNavigate();

  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const isHoveredRef = useRef(false);
  const isTouchedRef = useRef(false);
  const isVisibleRef = useRef(true);
  const touchStartXRef = useRef(0);
  const touchCurrentXRef = useRef(0);
  const isMissingRef = useRef(false);

  const loadPhotos = useCallback(async () => {
    if (!supabase || !session || isMissingRef.current) {
      setPhotos([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_on_this_day_photos', {
        limit_count: 12,
      });

      if (error) {
        if (
          error.code === 'PGRST202' ||
          error.status === 404 ||
          String(error.message || '').includes('Could not find the function')
        ) {
          isMissingRef.current = true;
        }
        setPhotos([]);
        setLoading(false);
        return;
      }

      if (!Array.isArray(data) || data.length === 0) {
        setPhotos([]);
        setLoading(false);
        return;
      }

      // Sign images in batch from "post-images" storage bucket
      const paths = data.map((d) => d.storage_path).filter(Boolean);
      const { data: signedData } = await supabase.storage
        .from('post-images')
        .createSignedUrls(paths, 3600);

      const urlMap = {};
      if (Array.isArray(signedData)) {
        for (const item of signedData) {
          if (item?.path && item?.signedUrl) {
            urlMap[item.path] = item.signedUrl;
          }
        }
      }

      const prepared = data
        .map((p) => ({
          ...p,
          url: urlMap[p.storage_path] || null,
        }))
        .filter((p) => Boolean(p.url));

      setPhotos(prepared);
    } catch {
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    loadPhotos();

    const onVis = () => {
      isVisibleRef.current = document.visibilityState === 'visible';
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [loadPhotos]);

  // Preload next image in line
  useEffect(() => {
    if (photos.length <= 1) return;
    const nextIdx = (currentIndex + 1) % photos.length;
    const nextUrl = photos[nextIdx]?.url;
    if (nextUrl) {
      const img = new Image();
      img.src = nextUrl;
    }
  }, [currentIndex, photos]);

  // Slideshow interval (4 seconds)
  useEffect(() => {
    if (photos.length <= 1) return undefined;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReducedMotion) return undefined;

    const interval = window.setInterval(() => {
      if (paused || isHoveredRef.current || isTouchedRef.current || !isVisibleRef.current) {
        return;
      }
      setCurrentIndex((prev) => (prev + 1) % photos.length);
    }, 4000);

    return () => window.clearInterval(interval);
  }, [photos.length, paused]);

  // Swipe handling
  const handleTouchStart = (e) => {
    isTouchedRef.current = true;
    touchStartXRef.current = e.touches[0].clientX;
    touchCurrentXRef.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e) => {
    touchCurrentXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    isTouchedRef.current = false;
    const diff = touchStartXRef.current - touchCurrentXRef.current;
    if (Math.abs(diff) > 40 && photos.length > 1) {
      if (diff > 0) {
        // Swipe left -> next
        setCurrentIndex((prev) => (prev + 1) % photos.length);
      } else {
        // Swipe right -> prev
        setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    }
  };

  if (!session) return null;

  // Loading skeleton
  if (loading) {
    return (
      <div className="w-full max-w-[360px] md:max-w-[720px] mx-auto aspect-square md:aspect-auto md:h-[280px] rounded-3xl bg-[var(--surface-2)] md:bg-[var(--surface)] animate-pulse border border-[var(--border)] shadow-ksl-sm md:p-5 md:flex md:items-center md:gap-6">
        <div className="hidden md:block w-[clamp(240px,28vw,300px)] aspect-square shrink-0 rounded-2xl bg-[var(--surface-2)]" />
        <div className="hidden md:flex flex-1 space-y-4 py-2 self-stretch flex-col justify-between">
          <div className="space-y-3">
            <div className="h-4 w-28 bg-[var(--surface-2)] rounded-md" />
            <div className="h-6 w-48 bg-[var(--surface-2)] rounded-md" />
            <div className="h-4 w-64 bg-[var(--surface-2)] rounded-md" />
          </div>
          <div className="h-4 w-24 bg-[var(--surface-2)] rounded-md" />
        </div>
      </div>
    );
  }

  // No photos card (empty state)
  if (photos.length === 0) {
    return (
      <div className="w-full max-w-[360px] md:max-w-[720px] mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm p-5 text-center md:text-left space-y-2 md:space-y-0 md:flex md:items-center md:gap-4">
        <div className="w-10 h-10 md:w-11 md:h-11 rounded-full md:rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center mx-auto md:mx-0 shrink-0 text-[var(--muted)]">
          <Calendar className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="hidden md:block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
            On this day
          </p>
          <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
            Photos posted on this day in earlier years will show up here.
          </p>
        </div>
      </div>
    );
  }

  const currentPhoto = photos[currentIndex] || photos[0];

  return (
    <section aria-label="On this day in earlier years" className="w-full">
      {/* ----------------- Phone Layout (< 768px / md:hidden) ----------------- */}
      <div
        onMouseEnter={() => {
          isHoveredRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={() => {
          if (currentPhoto?.post_id) {
            navigate(`/posts/${currentPhoto.post_id}`);
          }
        }}
        className="w-full max-w-[360px] mx-auto aspect-square rounded-3xl overflow-hidden relative shadow-ksl-sm border border-[var(--border)] bg-[var(--surface)] cursor-pointer group select-none md:hidden"
      >
        {/* Images with Crossfade */}
        {photos.map((photo, index) => {
          const isActive = index === currentIndex;
          return (
            <img
              key={photo.image_id || photo.storage_path}
              src={photo.url}
              alt={photo.caption || `Photo from ${photo.year}`}
              loading={index === 0 ? 'eager' : 'lazy'}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            />
          );
        })}

        {/* Top Vignette with Year Badge */}
        <div className="absolute top-0 inset-x-0 p-4 z-20 flex items-center justify-between pointer-events-none bg-gradient-to-b from-black/60 via-black/20 to-transparent">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-xs font-bold shadow-sm">
            <Calendar className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
            <span>On this day · {currentPhoto.year}</span>
          </div>
        </div>

        {/* Bottom Scrim with Author Name and Dots */}
        <div className="absolute bottom-0 inset-x-0 p-4 z-20 flex flex-col gap-2 pointer-events-none bg-gradient-to-t from-black/80 via-black/35 to-transparent text-left">
          <p className="text-xs font-medium text-white/90 drop-shadow-sm truncate">
            Photo by <span className="font-bold text-white">{currentPhoto.author_name}</span>
          </p>

          {/* Dots */}
          {photos.length > 1 ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              {photos.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    currentIndex === i ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* ----------------- Desktop Horizontal Layout (>= 768px / hidden md:flex) ----------------- */}
      <div
        onMouseEnter={() => {
          isHoveredRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
        }}
        onClick={() => {
          if (currentPhoto?.post_id) {
            navigate(`/posts/${currentPhoto.post_id}`);
          }
        }}
        className="hidden md:flex w-full max-w-[720px] mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm p-5 items-center gap-6 text-left cursor-pointer group select-none relative hover:border-[var(--primary)]/30 transition-colors"
      >
        {/* Left: Square 1:1 Slideshow Frame (clamped 240px - 320px) */}
        <div className="w-[clamp(240px,28vw,300px)] aspect-square shrink-0 rounded-2xl overflow-hidden relative bg-[var(--surface-2)] border border-[var(--border)] shadow-sm">
          {photos.map((photo, index) => {
            const isActive = index === currentIndex;
            return (
              <img
                key={photo.image_id || photo.storage_path}
                src={photo.url}
                alt={photo.caption || `Photo from ${photo.year}`}
                loading={index === 0 ? 'eager' : 'lazy'}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out ${
                  isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                }`}
              />
            );
          })}
        </div>

        {/* Right: Title, Year badge, Author name, Dots and Pause control */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-1 self-stretch">
          {/* Top section: Title, Year badge, Author */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/15 text-[var(--link)] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  On this day
                </span>
              </div>

              {/* Year Badge */}
              <span className="px-3 py-1 rounded-full bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)] text-xs font-bold shrink-0">
                {currentPhoto.year}
              </span>
            </div>

            {/* Author Name and optional caption */}
            <div className="space-y-1">
              <h3 className="font-display text-base sm:text-lg font-bold text-[var(--text)] line-clamp-1">
                Photo by <span className="text-[var(--primary)]">{currentPhoto.author_name}</span>
              </h3>
              {currentPhoto.caption ? (
                <p className="text-xs sm:text-sm text-[var(--muted)] line-clamp-2 leading-relaxed">
                  {currentPhoto.caption}
                </p>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  Memories posted on this date in earlier years
                </p>
              )}
            </div>
          </div>

          {/* Bottom section: Dots & Pause Control (vertically balanced) */}
          <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border)]">
            {/* Dots */}
            {photos.length > 1 ? (
              <div className="flex items-center gap-1.5 min-w-0">
                {photos.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentIndex(i);
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      currentIndex === i
                        ? 'w-5 bg-[var(--primary)]'
                        : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--muted)]'
                    }`}
                  />
                ))}
              </div>
            ) : (
              <div />
            )}

            {/* Pause / Play button */}
            {photos.length > 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPaused((v) => !v);
                }}
                aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
                className="min-h-[44px] min-w-[44px] -mr-2 -mb-2 flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer rounded-lg hover:bg-[var(--surface-2)]"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
