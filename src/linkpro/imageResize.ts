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
const MAX_TARGET_BYTES = 380 * 1024;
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
 * Auto-resizes any image dimension or aspect ratio into a crisp 1200x630 JPEG
 * optimized for Facebook Comments and WhatsApp Channel rich link previews.
 */
export async function prepareSocialCardImageDataUrl(
  file: File
): Promise<ResizedSocialImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const origWidth = img.naturalWidth || img.width || TARGET_WIDTH;
    const origHeight = img.naturalHeight || img.height || TARGET_HEIGHT;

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
    ctx.imageSmoothingQuality = 'high';

    const srcRatio = origWidth / origHeight;
    const targetRatio = TARGET_WIDTH / TARGET_HEIGHT;

    // Landscape photos near 1.91:1 fill the 1200x630 card edge-to-edge cleanly.
    // Portrait, square, or ultra-wide photos use a blurred ambient background fill
    // with the full uncropped image centered so faces and text are never cut off.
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
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

      let bgW = TARGET_WIDTH;
      let bgH = TARGET_HEIGHT;
      if (srcRatio > targetRatio) {
        bgH = TARGET_HEIGHT;
        bgW = bgH * srcRatio;
      } else {
        bgW = TARGET_WIDTH;
        bgH = bgW / srcRatio;
      }
      const bgX = (TARGET_WIDTH - bgW) / 2;
      const bgY = (TARGET_HEIGHT - bgH) / 2;

      ctx.save();
      try {
        ctx.filter = 'blur(26px) brightness(0.62)';
      } catch {
        // Ignore if ctx.filter is unsupported
      }
      ctx.drawImage(img, bgX - 24, bgY - 24, bgW + 48, bgH + 48);
      ctx.restore();

      ctx.fillStyle = 'rgba(9, 13, 22, 0.28)';
      ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

      const scale = Math.min(TARGET_WIDTH / origWidth, TARGET_HEIGHT / origHeight);
      const fgW = origWidth * scale;
      const fgH = origHeight * scale;
      const fgX = (TARGET_WIDTH - fgW) / 2;
      const fgY = (TARGET_HEIGHT - fgH) / 2;
      ctx.drawImage(img, fgX, fgY, fgW, fgH);
    }

    let dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    for (const q of [0.8, 0.72, 0.64]) {
      if (estimateBase64Bytes(dataUrl) <= MAX_TARGET_BYTES) break;
      dataUrl = canvas.toDataURL('image/jpeg', q);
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
    URL.revokeObjectURL(objectUrl);
  }
}
