import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  formatTimecode,
  getFormatOption,
  getResolutionDimensions,
} from '../../constants/presets';
import { getTotalDurationSec } from '../../lib/timeline';
import {
  checkExportCompatibility,
  exportProjectToMp4,
  type ExportProgressUpdate,
  type ExportResult,
} from '../../lib/videoExporter';
import type { ExportResolution, Project } from '../../types/project';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  project: Project;
  onChangeResolution: (resolution: ExportResolution) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportDialog({
  open,
  onClose,
  project,
  onChangeResolution,
}: ExportDialogProps) {
  const [progress, setProgress] = useState<ExportProgressUpdate>({
    stage: 'idle',
    percent: 0,
    message: '',
  });
  const [result, setResult] = useState<ExportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const isWorking =
    progress.stage === 'loading-engine' ||
    progress.stage === 'preparing-media' ||
    progress.stage === 'rendering-audio' ||
    progress.stage === 'rendering-frames' ||
    progress.stage === 'encoding-mp4';

  const formatOption = getFormatOption(project.format);
  const dims = getResolutionDimensions(project.format, project.exportSettings.resolution);
  const totalDurationSec = useMemo(
    () => getTotalDurationSec(project.photos),
    [project.photos]
  );
  const totalFrames = Math.max(0, Math.round(totalDurationSec * project.exportSettings.fps));

  const compatibility = useMemo(
    () => checkExportCompatibility(project),
    [project]
  );

  // Clean up generated MP4 object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
    };
  }, []);

  const releasePreviousResult = () => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  };

  const handleClose = () => {
    if (isWorking) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    }
    releasePreviousResult();
    setErrorMessage(null);
    setProgress({ stage: 'idle', percent: 0, message: '' });
    onClose();
  };

  const handleStartExport = async () => {
    if (!compatibility.supported) return;

    releasePreviousResult();
    setErrorMessage(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const exportResult = await exportProjectToMp4(
        project,
        controller.signal,
        (update) => {
          setProgress(update);
        }
      );
      resultUrlRef.current = exportResult.url;
      setResult(exportResult);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setProgress({
          stage: 'cancelled',
          percent: 0,
          message: 'Export was cancelled.',
        });
      } else {
        const message =
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred during video rendering.';
        setErrorMessage(message);
        setProgress({
          stage: 'error',
          percent: 0,
          message,
        });
      }
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
  };

  const handleDownload = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = result.url;
    link.download = result.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Export MP4 Video"
      description={
        progress.stage === 'done'
          ? 'Your video rendered locally with no watermark.'
          : 'Render your edits directly inside your browser as a real H.264 MP4.'
      }
      maxWidthClass="max-w-lg"
    >
      {progress.stage === 'done' && result ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>MP4 ready to download</span>
          </div>

          {/* Actual rendered MP4 playback preview */}
          <div className="rounded-xl overflow-hidden bg-zinc-950 border border-border flex items-center justify-center max-h-[260px]">
            <video
              src={result.url}
              controls
              playsInline
              className="max-h-[260px] w-auto max-w-full"
            />
          </div>

          <dl className="divide-y divide-border border-y border-border text-xs">
            <div className="py-2 flex items-center justify-between">
              <dt className="text-ink-muted">File name</dt>
              <dd className="font-mono text-ink truncate max-w-[240px]">
                {result.fileName}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-ink-muted">Output details</dt>
              <dd className="font-mono text-ink tabular-nums">
                {result.width} × {result.height} · {result.fps} FPS ·{' '}
                {formatTimecode(result.durationSec)}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between">
              <dt className="text-ink-muted">File size</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatFileSize(result.sizeBytes)}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                releasePreviousResult();
                setProgress({ stage: 'idle', percent: 0, message: '' });
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Export Again
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleClose}>
                Done
              </Button>
              <Button variant="primary" size="sm" onClick={handleDownload}>
                <Download className="h-3.5 w-3.5" />
                Download MP4
              </Button>
            </div>
          </div>
        </div>
      ) : isWorking ? (
        <div className="space-y-5 py-2">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 text-accent animate-spin shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">
                {progress.message || 'Rendering video…'}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                {dims.width} × {dims.height} · {project.exportSettings.fps} FPS ·{' '}
                {formatTimecode(totalDurationSec)}
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-ink tabular-nums shrink-0">
              {progress.percent}%
            </span>
          </div>

          {/* Genuine progress bar driven by rendered frames & FFmpeg progress ratio */}
          <div
            role="progressbar"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full rounded-full bg-canvas overflow-hidden"
          >
            <div
              className="h-full bg-accent rounded-full transition-[width] duration-150"
              style={{ width: `${Math.max(2, progress.percent)}%` }}
            />
          </div>

          <p className="text-xs text-ink-muted leading-relaxed">
            Keep this tab open while encoding finishes. Processing happens locally on
            your device with no watermark added.
          </p>

          <div className="flex items-center justify-end">
            <Button variant="secondary" size="sm" onClick={handleCancelExport}>
              Cancel Export
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Resolution Choice */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-ink-secondary block">
              Resolution
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['720p', '1080p'] as ExportResolution[]).map((res) => {
                const optionDims = getResolutionDimensions(project.format, res);
                const active = project.exportSettings.resolution === res;
                return (
                  <button
                    key={res}
                    type="button"
                    onClick={() => onChangeResolution(res)}
                    className={`rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active
                        ? 'border-accent bg-accent-soft'
                        : 'border-border bg-surface hover:bg-surface-subtle'
                    }`}
                  >
                    <p
                      className={`text-sm font-semibold ${
                        active ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {res}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                      {optionDims.width} × {optionDims.height}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary Rows */}
          <dl className="divide-y divide-border border-y border-border text-xs">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-muted">Format</dt>
              <dd className="font-mono text-ink tabular-nums">
                MP4 · {formatOption.id} ({dims.width} × {dims.height})
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-muted">Codecs</dt>
              <dd className="font-mono text-ink">
                {project.audioTrack ? 'H.264 / AAC' : 'H.264 (No audio)'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-muted">Duration & Frames</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatTimecode(totalDurationSec)} · {totalFrames} frames @{' '}
                {project.exportSettings.fps} FPS
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-muted">Watermark</dt>
              <dd className="font-medium text-ink">None</dd>
            </div>
          </dl>

          {/* Compatibility Errors */}
          {compatibility.issues.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {compatibility.issues.map((issue) => (
                  <p key={issue}>{issue}</p>
                ))}
              </div>
            </div>
          )}

          {/* Compatibility Warnings */}
          {compatibility.warnings.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {compatibility.warnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            </div>
          )}

          {/* Error / Cancelled Notice */}
          {(progress.stage === 'error' || progress.stage === 'cancelled') && (
            <div className="flex items-start gap-2.5 rounded-lg bg-canvas border border-border p-3 text-xs text-ink-secondary">
              <AlertCircle className="h-4 w-4 text-ink-muted shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {errorMessage || progress.message}
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={handleClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!compatibility.supported}
              onClick={() => void handleStartExport()}
            >
              {progress.stage === 'error' || progress.stage === 'cancelled'
                ? 'Try Again'
                : 'Start Export'}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
