import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { getResolutionDimensions } from '../constants/presets';
import type { Project } from '../types/project';
import {
  decodeAudioFile,
  hasDecodedAudioBuffer,
  renderAudioTrackToWav,
} from './audioEngine';
import { renderFrameAtTime } from './canvasRenderer';
import {
  getCachedBlurCanvas,
  getCachedImage,
  loadCachedImage,
} from './imageCache';
import { getMediaEntry } from './mediaRegistry';
import { drawTextOverlays } from './textRenderer';
import { buildTimelineSchedule, getTotalDurationSec } from './timeline';

export type ExportStage =
  | 'idle'
  | 'loading-engine'
  | 'preparing-media'
  | 'rendering-audio'
  | 'rendering-frames'
  | 'encoding-mp4'
  | 'done'
  | 'cancelled'
  | 'error';

export interface ExportProgressUpdate {
  stage: ExportStage;
  percent: number; // 0..100
  message: string;
  currentFrame?: number;
  totalFrames?: number;
}

export interface BrowserCompatibilityCheck {
  supported: boolean;
  issues: string[];
  warnings: string[];
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
}

const CORE_CDN_URLS = [
  'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd',
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd',
];

const EXPORT_ASSETS = {
  getImage: getCachedImage,
  getBlurBackdrop: getCachedBlurCanvas,
};

export function checkExportCompatibility(project: Project): BrowserCompatibilityCheck {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (typeof WebAssembly === 'undefined') {
    issues.push('This browser does not support WebAssembly required for MP4 encoding.');
  }
  if (typeof Worker === 'undefined') {
    issues.push('This browser does not support Web Workers for background video rendering.');
  }
  if (typeof HTMLCanvasElement === 'undefined') {
    issues.push('HTML5 Canvas is unavailable in this environment.');
  } else {
    const testCanvas = document.createElement('canvas');
    if (!testCanvas.getContext('2d') || typeof testCanvas.toBlob !== 'function') {
      issues.push('Canvas image encoding is unavailable in this browser.');
    }
  }

  const totalDuration = getTotalDurationSec(project.photos);
  if (project.photos.length === 0 || totalDuration <= 0) {
    issues.push('Add at least one photo before exporting.');
  }

  if (totalDuration > 60 && project.exportSettings.resolution === '1080p') {
    warnings.push(
      'Long 1080p videos can use significant memory in the browser. Consider 720p if export feels slow.'
    );
  }
  if (project.photos.length > 40) {
    warnings.push(
      'Projects with more than 40 photos may take several minutes to render locally.'
    );
  }

  return {
    supported: issues.length === 0,
    issues,
    warnings,
  };
}

