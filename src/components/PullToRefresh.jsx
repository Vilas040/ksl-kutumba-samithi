import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

const PULL_THRESHOLD = 60;
const MAX_PULL = 90;

/**
 * PullToRefresh
 * Universal pull-down refresh gesture component that sits directly below
 * the fixed application header.
 *
 * Differentiates between normal vertical page scroll and pull-to-refresh:
 * - Only activates when window.scrollY <= 0.
 * - Only activates when dragging downwards from top of window.
 * - Disabled whenever a modal, sheet, or inter-window dialog is open.
 * - Dispatches 'ksl:refresh' event to notify active pages to re-fetch data.
 */
export default function PullToRefresh({ onRefresh }) {
  const [pullY, setPullY] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const isPullingRef = useRef(false);
  const isRefreshingRef = useRef(false);

  useEffect(() => {
    isRefreshingRef.current = isRefreshing;
  }, [isRefreshing]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const isModalOpen = () => {
      return (
        document.body.classList.contains('ksl-scroll-locked') ||
        Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'))
      );
    };

    const handleTouchStart = (e) => {
      if (isRefreshingRef.current) return;
      if (isModalOpen()) return;

      // Only allow pull-down when user is at the top of the viewport
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      if (scrollY > 0) return;

      const touch = e.touches[0];
      startYRef.current = touch.clientY;
      startXRef.current = touch.clientX;
      isPullingRef.current = true;
    };

    const handleTouchMove = (e) => {
      if (!isPullingRef.current || isRefreshingRef.current) return;
      if (isModalOpen()) {
        isPullingRef.current = false;
        setPullY(0);
        return;
      }

      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      if (scrollY > 0) {
        if (pullY > 0) setPullY(0);
        return;
      }

      const touch = e.touches[0];
      const deltaY = touch.clientY - startYRef.current;
      const deltaX = Math.abs(touch.clientX - startXRef.current);

      // User must be dragging downwards and more vertically than horizontally
      if (deltaY > 0 && deltaY > deltaX * 1.1) {
        // Resistance curve
        const pull = Math.min(MAX_PULL, Math.pow(deltaY, 0.82));
        setPullY(pull);

        // Prevent native overscroll browser bounce if pulling hard
        if (deltaY > 15 && e.cancelable) {
          e.preventDefault();
        }
      } else if (deltaY <= 0) {
        setPullY(0);
      }
    };

    const handleTouchEnd = async () => {
      if (!isPullingRef.current || isRefreshingRef.current) return;
      isPullingRef.current = false;

      if (pullY >= PULL_THRESHOLD) {
        setIsRefreshing(true);
        setPullY(50); // Snap to comfortable spinner height

        try {
          // Dispatch global refresh event for active views
          window.dispatchEvent(new CustomEvent('ksl:refresh'));

          if (typeof onRefresh === 'function') {
            await onRefresh();
          }

          // Ensure minimum smooth display duration
          await new Promise((res) => setTimeout(res, 650));
        } catch {
          // Non-fatal
        } finally {
          setIsRefreshing(false);
          setPullY(0);
        }
      } else {
        setPullY(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [onRefresh, pullY]);

  if (pullY <= 0 && !isRefreshing) return null;

  const progress = Math.min(1, pullY / PULL_THRESHOLD);
  const rotation = isRefreshing ? '' : `rotate(${progress * 280}deg)`;

  return (
    <div
      aria-hidden="true"
      className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-transform duration-150 ease-out"
      style={{
        top: 'calc(3.5rem + 8px + env(safe-area-inset-top, 0px))',
        transform: `translate(-50%, ${pullY > 0 ? pullY * 0.45 : 0}px) scale(${
          0.75 + progress * 0.25
        })`,
        opacity: Math.min(1, progress * 1.2),
      }}
    >
      <div className="w-10 h-10 rounded-full bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-md flex items-center justify-center text-[var(--ksl-accent-text)] backdrop-blur-md">
        <RefreshCw
          className={`w-5 h-5 transition-transform ${
            isRefreshing ? 'animate-spin' : ''
          }`}
          style={!isRefreshing ? { transform: rotation } : undefined}
        />
      </div>
    </div>
  );
}

