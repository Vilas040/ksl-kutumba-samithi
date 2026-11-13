import { useEffect } from 'react';

let lockCount = 0;
let originalHtmlOverflow = '';
let originalBodyOverflow = '';
let originalHtmlOverflowX = '';
let originalBodyOverflowX = '';
let originalHtmlOverscroll = '';
let originalBodyOverscroll = '';

function enforceZeroScrollX() {
  if (typeof window !== 'undefined' && window.scrollX !== 0) {
    window.scrollTo(0, window.scrollY);
  }
}

/**
 * Acquire a body scroll lock. Reference-counted so nested or
 * overlapping modals/sheets keep scrolling paused until all are closed.
 */
export function acquireScrollLock() {
  if (typeof document === 'undefined') return;
  if (lockCount === 0) {
    originalHtmlOverflow = document.documentElement.style.overflow || '';
    originalBodyOverflow = document.body.style.overflow || '';
    originalHtmlOverflowX = document.documentElement.style.overflowX || '';
    originalBodyOverflowX = document.body.style.overflowX || '';
    originalHtmlOverscroll = document.documentElement.style.overscrollBehavior || '';
    originalBodyOverscroll = document.body.style.overscrollBehavior || '';

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflowX = 'hidden';
    document.body.style.overflowX = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overscrollBehavior = 'none';

    if (typeof window !== 'undefined') {
      if (window.scrollX !== 0) {
        window.scrollTo(0, window.scrollY);
      }
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('scroll', enforceZeroScrollX, { passive: true });
      }
    }
  }
  lockCount += 1;
}

/**
 * Release a body scroll lock. Restores original overflow styles
 * once all active locks have been released.
 */
export function releaseScrollLock() {
  if (typeof document === 'undefined') return;
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.documentElement.style.overflow = originalHtmlOverflow;
    document.body.style.overflow = originalBodyOverflow;
    document.documentElement.style.overflowX = originalHtmlOverflowX;
    document.body.style.overflowX = originalBodyOverflowX;
    document.documentElement.style.overscrollBehavior = originalHtmlOverscroll;
    document.body.style.overscrollBehavior = originalBodyOverscroll;

    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('scroll', enforceZeroScrollX);
    }
  }
}

/**
 * Returns the current active scroll lock count (useful for testing/diagnostics).
 */
export function getScrollLockCount() {
  return lockCount;
}

/**
 * Reset scroll lock state (for tests).
 */
export function resetScrollLockForTest() {
  lockCount = 0;
  if (typeof document !== 'undefined') {
    document.documentElement.style.overflow = originalHtmlOverflow || '';
    document.body.style.overflow = originalBodyOverflow || '';
    document.documentElement.style.overflowX = originalHtmlOverflowX || '';
    document.body.style.overflowX = originalBodyOverflowX || '';
    document.documentElement.style.overscrollBehavior = originalHtmlOverscroll || '';
    document.body.style.overscrollBehavior = originalBodyOverscroll || '';
  }
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('scroll', enforceZeroScrollX);
  }
}

/**
 * React hook to lock background scrolling while a modal/sheet/dialog is open.
 * Automatically acquires on mount/enable and releases on unmount/disable.
 *
 * @param {boolean} locked Whether scroll locking is active (default true)
 */
export function useScrollLock(locked = true) {
  useEffect(() => {
    if (!locked) return undefined;
    acquireScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, [locked]);
}

export default useScrollLock;