export function buildSafeFileName(projectName: string): string {
  const cleaned = projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${cleaned || 'framestory-video'}.mp4`;
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException('Export cancelled by user.', 'AbortError');
  }
}

async function loadFFmpegInstance(
  signal: AbortSignal,
  onProgress: (update: ExportProgressUpdate) => void
): Promise<FFmpeg> {
  onProgress({
    stage: 'loading-engine',
    percent: 2,
    message: 'Loading video encoder… (first export downloads encoder files once)',
  });

  const ffmpeg = new FFmpeg();
  let lastError: unknown = null;

  for (const baseURL of CORE_CDN_URLS) {
    throwIfAborted(signal);
    try {
      const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
      throwIfAborted(signal);
      const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
      throwIfAborted(signal);
      await ffmpeg.load({ coreURL, wasmURL });
      return ffmpeg;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }
      lastError = error;
    }
  }

  throw new Error(
    `Could not load the FFmpeg.wasm encoder. Check your internet connection and try again.${
      lastError instanceof Error ? ` (${lastError.message})` : ''
    }`
  );
}

function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality = 0.9
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode video frame from canvas.'));
          return;
        }
        try {
          const buf = await blob.arrayBuffer();
          resolve(new Uint8Array(buf));
        } catch (err) {
          reject(err);
        }
      },
      'image/jpeg',
      quality
    );
  });
}

function toEvenDimension(value: number): number {
  const rounded = Math.round(value);
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

export async function exportProjectToMp4(
  project: Project,
  signal: AbortSignal,
  onProgress: (update: ExportProgressUpdate) => void
): Promise<ExportResult> {
  const schedule = buildTimelineSchedule(project.photos);
  const totalDurationSec = getTotalDurationSec(project.photos);
  if (schedule.length === 0 || totalDurationSec <= 0) {
    throw new Error('Add at least one photo before exporting.');
  }

  const rawDims = getResolutionDimensions(
    project.format,
    project.exportSettings.resolution
  );
  const width = toEvenDimension(rawDims.width);
  const height = toEvenDimension(rawDims.height);
  const fps = project.exportSettings.fps || 30;
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));

  let ffmpeg: FFmpeg | null = null;
  const writtenFiles: string[] = [];
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize Canvas 2D context for rendering.');
  }

  const onAbort = () => {
    if (ffmpeg) {
      try {
        ffmpeg.terminate();
      } catch {
        // Ignore termination cleanup errors
      }
    }
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    // 1. Lazy-load FFmpeg.wasm worker
    ffmpeg = await loadFFmpegInstance(signal, onProgress);
    throwIfAborted(signal);

    // 2. Ensure all photos (and audio buffer if attached) are ready in memory
    onProgress({
      stage: 'preparing-media',
      percent: 6,
      message: `Preparing ${schedule.length} ${schedule.length === 1 ? 'photo' : 'photos'}…`,
    });

    const uniqueMediaIds = Array.from(new Set(schedule.map((s) => s.photo.mediaId)));
    for (let i = 0; i < uniqueMediaIds.length; i++) {
      throwIfAborted(signal);
      const loaded = await loadCachedImage(uniqueMediaIds[i]);
      if (!loaded) {
        throw new Error('One or more photos could not be loaded for export.');
      }
    }

    // 3. Render trimmed, volume-adjusted, faded audio track to WAV if present
    let hasAudioFile = false;
    if (project.audioTrack) {
      throwIfAborted(signal);
      onProgress({
        stage: 'rendering-audio',
        percent: 9,
        message: 'Preparing synchronized audio track…',
      });

      if (!hasDecodedAudioBuffer(project.audioTrack.mediaId)) {
        const entry = getMediaEntry(project.audioTrack.mediaId);
        if (entry) {
          await decodeAudioFile(project.audioTrack.mediaId, entry.blob);
        }
      }

      const wavBytes = await renderAudioTrackToWav(
        project.audioTrack,
        totalDurationSec
      );
      if (wavBytes && wavBytes.byteLength > 0) {
        await ffmpeg.writeFile('audio.wav', wavBytes);
        writtenFiles.push('audio.wav');
        hasAudioFile = true;
      }
    }

    // 4. Render every exact frame via the shared Canvas engine + text overlay renderer
    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex++) {
      throwIfAborted(signal);
      const timeSec = Math.min(totalDurationSec, frameIndex / fps);

      renderFrameAtTime(
        ctx,
        width,
        height,
        schedule,
        timeSec,
        EXPORT_ASSETS,
        (frameCtx, w, h, t) => drawTextOverlays(frameCtx, w, h, t, project.textOverlays)
      );

      const frameName = `frame_${String(frameIndex).padStart(5, '0')}.jpg`;
      const jpgBytes = await canvasToJpegBytes(offscreen, 0.9);
      await ffmpeg.writeFile(frameName, jpgBytes);
      writtenFiles.push(frameName);

      // Yield periodically and report genuine frame progress (10% -> 65%)
      if (frameIndex % 2 === 0 || frameIndex === totalFrames - 1) {
        const fraction = (frameIndex + 1) / totalFrames;
        const pct = Math.round(10 + fraction * 55);
        onProgress({
          stage: 'rendering-frames',
          percent: pct,
          message: `Rendering frame ${frameIndex + 1} of ${totalFrames}…`,
          currentFrame: frameIndex + 1,
          totalFrames,
        });
      }

      if (frameIndex % 8 === 7) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    throwIfAborted(signal);

    // 5. Encode frames (+ optional AAC audio) to universal H.264 MP4
    onProgress({
      stage: 'encoding-mp4',
      percent: 66,
      message: 'Encoding H.264 MP4 video…',
    });

    const handleFFmpegProgress = ({ progress }: { progress: number }) => {
      if (signal.aborted) return;
      const safe = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
      const pct = Math.round(66 + safe * 33);
      onProgress({
        stage: 'encoding-mp4',
        percent: Math.min(99, pct),
        message: `Encoding MP4… ${Math.round(safe * 100)}%`,
      });
    };

    ffmpeg.on('progress', handleFFmpegProgress);

    const args: string[] = [
      '-framerate',
      String(fps),
      '-i',
      'frame_%05d.jpg',
    ];

    if (hasAudioFile) {
      args.push('-i', 'audio.wav');
    }

    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-pix_fmt',
      'yuv420p'
    );

    if (hasAudioFile) {
      args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
    }

    args.push('-movflags', '+faststart', '-y', 'output.mp4');

    const exitCode = await ffmpeg.exec(args);
    ffmpeg.off('progress', handleFFmpegProgress);

    throwIfAborted(signal);

    if (exitCode !== 0) {
      throw new Error(`Encoder exited with code ${exitCode}. Please try 720p or fewer photos.`);
    }

    writtenFiles.push('output.mp4');
    const outputData = await ffmpeg.readFile('output.mp4');
    if (!(outputData instanceof Uint8Array) || outputData.byteLength === 0) {
      throw new Error('Rendered MP4 file was empty.');
    }

    // Copy into standalone ArrayBuffer to guarantee clean Blob construction
    const safeBytes = new Uint8Array(outputData.byteLength);
    safeBytes.set(outputData);
    const blob = new Blob([safeBytes], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    onProgress({
      stage: 'done',
      percent: 100,
      message: 'Your MP4 video is ready to download.',
    });

    return {
      blob,
      url,
      fileName: buildSafeFileName(project.name),
      sizeBytes: blob.size,
      width,
      height,
      fps,
      durationSec: totalDurationSec,
    };
  } finally {
    signal.removeEventListener('abort', onAbort);

    // Release temporary offscreen canvas backing memory
    offscreen.width = 0;
    offscreen.height = 0;

    // Clean up virtual filesystem files and terminate worker cleanly
    if (ffmpeg) {
      if (!signal.aborted) {
        for (const name of writtenFiles) {
          try {
            await ffmpeg.deleteFile(name);
          } catch {
            // Ignore cleanup failure
          }
        }
      }
      try {
        ffmpeg.terminate();
      } catch {
        // Ignore terminate cleanup failure
      }
    }
  }
}
