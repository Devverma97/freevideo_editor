import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Images,
  Trash2,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  FIT_MODES,
  TEXT_STYLE_PRESETS,
  TRANSITION_OPTIONS,
  VIDEO_FORMATS,
  formatTimecode,
} from '../../constants/presets';
import { getMediaThumbnailUrl } from '../../lib/mediaRegistry';
import { getOrientationLabel } from '../../lib/timeline';
import type {
  AnimationType,
  FitMode,
  PhotoItem,
  ProjectDefaults,
  TextAlign,
  TextOverlay,
  TextStylePresetId,
  TransitionType,
  VideoFormatId,
} from '../../types/project';
import { Button } from '../ui/Button';

interface RightInspectorProps {
  format: VideoFormatId;
  defaults: ProjectDefaults;
  selectedPhoto: PhotoItem | null;
  selectedPhotoIndex: number;
  photoCount: number;
  selectedText: TextOverlay | null;
  totalDurationSec: number;
  onChangeFormat: (format: VideoFormatId) => void;
  onUpdateDefaults: (patch: Partial<ProjectDefaults>) => void;
  onUpdatePhoto: (photoId: string, patch: Partial<Omit<PhotoItem, 'id' | 'mediaId'>>) => void;
  onDeletePhoto: (photoId: string) => void;
  onMovePhoto: (fromIndex: number, toIndex: number) => void;
  onUpdateText: (textId: string, patch: Partial<Omit<TextOverlay, 'id'>>) => void;
  onDeleteText: (textId: string) => void;
  onApplyDurationToAll: (durationSec: number) => void;
  onApplyFitModeToAll: (fitMode: FitMode) => void;
  onApplyAnimationToAll: (animation: AnimationType) => void;
  onApplyTransitionToAll: (transition: TransitionType, transitionDurationSec?: number) => void;
  onNotify: (message: string) => void;
}

const COLOR_SWATCHES = ['#FFFFFF', '#18181B', '#FDE047', '#38BDF8', '#FB7185', '#E4E4E7'];

