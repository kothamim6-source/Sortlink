export interface ResizedSocialImageResult {
  dataUrl: string;
  width: number;
  height: number;
  origWidth: number;
  origHeight: number;
  resized: boolean;
}

const TARGET_WIDTH = 1200;
const TARGET_HEIGHT = 630;
const MAX_TARGET_BYTES = 320 * 1024;
const DIRECT_UPLOAD_FALLBACK_MAX_BYTES = 5 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((b64Len * 3) / 4);
}

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  return /\.(?:jpe?g|png|webp|gif|bmp|avif|svg|ico|tiff?)$/i.test(file.name || '');
}

/**
 * Auto-resizes any image dimension or aspect ratio into a fast, crisp 1200x630 JPEG
 * optimized for Facebook Comments and WhatsApp Channel rich link previews.
 */
export async function prepareSocialCardImageDataUrl(
  file: File
): Promise<ResizedSocialImageResult> {
  let objectUrl = '';
  let bitmap: ImageBitmap | null = null;
  try {
    let source: CanvasImageSource;
    let origWidth = 0;
    let origHeight = 0;

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file, {
          resizeWidth: 1600,
          resizeQuality: 'medium',
        });
        source = bitmap;
        origWidth = bitmap.width;
        origHeight = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      const img = await loadImageElement(objectUrl);
      source = img;
      origWidth = img.naturalWidth || img.width || TARGET_WIDTH;
      origHeight = img.naturalHeight || img.height || TARGET_HEIGHT;
    }

    if (origWidth <= 0 || origHeight <= 0) {
      throw new Error('Invalid image dimensions.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = TARGET_WIDTH;
    canvas.height = TARGET_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';

    const srcRatio = origWidth / origHeight;
    const targetRatio = TARGET_WIDTH / TARGET_HEIGHT;

    // Landscape photos near 1.91:1 fill the 1200x630 card edge-to-edge cleanly.
    // Portrait, square, or ultra-wide photos use an ultra-fast micro-canvas blurred backdrop
    // (avoids slow CPU ctx.filter blur on mobile) with the full uncropped image centered.
    if (srcRatio >= 1.45 && srcRatio <= 2.35) {
      let drawW = TARGET_WIDTH;
      let drawH = TARGET_HEIGHT;
      if (srcRatio > targetRatio) {
        drawH = TARGET_HEIGHT;
        drawW = drawH * srcRatio;
      } else {
        drawW = TARGET_WIDTH;
        drawH = drawW / srcRatio;
      }
      const dx = (TARGET_WIDTH - drawW) / 2;
      const dy = (TARGET_HEIGHT - drawH) / 2;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
      ctx.drawImage(source!, dx, dy, drawW, drawH);
    } else {
      const tinyCanvas = document.createElement('canvas');
      tinyCanvas.width = 48;
      tinyCanvas.height = 26;
      const tinyCtx = tinyCanvas.getContext('2d');
      if (tinyCtx) {
        tinyCtx.imageSmoothingEnabled = true;
        let bgW = 48;
        let bgH = 26;
        if (srcRatio > targetRatio) {
          bgH = 26;
          bgW = bgH * srcRatio;
        } else {
          bgW = 48;
          bgH = bgW / srcRatio;
        }
        tinyCtx.drawImage(source!, (48 - bgW) / 2, (26 - bgH) / 2, bgW, bgH);
        ctx.drawImage(tinyCanvas, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
      }

      ctx.fillStyle = 'rgba(9, 13, 22, 0.42)';
      ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

      ctx.imageSmoothingQuality = 'high';
      const scale = Math.min(TARGET_WIDTH / origWidth, TARGET_HEIGHT / origHeight);
      const fgW = origWidth * scale;
      const fgH = origHeight * scale;
      const fgX = (TARGET_WIDTH - fgW) / 2;
      const fgY = (TARGET_HEIGHT - fgH) / 2;
      ctx.drawImage(source!, fgX, fgY, fgW, fgH);
    }

    let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    if (estimateBase64Bytes(dataUrl) > MAX_TARGET_BYTES) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }

    return {
      dataUrl,
      width: TARGET_WIDTH,
      height: TARGET_HEIGHT,
      origWidth,
      origHeight,
      resized: true,
    };
  } catch (err) {
    const rawMime = (file.type || '').toLowerCase();
    const rawAllowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (rawAllowed.includes(rawMime) && file.size <= DIRECT_UPLOAD_FALLBACK_MAX_BYTES) {
      const dataUrl = await readFileAsDataUrl(file);
      return {
        dataUrl,
        width: TARGET_WIDTH,
        height: TARGET_HEIGHT,
        origWidth: 0,
        origHeight: 0,
        resized: false,
      };
    }
    throw err;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      try {
        bitmap.close();
      } catch {
        // ignore close error
      }
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
