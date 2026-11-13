import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';

export default function PostImageViewerModal({
  open,
  onClose,
  src,
  alt = 'Photo',
  width,
  height,
  canShare = false,
  onShare,
}) {
  const [zoom, setZoom] = useState(1);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const touchStartY = useRef(0);
  const lastTapRef = useRef(0);
  const modalRef = useRef(null);

  // Reset state when opening/closing
  useEffect(() => {
    if (open) {
      setZoom(1);
      setDragY(0);
      setIsDragging(false);
    }
  }, [open]);

  useScrollLock(open);

  // Handle Escape key
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Double tap to toggle zoom
  const handleDoubleTap = useCallback(
    (e) => {
      const now = Date.now();
      if (now - lastTapRef.current < 300) {
        // Double tap detected
        e.preventDefault();
        setZoom((prev) => (prev > 1 ? 1 : 2.5));
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    },
    []
  );

  // Touch handlers for swipe-down to close (only when zoom is 1)
  const onTouchStart = (e) => {
    if (zoom > 1) return;
    touchStartY.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const onTouchMove = (e) => {
    if (!isDragging || zoom > 1) return;
    const deltaY = e.touches[0].clientY - touchStartY.current;
    if (deltaY > 0) {
      setDragY(deltaY);
    }
  };

  const onTouchEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (dragY > 80) {
      onClose();
    } else {
      setDragY(0);
    }
  };

  if (!open || !src) return null;

  const dragOpacity = Math.max(0.4, 1 - dragY / 300);

  const content = (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen photo viewer"
      style={{
        backgroundColor: `rgba(0, 0, 0, ${dragOpacity})`,
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center select-none overflow-hidden touch-none transition-colors duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && zoom === 1) onClose();
      }}
    >
      {/* Top action row */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        {canShare && onShare ? (
          <button
            type="button"
            onClick={onShare}
            aria-label="Share photo"
            className="w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-xs active:scale-90"
          >
            <Send className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setZoom((prev) => (prev > 1 ? 1 : 2.5))}
          aria-label={zoom > 1 ? 'Zoom out' : 'Zoom in'}
          className="w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-xs"
        >
          {zoom > 1 ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close full-screen photo"
          className="w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-xs"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Main Image Container */}
      <div
        className="w-full h-full flex items-center justify-center p-2 sm:p-4 overflow-hidden"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClick={handleDoubleTap}
      >
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          style={{
            transform: `translateY(${dragY}px) scale(${zoom})`,
            transition: isDragging ? 'none' : 'transform 200ms ease-out',
            maxHeight: '94dvh',
            maxWidth: '100vw',
          }}
          className="object-contain pointer-events-auto cursor-zoom-in active:cursor-grab"
        />
      </div>

      {/* Bottom swipe-down hint on phone */}
      {dragY === 0 && zoom === 1 ? (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/50 text-xs pointer-events-none sm:hidden">
          Swipe down to close &middot; Double tap to zoom
        </div>
      ) : null}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

