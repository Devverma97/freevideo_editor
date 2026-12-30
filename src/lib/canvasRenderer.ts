import type { AnimationType, FitMode } from '../types/project';
import type { PhotoScheduleSegment } from './timeline';

export interface RenderAssetResolver {
  getImage: (mediaId: string) => HTMLImageElement | HTMLCanvasElement | ImageBitmap | null;
  getBlurBackdrop?: (mediaId: string) => HTMLCanvasElement | null;
}

export type CanvasFrameOverlayHook = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number
) => void;

const STAGE_BG = '#09090B';

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function getSourceDimensions(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap
): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  return { width: source.width, height: source.height };
}

interface Transform {
  scale: number;
  translateXFrac: number;
  translateYFrac: number;
}

function getAnimationTransform(animation: AnimationType, progress: number): Transform {
  const p = Math.max(0, Math.min(1, progress));
  // Subtle ease-in-out curve for gentle, natural photographic motion
  const e = p * 0.65 + easeInOutCubic(p) * 0.35;

  switch (animation) {
    case 'zoom-in':
      return { scale: 1.0 + 0.12 * e, translateXFrac: 0, translateYFrac: 0 };
    case 'zoom-out':
      return { scale: 1.12 - 0.12 * e, translateXFrac: 0, translateYFrac: 0 };
    case 'pan-left':
      return { scale: 1.14, translateXFrac: 0.045 - 0.09 * e, translateYFrac: 0 };
    case 'pan-right':
      return { scale: 1.14, translateXFrac: -0.045 + 0.09 * e, translateYFrac: 0 };
    case 'ken-burns':
      return {
        scale: 1.02 + 0.13 * e,
        translateXFrac: -0.025 + 0.05 * e,
        translateYFrac: -0.015 + 0.03 * e,
      };
    case 'none':
    default:
      return { scale: 1, translateXFrac: 0, translateYFrac: 0 };
  }
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  width: number,
  height: number
): void {
  const { width: sw, height: sh } = getSourceDimensions(source);
  if (sw <= 0 || sh <= 0) return;

  const scale = Math.max(width / sw, height / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;
  ctx.drawImage(source, dx, dy, drawW, drawH);
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  width: number,
  height: number
): void {
  const { width: sw, height: sh } = getSourceDimensions(source);
  if (sw <= 0 || sh <= 0) return;

  const scale = Math.min(width / sw, height / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;
  ctx.drawImage(source, dx, dy, drawW, drawH);
}

function drawPhotoLayer(
  ctx: CanvasRenderingContext2D,
  segment: PhotoScheduleSegment,
  progress: number,
  width: number,
  height: number,
  assets: RenderAssetResolver,
  offsetX = 0,
  alpha = 1
): void {
  const source = assets.getImage(segment.photo.mediaId);
  const fitMode: FitMode = segment.photo.fitMode;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(offsetX, 0);

  // Clip strictly inside this layer's frame bounds (essential for slide transitions)
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  // Solid stage fill behind photo
  ctx.fillStyle = STAGE_BG;
  ctx.fillRect(0, 0, width, height);

  if (!source) {
    ctx.restore();
    return;
  }

  // Optional blurred backdrop stays steady so foreground motion feels cinematic
  if (fitMode === 'blur') {
    const blurBackdrop = assets.getBlurBackdrop?.(segment.photo.mediaId);
    if (blurBackdrop) {
      drawCover(ctx, blurBackdrop, width, height);
    } else {
      ctx.save();
      try {
        ctx.filter = 'blur(20px)';
      } catch {
        // Ignore if unsupported
      }
      drawCover(ctx, source, width, height);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(0, 0, width, height);
  }

  // Apply animation transform cleanly around canvas center
  const t = getAnimationTransform(segment.photo.animation, progress);
  ctx.save();
  ctx.translate(
    width / 2 + t.translateXFrac * width,
    height / 2 + t.translateYFrac * height
  );
  ctx.scale(t.scale, t.scale);
  ctx.translate(-width / 2, -height / 2);

  if (fitMode === 'fill') {
    drawCover(ctx, source, width, height);
  } else {
    drawContain(ctx, source, width, height);
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Pure, deterministic frame renderer shared by both live Preview and Stage 5 MP4 Export.
 * Guarantees pixel-accurate visual parity between preview playback and downloaded video.
 */
export function renderFrameAtTime(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  schedule: PhotoScheduleSegment[],
  timeSec: number,
  assets: RenderAssetResolver,
  overlayHook?: CanvasFrameOverlayHook
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = STAGE_BG;
  ctx.fillRect(0, 0, width, height);

  if (schedule.length === 0) {
    ctx.restore();
    return;
  }

  const lastSeg = schedule[schedule.length - 1];
  const clampedTime = Math.max(0, Math.min(timeSec, lastSeg.endSec));

  // Locate active segment
  let activeIndex = schedule.findIndex(
    (seg) => clampedTime >= seg.startSec && clampedTime < seg.endSec
  );
  if (activeIndex === -1) {
    activeIndex = schedule.length - 1;
  }

  const current = schedule[activeIndex];
  const next = schedule[activeIndex + 1];
  const rawProgress =
    current.durationSec > 0
      ? (clampedTime - current.startSec) / current.durationSec
      : 0;
  const progress = Math.max(0, Math.min(1, rawProgress));

  const transDur = current.effectiveTransitionOutSec;
  const inTransition =
    Boolean(next) &&
    current.photo.transitionOut !== 'none' &&
    transDur > 0 &&
    clampedTime >= current.endSec - transDur;

  if (!inTransition || !next) {
    drawPhotoLayer(ctx, current, progress, width, height, assets);
  } else {
    const tp = Math.max(
      0,
      Math.min(1, (clampedTime - (current.endSec - transDur)) / transDur)
    );
    const eased = easeInOutCubic(tp);

    switch (current.photo.transitionOut) {
      case 'fade': {
        if (tp < 0.5) {
          const outAlpha = 1 - tp * 2;
          drawPhotoLayer(ctx, current, progress, width, height, assets, 0, outAlpha);
        } else {
          const inAlpha = (tp - 0.5) * 2;
          drawPhotoLayer(ctx, next, 0, width, height, assets, 0, inAlpha);
        }
        break;
      }

      case 'cross-dissolve': {
        drawPhotoLayer(ctx, current, progress, width, height, assets, 0, 1);
        drawPhotoLayer(ctx, next, 0, width, height, assets, 0, eased);
        break;
      }

      case 'slide-left': {
        drawPhotoLayer(ctx, current, progress, width, height, assets, -eased * width, 1);
        drawPhotoLayer(ctx, next, 0, width, height, assets, (1 - eased) * width, 1);
        break;
      }

      case 'slide-right': {
        drawPhotoLayer(ctx, current, progress, width, height, assets, eased * width, 1);
        drawPhotoLayer(ctx, next, 0, width, height, assets, -(1 - eased) * width, 1);
        break;
      }

      default:
        drawPhotoLayer(ctx, current, progress, width, height, assets);
    }
  }

  // Optional overlay layer hook (used in Stage 4 for text captions & Stage 5 export)
  if (overlayHook) {
    overlayHook(ctx, width, height, clampedTime);
  }

  ctx.restore();
}
