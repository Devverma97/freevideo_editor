import type { PhotoItem } from '../types/project';

export interface PhotoScheduleSegment {
  photo: PhotoItem;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  effectiveTransitionOutSec: number;
}

export function clampDuration(seconds: number): number {
  if (!Number.isFinite(seconds)) return 3;
  return Math.round(Math.min(30, Math.max(0.5, seconds)) * 10) / 10;
}

export function buildTimelineSchedule(photos: PhotoItem[]): PhotoScheduleSegment[] {
  let cursor = 0;
  return photos.map((photo, index) => {
    const durationSec = clampDuration(photo.durationSec);
    const startSec = cursor;
    const endSec = cursor + durationSec;
    cursor = endSec;

    const next = photos[index + 1];
    let effectiveTransitionOutSec = 0;
    if (next && photo.transitionOut !== 'none') {
      const maxAllowed = Math.min(durationSec, clampDuration(next.durationSec)) * 0.45;
      effectiveTransitionOutSec = Math.min(photo.transitionDurationSec, maxAllowed);
    }

    return {
      photo,
      index,
      startSec,
      endSec,
      durationSec,
      effectiveTransitionOutSec,
    };
  });
}

export function getTotalDurationSec(photos: PhotoItem[]): number {
  const total = photos.reduce((sum, photo) => sum + clampDuration(photo.durationSec), 0);
  return Math.round(total * 10) / 10;
}

export function getOrientationLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return 'Unknown';
  const ratio = width / height;
  if (ratio > 1.12) return 'Landscape';
  if (ratio < 0.88) return 'Portrait';
  return 'Square';
}
