const AVATAR_MAX_DIMENSION = 256;
const AVATAR_TARGET_MAX_BYTES = 100 * 1024; // 100 KB target (bucket limit is 200 KB)

const POST_MAX_DIMENSION = 1280;
const POST_TARGET_MAX_BYTES = 300 * 1024; // 300 KB target
const POST_BUCKET_MAX_BYTES = 500 * 1024; // 500 KB Supabase bucket cap

const CHAT_MAX_DIMENSION = 1280;
const CHAT_TARGET_MAX_BYTES = 300 * 1024; // 300 KB target
const CHAT_BUCKET_MAX_BYTES = 8 * 1024 * 1024; // 8 MB Supabase chat-media bucket cap

const STICKER_MAX_DIMENSION = 256;
const STICKER_TARGET_MAX_BYTES = 60 * 1024; // 60 KB target
const STICKER_BUCKET_MAX_BYTES = 100 * 1024; // 100 KB Supabase stickers bucket cap

export function computeFittedDimensions(srcW, srcH, maxDimension) {
  const w = Number(srcW);
  const h = Number(srcH);
  const cap = Number(maxDimension);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    throw new Error('Image dimensions must be positive numbers.');
  }
  if (!Number.isFinite(cap) || cap <= 0) {
    throw new Error('Maximum dimension must be a positive number.');
  }
  const scale = Math.min(cap / w, cap / h, 1);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

function validateIsImageFile(file) {
  if (!file) {
    throw new Error('Please select an image file.');
  }

  const isImageMime = file.type && file.type.startsWith('image/');
  const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(
    file.name || ''
  );

  if (!isImageMime && !hasImageExt) {
    throw new Error('Only image files are allowed (JPG, PNG, WebP, or GIF).');
  }
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image file.'));
    };
    img.src = objectUrl;
  });
}

async function decodeOrientedImageSource(file) {
  // createImageBitmap with imageOrientation: 'from-image' ensures phone EXIF
  // rotation is respected consistently without double-rotating.
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          if (typeof bitmap.close === 'function') bitmap.close();
        },
      };
    } catch {
      // Fallback to <img> decoding below (e.g. older browsers or unsupported options)
    }
  }

  const img = await loadImageFromFile(file);
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => {},
  };
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function compressImageWithLimits(
  file,
  {
    maxDimension,
    targetBytes,
    hardMaxBytes,
    initialQuality,
    stepQualities,
    preserveTransparency = false,
  }
) {
  validateIsImageFile(file);

  const decoded = await decodeOrientedImageSource(file);
  try {
    const srcW = decoded.width;
    const srcH = decoded.height;

    if (!srcW || !srcH) {
      throw new Error('That file does not appear to be a valid image.');
    }

    let { width: targetW, height: targetH } = computeFittedDimensions(
      srcW,
      srcH,
      maxDimension
    );

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Your browser could not process this image.');
    }

    if (preserveTransparency) {
      ctx.clearRect(0, 0, targetW, targetH);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

    let mimeType = 'image/webp';
    let extension = 'webp';
    let blob = await canvasToBlob(canvas, mimeType, initialQuality);

    if (!blob || blob.type !== 'image/webp') {
      if (preserveTransparency) {
        mimeType = 'image/png';
        extension = 'png';
        blob = await canvasToBlob(canvas, mimeType);
      } else {
        mimeType = 'image/jpeg';
        extension = 'jpg';
        blob = await canvasToBlob(canvas, mimeType, initialQuality);
      }
    }

    for (const q of stepQualities) {
      if (blob && blob.size <= targetBytes) break;
      if (mimeType === 'image/png') break;
      const nextBlob = await canvasToBlob(canvas, mimeType, q);
      if (nextBlob) blob = nextBlob;
    }

    // If a high-detail photo is still above targetBytes, step down max dimension slightly
    const fallbackCap = preserveTransparency ? 192 : 960;
    if (blob && blob.size > targetBytes && maxDimension > fallbackCap) {
      const { width: fbW, height: fbH } = computeFittedDimensions(
        srcW,
        srcH,
        fallbackCap
      );
      if (fbW < targetW || fbH < targetH) {
        const fbCanvas = document.createElement('canvas');
        fbCanvas.width = fbW;
        fbCanvas.height = fbH;
        const fbCtx = fbCanvas.getContext('2d');
        if (fbCtx) {
          if (preserveTransparency) {
            fbCtx.clearRect(0, 0, fbW, fbH);
          } else {
            fbCtx.fillStyle = '#FFFFFF';
            fbCtx.fillRect(0, 0, fbW, fbH);
          }
          fbCtx.drawImage(decoded.source, 0, 0, fbW, fbH);
          for (const q of [0.75, 0.62, 0.5]) {
            const fbBlob = await canvasToBlob(
              fbCanvas,
              mimeType,
              mimeType === 'image/png' ? undefined : q
            );
            if (fbBlob && (!blob || fbBlob.size < blob.size)) {
              blob = fbBlob;
              targetW = fbW;
              targetH = fbH;
            }
            if (blob && blob.size <= targetBytes) break;
          }
        }
      }
    }

    if (!blob || blob.size > hardMaxBytes) {
      throw new Error(
        'Image is still too large after compression. Please pick a smaller image.'
      );
    }

    const previewUrl = URL.createObjectURL(blob);
    return {
      blob,
      previewUrl,
      width: targetW,
      height: targetH,
      sizeBytes: blob.size,
      mimeType,
      extension,
    };
  } finally {
    decoded.cleanup();
  }
}

export async function compressAvatarImage(file) {
  return compressImageWithLimits(file, {
    maxDimension: AVATAR_MAX_DIMENSION,
    targetBytes: AVATAR_TARGET_MAX_BYTES,
    hardMaxBytes: 200 * 1024,
    initialQuality: 0.82,
    stepQualities: [0.74, 0.65, 0.55, 0.45],
  });
}

export async function compressPostImage(file) {
  return compressImageWithLimits(file, {
    maxDimension: POST_MAX_DIMENSION,
    targetBytes: POST_TARGET_MAX_BYTES,
    hardMaxBytes: POST_BUCKET_MAX_BYTES,
    initialQuality: 0.8,
    stepQualities: [0.72, 0.62, 0.52, 0.42],
  });
}

export async function compressChatImage(file) {
  return compressImageWithLimits(file, {
    maxDimension: CHAT_MAX_DIMENSION,
    targetBytes: CHAT_TARGET_MAX_BYTES,
    hardMaxBytes: CHAT_BUCKET_MAX_BYTES,
    initialQuality: 0.8,
    stepQualities: [0.72, 0.62, 0.52, 0.42],
  });
}

export async function compressStickerImage(file) {
  return compressImageWithLimits(file, {
    maxDimension: STICKER_MAX_DIMENSION,
    targetBytes: STICKER_TARGET_MAX_BYTES,
    hardMaxBytes: STICKER_BUCKET_MAX_BYTES,
    initialQuality: 0.85,
    stepQualities: [0.76, 0.66, 0.56, 0.45, 0.35],
    preserveTransparency: true,
  });
}
