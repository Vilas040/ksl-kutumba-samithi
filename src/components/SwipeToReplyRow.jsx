import { useRef, useCallback, memo } from 'react';
import { CornerUpLeft } from 'lucide-react';
import {
  GESTURE_CONSTANTS,
  isEdgeSwipe,
  decideSwipeAxis,
  computeSwipeDisplacement,
  computeReplyIconMetrics,
  canSwipeToReply,
} from '../lib/swipeToReplyHelpers';

/**
 * SwipeToReplyRow wraps a chat message row with:
 * - High performance pointer gesture handling (direct DOM ref + requestAnimationFrame)
 * - Axis locking (abandon vertical scrolls, lock rightward horizontal swipe)
 * - Screen edge rejection (system back gesture buffer)
 * - Resistance past 56px up to 72px
 * - Single haptic tick at threshold
 * - 200ms spring back (respects prefers-reduced-motion)
 * - Desktop hover/focus Reply button alternative
 * - Movement > 8px tap protection (preventing accidental lightbox opens)
 */
function SwipeToReplyRowComponent({
  message,
  onReply,
  isMine = false,
  isOverlayOpen = false,
  children,
}) {
  const rowRef = useRef(null);
  const iconRef = useRef(null);
  const stateRef = useRef({
    tracking: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    axisLocked: 'idle', // 'idle' | 'horizontal' | 'abandoned'
    currentDisplacement: 0,
    hasVibrated: false,
    triggered: false,
    rafId: null,
    movedPastTapThreshold: false,
  });

  const eligible = canSwipeToReply(message, isOverlayOpen);

  const resetStyles = useCallback((animate = true) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (rowRef.current) {
      rowRef.current.style.transition =
        animate && !prefersReducedMotion
          ? `transform ${GESTURE_CONSTANTS.SPRING_BACK_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`
          : 'none';
      rowRef.current.style.transform = 'translateX(0px)';
    }

    if (iconRef.current) {
      iconRef.current.style.transition =
        animate && !prefersReducedMotion
          ? `opacity ${GESTURE_CONSTANTS.SPRING_BACK_MS}ms ease, transform ${GESTURE_CONSTANTS.SPRING_BACK_MS}ms ease`
          : 'none';
      iconRef.current.style.opacity = '0';
      iconRef.current.style.transform = 'scale(0.5)';
      iconRef.current.classList.remove('ksl-reply-active');
    }
  }, []);

  const onPointerDown = (e) => {
    if (!eligible || !e.isPrimary || e.button !== 0) return;

    // Reject screen edge touches (system navigation gestures)
    if (isEdgeSwipe(e.clientX, window.innerWidth)) {
      return;
    }

    stateRef.current = {
      tracking: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      axisLocked: 'idle',
      currentDisplacement: 0,
      hasVibrated: false,
      triggered: false,
      rafId: null,
      movedPastTapThreshold: false,
    };

    if (rowRef.current) {
      rowRef.current.style.transition = 'none';
    }
    if (iconRef.current) {
      iconRef.current.style.transition = 'none';
    }
  };

  const onPointerMove = (e) => {
    const state = stateRef.current;
    if (!state.tracking || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    // Movement > 8px cancels accidental tap / click
    if (!state.movedPastTapThreshold && Math.hypot(dx, dy) > GESTURE_CONSTANTS.TAP_CANCEL_PX) {
      state.movedPastTapThreshold = true;
    }

    // Determine axis lock if not yet locked
    if (state.axisLocked === 'idle') {
      const decision = decideSwipeAxis(dx, dy, isMine);
      if (decision === 'abandoned') {
        state.axisLocked = 'abandoned';
        state.tracking = false;
        resetStyles(true);
        return;
      }
      if (decision === 'horizontal') {
        state.axisLocked = 'horizontal';
        try {
          e.target.setPointerCapture?.(e.pointerId);
        } catch {}
      } else {
        return;
      }
    }

    if (state.axisLocked !== 'horizontal') return;

    // Prevent vertical list scrolling while horizontally dragging
    if (e.cancelable) {
      e.preventDefault();
    }

    const displacement = computeSwipeDisplacement(dx, isMine);
    state.currentDisplacement = displacement;

    // Check threshold & trigger single haptic feedback tick
    if (displacement >= GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX && !state.hasVibrated) {
      state.hasVibrated = true;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(8);
        }
      } catch {}
    } else if (displacement < GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX && state.hasVibrated) {
      state.hasVibrated = false;
    }

    // Schedule frame update
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = requestAnimationFrame(() => {
      if (!state.tracking) return;
      if (rowRef.current) {
        const sign = isMine ? -1 : 1;
        rowRef.current.style.transform = `translateX(${sign * displacement}px)`;
      }
      if (iconRef.current) {
        const metrics = computeReplyIconMetrics(displacement);
        iconRef.current.style.opacity = String(metrics.opacity);
        iconRef.current.style.transform = `scale(${metrics.scale})`;
        if (metrics.isFilled) {
          iconRef.current.classList.add('ksl-reply-active');
        } else {
          iconRef.current.classList.remove('ksl-reply-active');
        }
      }
    });
  };

  const endDrag = (e) => {
    const state = stateRef.current;
    if (!state.tracking || (state.pointerId !== null && e.pointerId !== state.pointerId)) return;

    if (state.rafId) cancelAnimationFrame(state.rafId);

    const shouldTrigger =
      state.axisLocked === 'horizontal' &&
      state.currentDisplacement >= GESTURE_CONSTANTS.TRIGGER_THRESHOLD_PX &&
      !state.triggered;

    if (shouldTrigger) {
      state.triggered = true;
      onReply?.(message);
    }

    state.tracking = false;
    state.axisLocked = 'idle';

    try {
      if (e.target && e.pointerId !== undefined) {
        e.target.releasePointerCapture?.(e.pointerId);
      }
    } catch {}

    resetStyles(true);
  };

  // Intercept click if drag moved > 8px (tap protection)
  const handleClickCapture = (e) => {
    if (stateRef.current.movedPastTapThreshold) {
      e.stopPropagation();
      e.preventDefault();
      stateRef.current.movedPastTapThreshold = false;
    }
  };

  return (
    <div
      className="relative w-full group overflow-x-visible select-none"
      style={{ touchAction: 'pan-y' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={handleClickCapture}
    >
      {/* Reply icon indicator */}
      {eligible ? (
        <div
          ref={iconRef}
          aria-hidden="true"
          className={`absolute ${
            isMine ? 'right-2' : 'left-2'
          } top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center pointer-events-none transition-colors duration-150 z-0 bg-[var(--ksl-surface-muted)] text-[var(--ksl-text-muted)] border border-[var(--ksl-border)] [&.ksl-reply-active]:bg-[var(--ksl-accent)] [&.ksl-reply-active]:text-[var(--ksl-on-accent)] [&.ksl-reply-active]:border-transparent shadow-sm`}
          style={{ opacity: 0, transform: 'scale(0.5)' }}
        >
          <CornerUpLeft className="w-4 h-4" />
        </div>
      ) : null}

      {/* Message row content */}
      <div ref={rowRef} className="relative z-10 will-change-transform">
        {children}
      </div>
    </div>
  );
}

export default memo(SwipeToReplyRowComponent);

