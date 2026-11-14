import React, { useState, useEffect } from 'react';

/**
 * HeaderBrandText
 * Smoothly transitions the brand text between English and authentic Kannada
 * with a silky, subtle crossfade and slight vertical translation.
 * Uses CSS grid stacking ([grid-area:1/1]) so container sizing automatically
 * accommodates both scripts without layout shifts or artificial truncations.
 *
 * English:
 *   Title:    KSL Kutumba Samithi
 *   Subtitle: Kumaraswamy Layout
 *
 * Kannada:
 *   Title:    ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಕುಟುಂಬ ಸಮಿತಿ
 *   Subtitle: ಬೆಂಗಳೂರು
 */
export default function HeaderBrandText({
  variant = 'mobile', // 'mobile' | 'sidebar' | 'desktop-inline'
  cycleInterval = 4500, // 4.5s visible per language
}) {
  const [isKannada, setIsKannada] = useState(false);

  useEffect(() => {
    // Respect user's reduced-motion preference
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (prefersReducedMotion) return;

    const interval = setInterval(() => {
      setIsKannada((prev) => !prev);
    }, cycleInterval);

    return () => clearInterval(interval);
  }, [cycleInterval]);

  const isInline = variant === 'desktop-inline';
  const isSidebar = variant === 'sidebar';

  const ariaLabel = isInline
    ? 'KSL Kutumba Samithi'
    : 'KSL Kutumba Samithi — Kumaraswamy Layout';

  const titleClass = isInline
    ? 'font-display font-bold text-sm truncate'
    : isSidebar
      ? 'font-bold text-sm leading-tight truncate'
      : 'block text-sm font-semibold leading-tight truncate';

  const subtitleClass = isSidebar
    ? 'text-[11px] text-[var(--ksl-text-muted)] leading-tight truncate'
    : 'block text-xs text-[var(--ksl-text-muted)] leading-tight truncate';

  return (
    <div
      className="grid grid-cols-1 grid-rows-1 items-center min-w-0 select-none py-0.5"
      aria-label={ariaLabel}
    >
      {/* English Layer */}
      <div
        className={`[grid-area:1/1] transition-all ease-in-out duration-700 min-w-0 ${
          isKannada
            ? 'opacity-0 -translate-y-1.5 pointer-events-none'
            : 'opacity-100 translate-y-0'
        }`}
        aria-hidden={isKannada}
      >
        <span className={`${titleClass} text-[var(--ksl-text-primary)] block`}>
          KSL Kutumba Samithi
        </span>
        {!isInline && (
          <span className={subtitleClass}>
            Kumaraswamy Layout
          </span>
        )}
      </div>

      {/* Kannada Layer */}
      <div
        className={`[grid-area:1/1] transition-all ease-in-out duration-700 min-w-0 flex flex-col justify-center ${
          isKannada
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-1.5 pointer-events-none'
        }`}
        lang="kn"
        aria-hidden={!isKannada}
      >
        <span
          className={`font-kannada font-semibold text-[var(--ksl-text-primary)] tracking-tight block truncate ${
            isInline
              ? 'text-sm font-bold leading-normal'
              : isSidebar
                ? 'text-[12.5px] leading-normal'
                : 'text-[11.5px] min-[360px]:text-xs min-[420px]:text-[13px] leading-normal'
          }`}
        >
          ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಕುಟುಂಬ ಸಮಿತಿ
        </span>
        {!isInline && (
          <span className={`font-kannada ${subtitleClass} leading-normal`}>
            ಬೆಂಗಳೂರು
          </span>
        )}
      </div>
    </div>
  );
}
