import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { getButtonClasses } from './ui';
import { useScrollLock } from '../hooks/useScrollLock';

const VIEWPORT_SIZE = 280; // Size of square preview box in px
const CIRCLE_DIAMETER = 240; // Diameter of circular crop guide in px
const CROP_OUTPUT_SIZE = 512; // Exported square resolution in px

export default function PhotoCropModal({
  open,
  file,
  title = 'Adjust photo',
  onClose,
  onConfirm,
}) {
  useScrollLock(open);

  const [imageUrl, setImageUrl] = useState(null);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);

  const imageRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, initialOffsetX: 0, initialOffsetY: 0 });
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1);

  // Load image object URL whenever file prop changes
  useEffect(() => {
    if (!open || !file) {
      setImageUrl(null);
      setNaturalSize({ width: 0, height: 0 });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return undefined;
    }

    let active = true;
    let url = '';

    if (typeof file === 'string') {
      url = file;
    } else if (file instanceof Blob || file instanceof File) {
      url = URL.createObjectURL(file);
    }

    const img = new Image();
    img.onload = () => {
      if (!active) return;
      setImageUrl(url);
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = url;

    return () => {
      active = false;
      if (url && (file instanceof Blob || file instanceof File)) {
        URL.revokeObjectURL(url);
      }
    };
  }, [open, file]);

  // Calculate base rendered size such that image covers CIRCLE_DIAMETER at zoom = 1
  const { naturalWidth, naturalHeight } = {
    naturalWidth: naturalSize.width || 1,
    naturalHeight: naturalSize.height || 1,
  };

  const baseScale = Math.max(
    CIRCLE_DIAMETER / naturalWidth,
    CIRCLE_DIAMETER / naturalHeight
  );
  const currentScale = baseScale * zoom;
  const renderedW = naturalWidth * currentScale;
  const renderedH = naturalHeight * currentScale;

  const maxOffsetX = Math.max(0, (renderedW - CIRCLE_DIAMETER) / 2);
  const maxOffsetY = Math.max(0, (renderedH - CIRCLE_DIAMETER) / 2);

  // Clamp offset whenever zoom shrinks or offsets go out of bounds
  const clampOffset = useCallback(
    (nextX, nextY, z = zoom) => {
      const scale = baseScale * z;
      const w = naturalWidth * scale;
      const h = naturalHeight * scale;
      const maxX = Math.max(0, (w - CIRCLE_DIAMETER) / 2);
      const maxY = Math.max(0, (h - CIRCLE_DIAMETER) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [baseScale, naturalWidth, naturalHeight]
  );

  function handleZoomChange(nextZoom) {
    const clampedZoom = Math.max(1, Math.min(3.5, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  }

  // Pointer drag events for desktop mouse and mobile touch
  function handlePointerDown(e) {
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      initialOffsetX: offset.x,
      initialOffsetY: offset.y,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const targetX = dragStartRef.current.initialOffsetX + dx;
    const targetY = dragStartRef.current.initialOffsetY + dy;
    setOffset(clampOffset(targetX, targetY));
  }

  function handlePointerUp(e) {
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {}
  }

  // Mobile pinch-to-zoom support
  function handleTouchMove(e) {
    if (e.touches.length === 2) {
      e.preventDefault();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

      if (pinchStartDistRef.current === null) {
        pinchStartDistRef.current = dist;
        pinchStartZoomRef.current = zoom;
      } else {
        const factor = dist / pinchStartDistRef.current;
        handleZoomChange(pinchStartZoomRef.current * factor);
      }
    }
  }

  function handleTouchEnd(e) {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
    }
  }

  function handleReset() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  async function handleConfirmCrop() {
    if (!imageUrl || !naturalSize.width || exporting) return;
    setExporting(true);

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = imageUrl;
      });

      // Canvas mapping: calculate coordinates on natural image
      const ratio = naturalWidth / renderedW;
      const screenLeftInImage = renderedW / 2 - offset.x - CIRCLE_DIAMETER / 2;
      const screenTopInImage = renderedH / 2 - offset.y - CIRCLE_DIAMETER / 2;

      const sx = Math.max(0, Math.min(naturalWidth, screenLeftInImage * ratio));
      const sy = Math.max(0, Math.min(naturalHeight, screenTopInImage * ratio));
      const sWidth = Math.min(naturalWidth - sx, CIRCLE_DIAMETER * ratio);
      const sHeight = Math.min(naturalHeight - sy, CIRCLE_DIAMETER * ratio);
      const sSide = Math.min(sWidth, sHeight);

      const canvas = document.createElement('canvas');
      canvas.width = CROP_OUTPUT_SIZE;
      canvas.height = CROP_OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');

      if (!ctx) throw new Error('Could not initialize canvas context');

      // Crisp rendering
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sSide, sSide, 0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setExporting(false);
            return;
          }
          const croppedFile = new File([blob], 'avatar-cropped.jpg', {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          onConfirm?.(croppedFile, blob);
          setExporting(false);
          onClose?.();
        },
        'image/jpeg',
        0.92
      );
    } catch {
      setExporting(false);
    }
  }

  if (!open) return null;

  const content = (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 touch-none select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-crop-title"
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] shadow-2xl flex flex-col overflow-hidden text-[var(--ksl-text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--ksl-border)] flex items-center justify-between gap-3 bg-[var(--ksl-surface)]">
          <div>
            <h3 id="photo-crop-title" className="font-bold text-base text-[var(--ksl-text-primary)]">
              {title}
            </h3>
            <p className="text-[11px] text-[var(--ksl-text-secondary)]">
              Drag to position &bull; Pinch or use slider to zoom
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel crop"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] hover:text-[var(--ksl-text-primary)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Crop Viewport & Interactive Surface */}
        <div className="p-4 flex flex-col items-center gap-4 bg-[var(--ksl-bg)]">
          <div
            className="relative overflow-hidden rounded-2xl bg-neutral-900 flex items-center justify-center cursor-grab active:cursor-grabbing shadow-inner"
            style={{ width: `${VIEWPORT_SIZE}px`, height: `${VIEWPORT_SIZE}px` }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {imageUrl ? (
              <img
                ref={imageRef}
                src={imageUrl}
                alt="Crop preview"
                draggable={false}
                className="absolute pointer-events-none select-none max-w-none transition-transform duration-75"
                style={{
                  width: `${renderedW}px`,
                  height: `${renderedH}px`,
                  transform: `translate(${offset.x}px, ${offset.y}px)`,
                }}
              />
            ) : (
              <div className="flex items-center justify-center text-xs text-neutral-400">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                <span>Loading photo...</span>
              </div>
            )}

            {/* WhatsApp-style Circular Cutout Overlay */}
            <div
              className="absolute pointer-events-none rounded-full border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]"
              style={{
                width: `${CIRCLE_DIAMETER}px`,
                height: `${CIRCLE_DIAMETER}px`,
              }}
            >
              {/* Subtle rule of thirds alignment crosshairs */}
              <div className="w-full h-full rounded-full grid grid-cols-3 grid-rows-3 opacity-25 pointer-events-none">
                <div className="border-r border-b border-white" />
                <div className="border-r border-b border-white" />
                <div className="border-b border-white" />
                <div className="border-r border-b border-white" />
                <div className="border-r border-b border-white" />
                <div className="border-b border-white" />
                <div className="border-r border-white" />
                <div className="border-r border-white" />
                <div />
              </div>
            </div>
          </div>

          {/* Zoom controls & Reset */}
          <div className="w-full px-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.2)}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="p-1.5 rounded-xl text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] disabled:opacity-30 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min="1"
              max="3.5"
              step="0.01"
              value={zoom}
              onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
              aria-label="Zoom photo"
              className="flex-1 h-1.5 bg-[var(--ksl-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--ksl-accent)]"
            />

            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.2)}
              disabled={zoom >= 3.5}
              aria-label="Zoom in"
              className="p-1.5 rounded-xl text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] disabled:opacity-30 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset zoom and position"
              title="Reset position"
              className="p-1.5 rounded-xl text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[var(--ksl-border)] bg-[var(--ksl-surface)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirmCrop}
            disabled={exporting || !imageUrl}
            className={getButtonClasses({ variant: 'primary', size: 'sm' })}
          >
            {exporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Applying...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Set photo</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

