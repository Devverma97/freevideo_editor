import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  ImagePlus,
  Pause,
  Play,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  FIT_MODES,
  TRANSITION_OPTIONS,
  formatTimecode,
  getFormatOption,
} from '../../constants/presets';
import {
  getCachedBlurCanvas,
  getCachedImage,
  loadCachedImage,
} from '../../lib/imageCache';
import { renderFrameAtTime } from '../../lib/canvasRenderer';
import { drawTextOverlays } from '../../lib/textRenderer';
import type { PhotoScheduleSegment } from '../../lib/timeline';
import type {
  PhotoItem,
  ProjectDefaults,
  TextOverlay,
  VideoFormatId,
} from '../../types/project';
import { Button } from '../ui/Button';

interface PreviewStageProps {
  format: VideoFormatId;
  defaults: ProjectDefaults;
  schedule: PhotoScheduleSegment[];
  textOverlays: TextOverlay[];
  selectedPhoto: PhotoItem | null;
  currentTimeSec: number;
  totalDurationSec: number;
  isPlaying: boolean;
  isMuted: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onToggleMute: () => void;
  onAddPhotosClick: () => void;
}

const PREVIEW_ASSETS = {
  getImage: getCachedImage,
  getBlurBackdrop: getCachedBlurCanvas,
};

export function PreviewStage({
  format,
  defaults,
  schedule,
  textOverlays,
  selectedPhoto,
  currentTimeSec,
  totalDurationSec,
  isPlaying,
  isMuted,
  onTogglePlay,
  onRestart,
  onSeek,
  onToggleMute,
  onAddPhotosClick,
}: PreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [assetsVersion, setAssetsVersion] = useState(0);

  const formatOption = getFormatOption(format);
  const hasPhotos = schedule.length > 0;

  // Determine preview resolution keeping exact target aspect ratio for crisp text/image rendering
  const canvasLogicalDims = formatOption.dimensions720;

  // Preload all referenced photo bitmaps into the shared cache
  useEffect(() => {
    let cancelled = false;
    const mediaIds = Array.from(new Set(schedule.map((seg) => seg.photo.mediaId)));
    const uncached = mediaIds.filter((id) => !getCachedImage(id));
    if (uncached.length === 0) return;

    Promise.all(uncached.map((id) => loadCachedImage(id))).then(() => {
      if (!cancelled) {
        setAssetsVersion((v) => v + 1);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [schedule]);

  // Draw the exact current video timestamp via the shared deterministic Canvas renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasPhotos) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderFrameAtTime(
      ctx,
      canvasLogicalDims.width,
      canvasLogicalDims.height,
      schedule,
      currentTimeSec,
      PREVIEW_ASSETS,
      (frameCtx, w, h, t) => drawTextOverlays(frameCtx, w, h, t, textOverlays)
    );
  }, [
    hasPhotos,
    schedule,
    textOverlays,
    currentTimeSec,
    canvasLogicalDims.width,
    canvasLogicalDims.height,
    assetsVersion,
  ]);

  const activeSeg =
    schedule.find(
      (seg) => currentTimeSec >= seg.startSec && currentTimeSec < seg.endSec
    ) ?? schedule[schedule.length - 1];

  const activePhoto = activeSeg?.photo ?? selectedPhoto;
  const activeFit = activePhoto?.fitMode ?? defaults.fitMode;
  const activeAnimation = activePhoto?.animation ?? defaults.animation;
  const activeTransition = activePhoto?.transitionOut ?? defaults.transition;

  const fitLabel = FIT_MODES.find((m) => m.id === activeFit)?.label ?? activeFit;
  const animationLabel =
    ANIMATION_OPTIONS.find((a) => a.id === activeAnimation)?.label ?? activeAnimation;
  const transitionLabel =
    TRANSITION_OPTIONS.find((t) => t.id === activeTransition)?.label ?? activeTransition;

  const frameSizingClass =
    format === '16:9'
      ? 'w-full max-w-[720px] max-h-full'
      : 'h-full max-h-[440px] max-w-full';

  return (
    <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-canvas">
      {/* Centered Canvas Stage */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-8 overflow-hidden gap-3">
        <div
          className={`relative ${formatOption.aspectClass} ${frameSizingClass} ${
            hasPhotos ? 'bg-zinc-950' : 'bg-surface'
          } rounded-xl border border-border shadow-sm flex flex-col items-center justify-center text-center overflow-hidden transition-all duration-200`}
        >
          {hasPhotos ? (
            <canvas
              ref={canvasRef}
              width={canvasLogicalDims.width}
              height={canvasLogicalDims.height}
              aria-label="Live video preview canvas"
              className="block h-full w-full"
            />
          ) : (
            <div className="px-6 py-8 flex flex-col items-center">
              <div className="h-12 w-12 rounded-xl bg-canvas border border-border flex items-center justify-center">
                <Film className="h-5 w-5 text-ink-muted" />
              </div>

              <h3 className="mt-4 text-sm font-semibold text-ink">
                Your video preview appears here
              </h3>
              <p className="mt-1.5 text-xs text-ink-muted max-w-[260px] leading-relaxed">
                Add photographs to begin building your video. No watermark is ever
                added.
              </p>

              <Button
                variant="secondary"
                size="sm"
                className="mt-5"
                onClick={onAddPhotosClick}
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Add Photos
              </Button>
            </div>
          )}
        </div>

        {/* Quiet Metadata Line Below Preview */}
        <p className="text-[11px] text-ink-muted font-mono tabular-nums text-center">
          {formatOption.id} · {fitLabel} · {animationLabel} · {transitionLabel}
          {hasPhotos ? ' · Space to play/pause' : ''}
        </p>
      </div>

      {/* Playback Transport Bar */}
      <div className="h-14 shrink-0 bg-surface border-t border-border px-4 flex items-center gap-3">
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={onRestart}
            disabled={totalDurationSec === 0}
            aria-label="Go to start"
          >
            <SkipBack className="h-4 w-4" />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            title={
              totalDurationSec === 0
                ? 'Add photos to play preview'
                : isPlaying
                  ? 'Pause (Space)'
                  : 'Play (Space)'
            }
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 ml-0.5" />
            )}
          </Button>
        </div>

        <span className="font-mono text-xs text-ink tabular-nums w-14 shrink-0">
          {formatTimecode(currentTimeSec)}
        </span>

        <input
          type="range"
          min={0}
          max={Math.max(totalDurationSec, 0.1)}
          step={0.03}
          value={totalDurationSec > 0 ? Math.min(currentTimeSec, totalDurationSec) : 0}
          disabled={totalDurationSec === 0}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Preview timeline scrubber"
          className="flex-1 min-w-0 studio-slider disabled:opacity-50"
        />

        <span className="font-mono text-xs text-ink-muted tabular-nums w-14 text-right shrink-0">
          {formatTimecode(totalDurationSec)}
        </span>

        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4 text-ink-muted" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </Button>
      </div>
    </main>
  );
}
