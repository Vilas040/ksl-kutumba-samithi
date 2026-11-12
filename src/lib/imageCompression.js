const MAX_DIMENSION = 256;
const TARGET_MAX_BYTES = 100 * 1024; // 100 KB target (bucket limit is 200 KB)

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

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressAvatarImage(file) {
  if (!file) {
    throw new Error('Please select an image file.');
  }

  const isImageMime = file.type && file.type.startsWith('image/');
  const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(
    file.name || ''
  );

  if (!isImageMime && !hasImageExt) {
    throw new Error('Please select an image file (JPG, PNG, or WebP).');
  }

  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  if (!srcW || !srcH) {
    throw new Error('That file does not appear to be a valid image.');
  }

  const scale = Math.min(MAX_DIMENSION / srcW, MAX_DIMENSION / srcH, 1);
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Your browser could not process this image.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Prefer WebP around 0.8 quality, fallback to JPEG if WebP encoding isn't supported
  let mimeType = 'image/webp';
  let extension = 'webp';
  let blob = await canvasToBlob(canvas, mimeType, 0.82);

  if (!blob || blob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    extension = 'jpg';
    blob = await canvasToBlob(canvas, mimeType, 0.82);
  }

  // Step down quality if still above 100 KB
  const qualities = [0.74, 0.65, 0.55, 0.45];
  for (const q of qualities) {
    if (blob && blob.size <= TARGET_MAX_BYTES) break;
    const nextBlob = await canvasToBlob(canvas, mimeType, q);
    if (nextBlob) blob = nextBlob;
  }

  if (!blob || blob.size > 200 * 1024) {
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
}

