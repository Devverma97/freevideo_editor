import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Images,
  Loader2,
  Music,
  Pause,
  Play,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  TEXT_STYLE_PRESETS,
  TRANSITION_OPTIONS,
  formatTimecode,
} from '../../constants/presets';
import { getCachedWaveformPeaks } from '../../lib/audioEngine';
import { getMediaThumbnailUrl } from '../../lib/mediaRegistry';
import { getOrientationLabel } from '../../lib/timeline';
import type {
  AnimationType,
  AudioTrack,
  EditorTab,
  PhotoItem,
  ProjectDefaults,
  TextOverlay,
  TextStylePresetId,
  TransitionType,
} from '../../types/project';
import { Button } from '../ui/Button';

interface LeftPanelProps {
  activeTab: EditorTab;
  photos: PhotoItem[];
  selectedPhotoId: string | null;
  audioTrack: AudioTrack | null;
  isDecodingAudio: boolean;
  isPlaying: boolean;
  textOverlays: TextOverlay[];
  selectedTextId: string | null;
  defaults: ProjectDefaults;
  isImporting: boolean;
  onSelectTab: (tab: EditorTab) => void;
  onPickPhotos: (files: FileList) => void;
  onSelectPhoto: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onMovePhoto: (fromIndex: number, toIndex: number) => void;
  onPickAudio: (file: File) => void;
  onUpdateAudio: (patch: Partial<Omit<AudioTrack, 'id' | 'mediaId'>>) => void;
  onRemoveAudio: () => void;
  onTogglePlay: () => void;
  onAddText: (presetId?: TextStylePresetId) => void;
  onSelectText: (textId: string) => void;
  onDeleteText: (textId: string) => void;
  onUpdateDefaults: (patch: Partial<ProjectDefaults>) => void;
  onApplyAnimationToAll: (animation: AnimationType) => void;
  onApplyTransitionToAll: (transition: TransitionType, transitionDurationSec?: number) => void;
  onNotify: (message: string) => void;
}

const TABS: Array<{ id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'photos', label: 'Photos', icon: Images },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'transitions', label: 'Motion', icon: Sparkles },
];

