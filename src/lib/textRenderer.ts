import type { TextOverlay } from '../types/project';

function getFontSpec(overlay: TextOverlay, scaledSize: number): string {
  switch (overlay.stylePreset) {
    case 'bold-banner':
      return `700 ${scaledSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
    case 'minimal-caption':
      return `500 ${scaledSize}px "DM Sans", ui-sans-serif, system-ui, sans-serif`;
    case 'subtitle-box':
      return `500 ${scaledSize}px "DM Sans", ui-sans-serif, system-ui, sans-serif`;
    case 'editorial':
      return `italic 500 ${scaledSize}px Georgia, "Times New Roman", serif`;
    case 'classic':
    default:
      return `700 ${scaledSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Pure deterministic Canvas 2D text overlay renderer shared by live Preview and Stage 5 MP4 Export.
 * Uses normalized 0..1 coordinates and a 720px reference scale so 720p and 1080p match identically.
 */
export function drawTextOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  overlays: TextOverlay[]
): void {
  if (overlays.length === 0) return;

  const scaleFactor = Math.min(width, height) / 720;

  for (const overlay of overlays) {
    const start = overlay.startTimeSec;
    const end = overlay.startTimeSec + overlay.durationSec;
    if (timeSec < start || timeSec > end) continue;

    const rawText = overlay.content.trim();
    if (!rawText) continue;

    const displayText =
      overlay.stylePreset === 'bold-banner' ? rawText.toUpperCase() : overlay.content;

    // Gentle fade-in / fade-out envelope so text enters smoothly
    const fadeDur = Math.min(0.22, overlay.durationSec * 0.25);
    let alpha = 1;
    if (fadeDur > 0.01) {
      if (timeSec - start < fadeDur) {
        alpha = (timeSec - start) / fadeDur;
      } else if (end - timeSec < fadeDur) {
        alpha = (end - timeSec) / fadeDur;
      }
    }

    const fontSize = Math.max(12, Math.round(overlay.fontSize * scaleFactor));
    const lineHeight = fontSize * 1.24;
    const maxLineWidth = width * 0.86;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = getFontSpec(overlay, fontSize);
    ctx.textBaseline = 'middle';
    ctx.textAlign = overlay.align;

    const lines = wrapTextLines(ctx, displayText, maxLineWidth);
    const totalHeight = lines.length * lineHeight;

    let maxMeasuredWidth = 0;
    for (const line of lines) {
      const m = ctx.measureText(line).width;
      if (m > maxMeasuredWidth) maxMeasuredWidth = m;
    }

    const anchorX = overlay.positionX * width;
    const centerY = overlay.positionY * height;
    const topY = centerY - totalHeight / 2;

    // Compute box horizontal origin matching text alignment
    let boxLeft = anchorX - maxMeasuredWidth / 2;
    if (overlay.align === 'left') {
      boxLeft = anchorX;
    } else if (overlay.align === 'right') {
      boxLeft = anchorX - maxMeasuredWidth;
    }

    const padX = fontSize * 0.48;
    const padY = fontSize * 0.28;

    // Preset backdrop plates
    if (overlay.stylePreset === 'bold-banner') {
      ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
      drawRoundedRect(
        ctx,
        boxLeft - padX,
        topY - padY,
        maxMeasuredWidth + padX * 2,
        totalHeight + padY * 2,
        8 * scaleFactor
      );
      ctx.fill();
    } else if (overlay.stylePreset === 'subtitle-box') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      drawRoundedRect(
        ctx,
        boxLeft - padX,
        topY - padY * 0.75,
        maxMeasuredWidth + padX * 2,
        totalHeight + padY * 1.5,
        6 * scaleFactor
      );
      ctx.fill();
    } else {
      // Soft contrast shadow for legibility on bright photography
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = Math.max(4, fontSize * 0.26);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(1, fontSize * 0.05);
    }

    ctx.fillStyle = overlay.color;
    lines.forEach((line, index) => {
      const y = topY + lineHeight * (index + 0.5);
      ctx.fillText(line, anchorX, y);
    });

    ctx.restore();
  }
}
