import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Image as ImageIcon } from 'lucide-react';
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

  if (loading) {
    return (
      <div className="w-full max-w-[360px] mx-auto aspect-square rounded-3xl bg-[var(--surface-2)] animate-pulse border border-[var(--border)]" />
    );
  }

  // No photos card
  if (photos.length === 0) {
    return (
      <div className="w-full max-w-[360px] mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm p-5 text-center space-y-2">
        <div className="w-10 h-10 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--muted)]">
          <Calendar className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
          Photos posted on this day in earlier years will show up here.
        </p>
      </div>
    );
  }

  const currentPhoto = photos[currentIndex] || photos[0];

  return (
    <section aria-label="On this day in earlier years" className="w-full">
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
        className="w-full max-w-[360px] mx-auto aspect-square rounded-3xl overflow-hidden relative shadow-ksl-sm border border-[var(--border)] bg-[var(--surface)] cursor-pointer group select-none"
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
                    currentIndex === i
                      ? 'w-5 bg-white'
                      : 'w-1.5 bg-white/40'
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