export function LeftPanel({
  activeTab,
  photos,
  selectedPhotoId,
  audioTrack,
  isDecodingAudio,
  isPlaying,
  textOverlays,
  selectedTextId,
  defaults,
  isImporting,
  onSelectTab,
  onPickPhotos,
  onSelectPhoto,
  onDeletePhoto,
  onMovePhoto,
  onPickAudio,
  onUpdateAudio,
  onRemoveAudio,
  onTogglePlay,
  onAddText,
  onSelectText,
  onDeleteText,
  onUpdateDefaults,
  onApplyAnimationToAll,
  onApplyTransitionToAll,
  onNotify,
}: LeftPanelProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const peaks = getCachedWaveformPeaks(audioTrack?.mediaId);
  const trimmedDuration = audioTrack
    ? Math.max(0, audioTrack.trimEndSec - audioTrack.trimStartSec)
    : 0;

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDraggingOver(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      onPickPhotos(event.dataTransfer.files);
    }
  };

  return (
    <aside className="flex flex-col sm:flex-row bg-surface border-r border-border shrink-0 h-full overflow-hidden">
      {/* Slim Vertical Tab Rail */}
      <nav
        aria-label="Editor tools"
        className="flex sm:flex-col items-center justify-around sm:justify-start gap-1 p-2 border-b sm:border-b-0 sm:border-r border-border sm:w-[72px] shrink-0"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-2.5 sm:w-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                isActive
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-muted hover:bg-canvas hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Tab Drawer Content */}
      <div className="w-full sm:w-[264px] flex flex-col min-h-0 overflow-y-auto p-4">
        {activeTab === 'photos' && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">Photos</h2>
                <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                  {photos.length === 0
                    ? 'JPG, PNG, or WEBP · local only'
                    : `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} in project`}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isImporting}
              onClick={() => photoInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDrop}
              className={`w-full rounded-xl border border-dashed px-4 transition-colors focus-visible:outline-2 focus-visible:outline-accent flex flex-col items-center justify-center text-center gap-1.5 ${
                photos.length > 0 ? 'py-4' : 'py-7'
              } ${
                isDraggingOver
                  ? 'border-accent bg-accent-soft'
                  : 'border-border-strong bg-surface-subtle hover:bg-canvas'
              }`}
            >
              {isImporting ? (
                <>
                  <Loader2 className="h-5 w-5 text-accent animate-spin" />
                  <span className="text-xs font-medium text-ink">
                    Processing photos…
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-5 w-5 text-accent" />
                  <span className="text-sm font-medium text-ink">
                    {photos.length > 0 ? 'Add More Photos' : 'Add Photos'}
                  </span>
                  <span className="text-xs text-ink-muted">
                    Drop files or click to browse
                  </span>
                </>
              )}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onPickPhotos(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            {photos.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {photos.map((photo, index) => {
                  const thumb = getMediaThumbnailUrl(photo.mediaId) ?? photo.thumbnailUrl;
                  const isSelected = photo.id === selectedPhotoId;
                  return (
                    <div
                      key={photo.id}
                      onClick={() => onSelectPhoto(photo.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectPhoto(photo.id);
                        }
                      }}
                      className={`group flex items-center gap-2.5 rounded-lg border p-2 transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                        isSelected
                          ? 'border-accent bg-accent-soft/60'
                          : 'border-border bg-surface hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="h-11 w-11 rounded-md bg-canvas border border-border overflow-hidden shrink-0 flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={photo.fileName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Images className="h-4 w-4 text-ink-muted" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-ink truncate">
                          {photo.fileName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums truncate">
                          {photo.durationSec.toFixed(1)}s ·{' '}
                          {getOrientationLabel(photo.naturalWidth, photo.naturalHeight)}
                        </p>
                      </div>

                      <div
                        className="flex flex-col gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMovePhoto(index, index - 1)}
                          aria-label={`Move ${photo.fileName} up`}
                          className="h-5 w-5 rounded flex items-center justify-center text-ink-muted hover:bg-canvas hover:text-ink disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === photos.length - 1}
                          onClick={() => onMovePhoto(index, index + 1)}
                          aria-label={`Move ${photo.fileName} down`}
                          className="h-5 w-5 rounded flex items-center justify-center text-ink-muted hover:bg-canvas hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePhoto(photo.id);
                        }}
                        aria-label={`Delete ${photo.fileName}`}
                        title="Remove photo"
                        className="h-7 w-7 rounded-md flex items-center justify-center text-ink-muted hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pt-2 border-t border-border">
                <p className="text-xs text-ink-muted leading-relaxed">
                  Tip: You can mix landscape and portrait photos. Use{' '}
                  <span className="text-ink font-medium">Blur BG</span> in settings so
                  nothing gets awkwardly cropped or stretched.
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'music' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Background Music</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                MP3, WAV, M4A, or OGG · synced locally
              </p>
            </div>

            <button
              type="button"
              disabled={isDecodingAudio}
              onClick={() => audioInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-border-strong bg-surface-subtle hover:bg-canvas px-4 py-5 flex flex-col items-center justify-center text-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
            >
              {isDecodingAudio ? (
                <>
                  <Loader2 className="h-5 w-5 text-accent animate-spin" />
                  <span className="text-xs font-medium text-ink">Decoding audio…</span>
                </>
              ) : (
                <>
                  <Upload className="h-5 w-5 text-accent" />
                  <span className="text-sm font-medium text-ink">
                    {audioTrack ? 'Replace Audio' : 'Upload Audio'}
                  </span>
                  <span className="text-xs text-ink-muted">
                    Select a track from your device
                  </span>
                </>
              )}
            </button>
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onPickAudio(file);
                  e.target.value = '';
                }
              }}
            />

            {audioTrack ? (
              <div className="space-y-4 pt-2 border-t border-border">
                {/* Track Card & Quick Play */}
                <div className="flex items-center gap-2.5">
                  <Button
                    variant="secondary"
                    size="icon"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause video and music' : 'Play video and music'}
                  >
                    {isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 ml-0.5" />
                    )}
                  </Button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink truncate">
                      {audioTrack.fileName}
                    </p>
                    <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                      Used {formatTimecode(trimmedDuration)} / {formatTimecode(audioTrack.rawDurationSec)}
                    </p>
                  </div>
                </div>

                {/* Real Waveform Visualization with Active Trim Highlight */}
                {peaks.length > 0 && (
                  <div className="h-10 rounded-lg bg-canvas border border-border px-2 flex items-center gap-[2px] overflow-hidden">
                    {peaks.map((peak, i) => {
                      const posSec = (i / peaks.length) * audioTrack.rawDurationSec;
                      const inRange =
                        posSec >= audioTrack.trimStartSec && posSec <= audioTrack.trimEndSec;
                      return (
                        <span
                          key={i}
                          style={{ height: `${Math.round(peak * 100)}%` }}
                          className={`flex-1 rounded-full min-h-[3px] transition-colors ${
                            inRange ? 'bg-accent' : 'bg-border-strong'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Volume */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-secondary">Volume</span>
                    <span className="font-mono text-ink tabular-nums">
                      {Math.round(audioTrack.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={audioTrack.volume}
                    onChange={(e) => onUpdateAudio({ volume: Number(e.target.value) })}
                    aria-label="Music volume"
                    className="w-full studio-slider"
                  />
                </div>

                {/* Trim Start / End */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <p className="text-xs font-medium text-ink">Trim Audio</p>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink-muted">Start from</span>
                      <span className="font-mono text-ink tabular-nums">
                        {formatTimecode(audioTrack.trimStartSec)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, audioTrack.rawDurationSec - 0.5)}
                      step={0.1}
                      value={audioTrack.trimStartSec}
                      onChange={(e) =>
                        onUpdateAudio({ trimStartSec: Number(e.target.value) })
                      }
                      aria-label="Audio trim start"
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink-muted">End at</span>
                      <span className="font-mono text-ink tabular-nums">
                        {formatTimecode(audioTrack.trimEndSec)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Math.min(audioTrack.rawDurationSec, audioTrack.trimStartSec + 0.5)}
                      max={audioTrack.rawDurationSec}
                      step={0.1}
                      value={audioTrack.trimEndSec}
                      onChange={(e) =>
                        onUpdateAudio({ trimEndSec: Number(e.target.value) })
                      }
                      aria-label="Audio trim end"
                      className="w-full studio-slider"
                    />
                  </div>
                </div>

                {/* Fade In / Fade Out */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <p className="text-xs font-medium text-ink">Fades</p>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink-muted">Fade in</span>
                      <span className="font-mono text-ink tabular-nums">
                        {audioTrack.fadeInSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.1}
                      value={audioTrack.fadeInSec}
                      onChange={(e) =>
                        onUpdateAudio({ fadeInSec: Number(e.target.value) })
                      }
                      aria-label="Audio fade in duration"
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-ink-muted">Fade out</span>
                      <span className="font-mono text-ink tabular-nums">
                        {audioTrack.fadeOutSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.1}
                      value={audioTrack.fadeOutSec}
                      onChange={(e) =>
                        onUpdateAudio({ fadeOutSec: Number(e.target.value) })
                      }
                      aria-label="Audio fade out duration"
                      className="w-full studio-slider"
                    />
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={onRemoveAudio}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Music
                </Button>
              </div>
            ) : (
              <p className="text-xs text-ink-muted leading-relaxed pt-2 border-t border-border">
                Audio automatically matches your video length, with smooth fade-in and
                fade-out controls.
              </p>
            )}
          </div>
        )}

        {activeTab === 'text' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Text Overlays</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Click a style to drop text at the playhead
              </p>
            </div>

            <Button
              variant="primary"
              size="sm"
              className="w-full"
              onClick={() => onAddText('classic')}
            >
              <Type className="h-3.5 w-3.5" />
              Add Text
            </Button>

            {textOverlays.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-border">
                <p className="text-[11px] font-medium text-ink-muted">
                  Added captions ({textOverlays.length})
                </p>
                {textOverlays.map((overlay) => {
                  const active = overlay.id === selectedTextId;
                  return (
                    <div
                      key={overlay.id}
                      onClick={() => onSelectText(overlay.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectText(overlay.id);
                        }
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                        active
                          ? 'border-accent bg-accent-soft/60'
                          : 'border-border bg-surface hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-ink truncate">
                          {overlay.content || 'Empty text'}
                        </p>
                        <p className="font-mono text-[10px] text-ink-muted tabular-nums">
                          {formatTimecode(overlay.startTimeSec)} –{' '}
                          {formatTimecode(overlay.startTimeSec + overlay.durationSec)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteText(overlay.id);
                        }}
                        aria-label="Delete text overlay"
                        className="h-6 w-6 rounded flex items-center justify-center text-ink-muted hover:bg-red-50 hover:text-red-600 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-border">
              <p className="text-[11px] font-medium text-ink-muted">Styles</p>
              {TEXT_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onAddText(preset.id)}
                  className="w-full text-left rounded-lg border border-border bg-surface-subtle hover:border-border-strong hover:bg-canvas px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <p className="text-[11px] text-ink-muted mb-1">{preset.label}</p>
                  <div className="truncate">
                    <span className={preset.previewClass}>{preset.sample}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'transitions' && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">Motion</h2>
                {photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyAnimationToAll(defaults.animation);
                      onNotify('Applied motion preset to all photos.');
                    }}
                    className="text-[11px] font-medium text-accent hover:underline whitespace-nowrap"
                  >
                    Apply to all
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">
                Default movement applied to photos
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {ANIMATION_OPTIONS.map((option) => {
                  const selected = defaults.animation === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() =>
                        onUpdateDefaults({ animation: option.id as AnimationType })
                      }
                      className={`rounded-lg border px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                        selected
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border bg-surface hover:bg-surface-subtle text-ink'
                      }`}
                    >
                      <p className="text-xs font-medium whitespace-nowrap truncate">
                        {option.label}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-border">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">Transitions</h2>
                {photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyTransitionToAll(
                        defaults.transition,
                        defaults.transitionDurationSec
                      );
                      onNotify('Applied transition preset to all photos.');
                    }}
                    className="text-[11px] font-medium text-accent hover:underline whitespace-nowrap"
                  >
                    Apply to all
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">
                How one photo flows into the next
              </p>
              <div className="mt-3 space-y-1.5">
                {TRANSITION_OPTIONS.map((option) => {
                  const selected = defaults.transition === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() =>
                        onUpdateDefaults({ transition: option.id as TransitionType })
                      }
                      className={`w-full rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                        selected
                          ? 'border-accent bg-accent-soft'
                          : 'border-border bg-surface hover:bg-surface-subtle'
                      }`}
                    >
                      <p
                        className={`text-xs font-medium ${
                          selected ? 'text-accent' : 'text-ink'
                        }`}
                      >
                        {option.label}
                      </p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {option.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
