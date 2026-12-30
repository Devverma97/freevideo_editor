import { getMediaObjectUrl } from './mediaRegistry';

interface CachedImage {
  element: HTMLImageElement;
  blurCanvas: HTMLCanvasElement | null;
}

const imageCache = new Map<string, CachedImage>();
const pendingLoads = new Map<string, Promise<HTMLImageElement | null>>();

const BLUR_CANVAS_MAX_EDGE = 240;

function buildBlurCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
  const naturalW = img.naturalWidth || 1;
  const naturalH = img.naturalHeight || 1;
  const scale = Math.min(1, BLUR_CANVAS_MAX_EDGE / Math.max(naturalW, naturalH));
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Use filter when available; gracefully degrade with soft downscale/upscale
  try {
    ctx.filter = 'blur(12px)';
  } catch {
    // Ignore unsupported canvas filter
  }
  ctx.drawImage(img, -16, -16, w + 32, h + 32);
  try {
    ctx.filter = 'none';
  } catch {
    // Ignore
  }

  return canvas;
}

export function getCachedImage(mediaId: string): HTMLImageElement | null {
  const cached = imageCache.get(mediaId);
  if (cached && cached.element.complete && cached.element.naturalWidth > 0) {
    return cached.element;
  }
  return null;
}

export function getCachedBlurCanvas(mediaId: string): HTMLCanvasElement | null {
  const cached = imageCache.get(mediaId);
  if (!cached || !cached.element.complete || cached.element.naturalWidth <= 0) {
    return null;
  }
  if (!cached.blurCanvas) {
    cached.blurCanvas = buildBlurCanvas(cached.element);
  }
  return cached.blurCanvas;
}

export function loadCachedImage(mediaId: string): Promise<HTMLImageElement | null> {
  const existing = getCachedImage(mediaId);
  if (existing) {
    return Promise.resolve(existing);
  }

  const inflight = pendingLoads.get(mediaId);
  if (inflight) {
    return inflight;
  }

  const url = getMediaObjectUrl(mediaId);
  if (!url) {
    return Promise.resolve(null);
  }

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      pendingLoads.delete(mediaId);
      imageCache.set(mediaId, {
        element: img,
        blurCanvas: null,
      });
      resolve(img);
    };
    img.onerror = () => {
      pendingLoads.delete(mediaId);
      resolve(null);
    };
    img.src = url;
  });

  pendingLoads.set(mediaId, promise);
  return promise;
}

export function clearImageCache(): void {
  for (const entry of imageCache.values()) {
    if (entry.blurCanvas) {
      entry.blurCanvas.width = 0;
      entry.blurCanvas.height = 0;
      entry.blurCanvas = null;
    }
  }
  imageCache.clear();
  pendingLoads.clear();
}