export function RightInspector({
  format,
  defaults,
  selectedPhoto,
  selectedPhotoIndex,
  photoCount,
  selectedText,
  totalDurationSec,
  onChangeFormat,
  onUpdateDefaults,
  onUpdatePhoto,
  onDeletePhoto,
  onMovePhoto,
  onUpdateText,
  onDeleteText,
  onApplyDurationToAll,
  onApplyFitModeToAll,
  onApplyAnimationToAll,
  onApplyTransitionToAll,
  onNotify,
}: RightInspectorProps) {
  const [section, setSection] = useState<'item' | 'project'>(
    selectedText || selectedPhoto ? 'item' : 'project'
  );

  useEffect(() => {
    setSection(selectedText || selectedPhoto ? 'item' : 'project');
  }, [selectedText?.id, selectedPhoto?.id]);

  const hasSelection = Boolean(selectedText || selectedPhoto);
  const activeSection = hasSelection ? section : 'project';

  const thumb = selectedPhoto
    ? getMediaThumbnailUrl(selectedPhoto.mediaId) ?? selectedPhoto.thumbnailUrl
    : undefined;

  return (
    <aside className="w-[276px] shrink-0 bg-surface border-l border-border overflow-y-auto p-4 space-y-5 h-full">
      {/* Mode Switcher when a photo or text overlay is selected */}
      {hasSelection ? (
        <div className="grid grid-cols-2 gap-1 p-1 bg-canvas rounded-lg">
          <button
            type="button"
            onClick={() => setSection('item')}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
              activeSection === 'item'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {selectedText ? 'Selected Text' : 'Selected Photo'}
          </button>
          <button
            type="button"
            onClick={() => setSection('project')}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
              activeSection === 'project'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Video Format
          </button>
        </div>
      ) : (
        <div className="pb-3 border-b border-border">
          <h2 className="text-sm font-semibold text-ink">Project Settings</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Format and defaults for new photos
          </p>
        </div>
      )}

      {activeSection === 'item' && selectedText ? (
        <div className="space-y-4">
          {/* Content */}
          <section className="space-y-1.5">
            <label
              htmlFor="text-overlay-content"
              className="text-xs font-medium text-ink-secondary block"
            >
              Text Content
            </label>
            <textarea
              id="text-overlay-content"
              rows={2}
              value={selectedText.content}
              onChange={(e) =>
                onUpdateText(selectedText.id, { content: e.target.value })
              }
              placeholder="Write your caption…"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink resize-none focus:outline-none focus:border-accent"
            />
          </section>

          {/* Style Preset */}
          <section className="space-y-1.5 pt-3 border-t border-border">
            <label
              htmlFor="text-style-select"
              className="text-xs font-medium text-ink-secondary block"
            >
              Style Preset
            </label>
            <select
              id="text-style-select"
              value={selectedText.stylePreset}
              onChange={(e) => {
                const presetId = e.target.value as TextStylePresetId;
                const preset = TEXT_STYLE_PRESETS.find((p) => p.id === presetId);
                onUpdateText(selectedText.id, {
                  stylePreset: presetId,
                  ...(preset ? { fontSize: preset.defaultFontSize } : {}),
                });
              }}
              className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-xs text-ink focus:outline-none focus:border-accent"
            >
              {TEXT_STYLE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </section>

          {/* Size & Alignment */}
          <section className="space-y-3 pt-3 border-t border-border">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary font-medium">Size</span>
                <span className="font-mono text-ink tabular-nums">
                  {selectedText.fontSize}px
                </span>
              </div>
              <input
                type="range"
                min={16}
                max={96}
                step={1}
                value={selectedText.fontSize}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { fontSize: Number(e.target.value) })
                }
                aria-label="Text font size"
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary block">
                Alignment
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-canvas rounded-lg">
                {(
                  [
                    { id: 'left', icon: AlignLeft, label: 'Left' },
                    { id: 'center', icon: AlignCenter, label: 'Center' },
                    { id: 'right', icon: AlignRight, label: 'Right' },
                  ] as Array<{
                    id: TextAlign;
                    icon: React.ComponentType<{ className?: string }>;
                    label: string;
                  }>
                ).map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Align ${label}`}
                    onClick={() => onUpdateText(selectedText.id, { align: id })}
                    className={`rounded-md py-1.5 flex items-center justify-center transition-colors ${
                      selectedText.align === id
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Color */}
          <section className="space-y-2 pt-3 border-t border-border">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-secondary">Color</span>
              <input
                type="color"
                value={selectedText.color}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { color: e.target.value })
                }
                aria-label="Custom text color"
                className="h-6 w-8 rounded border border-border bg-surface cursor-pointer"
              />
            </div>
            <div className="flex items-center gap-2">
              {COLOR_SWATCHES.map((swatch) => {
                const active =
                  selectedText.color.toLowerCase() === swatch.toLowerCase();
                return (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Color ${swatch}`}
                    onClick={() => onUpdateText(selectedText.id, { color: swatch })}
                    style={{ backgroundColor: swatch }}
                    className={`h-6 w-6 rounded-full border transition-transform ${
                      active
                        ? 'border-accent ring-2 ring-accent/30 scale-110'
                        : 'border-border-strong'
                    }`}
                  />
                );
              })}
            </div>
          </section>

          {/* Position */}
          <section className="space-y-2.5 pt-3 border-t border-border">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-secondary">Position</span>
              <div className="flex items-center gap-1">
                {[
                  { label: 'Top', y: 0.16 },
                  { label: 'Mid', y: 0.5 },
                  { label: 'Low', y: 0.84 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onUpdateText(selectedText.id, {
                        positionX: 0.5,
                        positionY: preset.y,
                      })
                    }
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-canvas hover:bg-border text-ink-secondary"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-ink-muted">Horizontal</span>
                <span className="font-mono text-ink tabular-nums">
                  {Math.round(selectedText.positionX * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={selectedText.positionX}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { positionX: Number(e.target.value) })
                }
                aria-label="Text horizontal position"
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-ink-muted">Vertical</span>
                <span className="font-mono text-ink tabular-nums">
                  {Math.round(selectedText.positionY * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.06}
                max={0.94}
                step={0.01}
                value={selectedText.positionY}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { positionY: Number(e.target.value) })
                }
                aria-label="Text vertical position"
                className="w-full studio-slider"
              />
            </div>
          </section>

          {/* Timing */}
          <section className="space-y-2.5 pt-3 border-t border-border">
            <p className="text-xs font-medium text-ink-secondary">Display Timing</p>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-ink-muted">Start time</span>
                <span className="font-mono text-ink tabular-nums">
                  {formatTimecode(selectedText.startTimeSec)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, totalDurationSec)}
                step={0.1}
                value={selectedText.startTimeSec}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { startTimeSec: Number(e.target.value) })
                }
                aria-label="Text start time"
                className="w-full studio-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-ink-muted">Duration</span>
                <span className="font-mono text-ink tabular-nums">
                  {selectedText.durationSec.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={Math.max(3, totalDurationSec)}
                step={0.1}
                value={selectedText.durationSec}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { durationSec: Number(e.target.value) })
                }
                aria-label="Text display duration"
                className="w-full studio-slider"
              />
            </div>
          </section>

          <section className="pt-3 border-t border-border">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => onDeleteText(selectedText.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Text
            </Button>
          </section>
        </div>
      ) : activeSection === 'item' && selectedPhoto ? (
        <div className="space-y-5">
          {/* Selected Photo Summary */}
          <div className="flex items-center gap-3 pb-4 border-b border-border">
            <div className="h-14 w-14 rounded-lg bg-canvas border border-border overflow-hidden flex items-center justify-center shrink-0">
              {thumb ? (
                <img
                  src={thumb}
                  alt={selectedPhoto.fileName}
                  className="h-full w-full object-contain"
                />
              ) : (
                <Images className="h-5 w-5 text-ink-muted" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink truncate">
                {selectedPhoto.fileName}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted font-mono tabular-nums">
                {selectedPhoto.naturalWidth} × {selectedPhoto.naturalHeight}
              </p>
              <p className="text-[11px] text-ink-muted">
                Photo {selectedPhotoIndex + 1} of {photoCount} ·{' '}
                {getOrientationLabel(
                  selectedPhoto.naturalWidth,
                  selectedPhoto.naturalHeight
                )}
              </p>
            </div>
          </div>

          {/* Individual Duration */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="selected-duration-input"
                className="text-xs font-medium text-ink-secondary"
              >
                Duration (seconds)
              </label>
              <input
                id="selected-duration-input"
                type="number"
                min={0.5}
                max={30}
                step={0.5}
                value={selectedPhoto.durationSec}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (!Number.isNaN(val)) {
                    onUpdatePhoto(selectedPhoto.id, { durationSec: val });
                  }
                }}
                className="w-16 h-7 rounded-md border border-border bg-surface px-2 text-right font-mono text-xs text-ink tabular-nums focus:outline-none focus:border-accent"
              />
            </div>

            <input
              type="range"
              min={0.5}
              max={15}
              step={0.5}
              value={Math.min(15, selectedPhoto.durationSec)}
              onChange={(e) =>
                onUpdatePhoto(selectedPhoto.id, {
                  durationSec: Number(e.target.value),
                })
              }
              aria-label="Selected photo duration slider"
              className="w-full studio-slider"
            />

            {photoCount > 1 && (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => {
                  onApplyDurationToAll(selectedPhoto.durationSec);
                  onNotify(
                    `Set all ${photoCount} photos to ${selectedPhoto.durationSec.toFixed(1)}s.`
                  );
                }}
              >
                Apply {selectedPhoto.durationSec.toFixed(1)}s to all photos
              </Button>
            )}
          </section>

          {/* Framing */}
          <section className="space-y-2.5 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-ink-secondary">
                Photo Framing
              </label>
              {photoCount > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyFitModeToAll(selectedPhoto.fitMode);
                    onNotify('Applied framing mode to all photos.');
                  }}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Apply to all
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-canvas rounded-lg">
              {FIT_MODES.map((mode) => {
                const active = selectedPhoto.fitMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdatePhoto(selectedPhoto.id, {
                        fitMode: mode.id as FitMode,
                      })
                    }
                    className={`rounded-md py-1.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {mode.id === 'blur' ? 'Blur BG' : mode.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              {FIT_MODES.find((m) => m.id === selectedPhoto.fitMode)?.description}
            </p>
          </section>

          {/* Animation */}
          <section className="space-y-2 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <label
                htmlFor="photo-animation-select"
                className="text-xs font-medium text-ink-secondary"
              >
                Animation
              </label>
              {photoCount > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyAnimationToAll(selectedPhoto.animation);
                    onNotify('Applied animation to all photos.');
                  }}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Apply to all
                </button>
              )}
            </div>
            <select
              id="photo-animation-select"
              value={selectedPhoto.animation}
              onChange={(e) =>
                onUpdatePhoto(selectedPhoto.id, {
                  animation: e.target.value as AnimationType,
                })
              }
              className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-xs text-ink focus:outline-none focus:border-accent"
            >
              {ANIMATION_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} — {option.summary}
                </option>
              ))}
            </select>
          </section>

          {/* Transition After */}
          <section className="space-y-2 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <label
                htmlFor="photo-transition-select"
                className="text-xs font-medium text-ink-secondary"
              >
                Transition After
              </label>
              {photoCount > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyTransitionToAll(
                      selectedPhoto.transitionOut,
                      selectedPhoto.transitionDurationSec
                    );
                    onNotify('Applied transition to all photos.');
                  }}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Apply to all
                </button>
              )}
            </div>
            <select
              id="photo-transition-select"
              value={selectedPhoto.transitionOut}
              onChange={(e) =>
                onUpdatePhoto(selectedPhoto.id, {
                  transitionOut: e.target.value as TransitionType,
                })
              }
              className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-xs text-ink focus:outline-none focus:border-accent"
            >
              {TRANSITION_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} — {option.summary}
                </option>
              ))}
            </select>

            {selectedPhoto.transitionOut !== 'none' && (
              <div className="pt-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-ink-muted">Transition Speed</span>
                  <span className="font-mono text-ink tabular-nums">
                    {selectedPhoto.transitionDurationSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.5}
                  step={0.1}
                  value={selectedPhoto.transitionDurationSec}
                  onChange={(e) =>
                    onUpdatePhoto(selectedPhoto.id, {
                      transitionDurationSec: Number(e.target.value),
                    })
                  }
                  aria-label="Selected photo transition duration"
                  className="w-full studio-slider"
                />
              </div>
            )}
          </section>

          {/* Reorder & Remove Actions */}
          <section className="pt-4 border-t border-border space-y-2">
            {photoCount > 1 && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedPhotoIndex === 0}
                  onClick={() =>
                    onMovePhoto(selectedPhotoIndex, selectedPhotoIndex - 1)
                  }
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Earlier
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedPhotoIndex === photoCount - 1}
                  onClick={() =>
                    onMovePhoto(selectedPhotoIndex, selectedPhotoIndex + 1)
                  }
                >
                  Later
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => onDeletePhoto(selectedPhoto.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Photo
            </Button>
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Aspect Ratio */}
          <section className="space-y-2.5">
            <label className="text-xs font-medium text-ink-secondary block">
              Video Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {VIDEO_FORMATS.map((option) => {
                const active = format === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onChangeFormat(option.id)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border bg-surface hover:bg-surface-subtle text-ink'
                    }`}
                  >
                    <p className="font-mono text-xs font-semibold tabular-nums">
                      {option.id}
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 truncate ${
                        active ? 'text-accent/80' : 'text-ink-muted'
                      }`}
                    >
                      {option.shortLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Photo Framing Default */}
          <section className="space-y-2.5 pt-4 border-t border-border">
            <label className="text-xs font-medium text-ink-secondary block">
              Default Framing
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-canvas rounded-lg">
              {FIT_MODES.map((mode) => {
                const active = defaults.fitMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateDefaults({ fitMode: mode.id as FitMode })}
                    className={`rounded-md py-1.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {mode.id === 'blur' ? 'Blur BG' : mode.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              {FIT_MODES.find((m) => m.id === defaults.fitMode)?.description}
            </p>
          </section>

          {/* Default Duration */}
          <section className="space-y-2.5 pt-4 border-t border-border">
            <div className="flex items-center justify-between">
              <label
                htmlFor="default-duration-slider"
                className="text-xs font-medium text-ink-secondary"
              >
                Default Photo Duration
              </label>
              <span className="font-mono text-xs font-medium text-ink tabular-nums">
                {defaults.durationSec.toFixed(1)}s
              </span>
            </div>
            <input
              id="default-duration-slider"
              type="range"
              min={0.5}
              max={15}
              step={0.5}
              value={Math.min(15, defaults.durationSec)}
              onChange={(e) =>
                onUpdateDefaults({ durationSec: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <div className="flex justify-between text-[11px] font-mono text-ink-muted tabular-nums">
              <span>0.5s</span>
              <span>7.5s</span>
              <span>15.0s</span>
            </div>
          </section>

          {/* Default Animation */}
          <section className="space-y-2 pt-4 border-t border-border">
            <label
              htmlFor="default-animation-select"
              className="text-xs font-medium text-ink-secondary block"
            >
              Default Animation
            </label>
            <select
              id="default-animation-select"
              value={defaults.animation}
              onChange={(e) =>
                onUpdateDefaults({ animation: e.target.value as AnimationType })
              }
              className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-xs text-ink focus:outline-none focus:border-accent"
            >
              {ANIMATION_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} — {option.summary}
                </option>
              ))}
            </select>
          </section>

          {/* Default Transition */}
          <section className="space-y-2 pt-4 border-t border-border">
            <label
              htmlFor="default-transition-select"
              className="text-xs font-medium text-ink-secondary block"
            >
              Default Transition
            </label>
            <select
              id="default-transition-select"
              value={defaults.transition}
              onChange={(e) =>
                onUpdateDefaults({ transition: e.target.value as TransitionType })
              }
              className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-xs text-ink focus:outline-none focus:border-accent"
            >
              {TRANSITION_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} — {option.summary}
                </option>
              ))}
            </select>
          </section>
        </div>
      )}
    </aside>
  );
}
