import React from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Images, Music, Plus, Sparkles, Type, X } from 'lucide-react';
import { formatTimecode, TRANSITION_OPTIONS } from '../../constants/presets';
import { getCachedWaveformPeaks } from '../../lib/audioEngine';
import { getMediaThumbnailUrl } from '../../lib/mediaRegistry';
import type { PhotoScheduleSegment } from '../../lib/timeline';
import type { AudioTrack, PhotoItem, TextOverlay } from '../../types/project';

interface TimelineDockProps {
  photos: PhotoItem[];
  schedule: PhotoScheduleSegment[];
  selectedPhotoId: string | null;
  textOverlays: TextOverlay[];
  selectedTextId: string | null;
  audioTrack: AudioTrack | null;
  currentTimeSec: number;
  totalDurationSec: number;
  onSelectPhoto: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onReorderPhotos: (fromIndex: number, toIndex: number) => void;
  onSelectText: (textId: string) => void;
  onAddPhotosClick: () => void;
  onOpenMusicTab: () => void;
  onRemoveAudio: () => void;
}

interface SortablePhotoCardProps {
  photo: PhotoItem;
  segment: PhotoScheduleSegment | undefined;
  index: number;
  isSelected: boolean;
  hasNext: boolean;
  playheadFraction: number | null;
  onSelect: () => void;
  onDelete: () => void;
}

function SortablePhotoCard({
  photo,
  segment,
  index,
  isSelected,
  hasNext,
  playheadFraction,
  onSelect,
  onDelete,
}: SortablePhotoCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: photo.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
  };

  const thumb = getMediaThumbnailUrl(photo.mediaId) ?? photo.thumbnailUrl;
  const widthPx = Math.round(Math.min(180, Math.max(88, photo.durationSec * 28)));
  const transitionLabel =
    hasNext && photo.transitionOut !== 'none'
      ? TRANSITION_OPTIONS.find((t) => t.id === photo.transitionOut)?.label ?? null
      : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center h-full shrink-0 gap-1"
    >
      <div
        style={{ width: `${widthPx}px` }}
        className={`group relative h-full shrink-0 rounded-lg border overflow-hidden select-none transition-shadow ${
          isSelected
            ? 'border-accent ring-2 ring-accent/25 shadow-sm'
            : 'border-border hover:border-border-strong'
        } ${isDragging ? 'opacity-90 shadow-lg' : 'opacity-100'}`}
      >
        <button
          type="button"
          onClick={onSelect}
          {...attributes}
          {...listeners}
          className="relative h-full w-full block text-left focus-visible:outline-none cursor-grab active:cursor-grabbing bg-zinc-900"
          title={`${photo.fileName} (${photo.durationSec.toFixed(1)}s) — Drag to reorder`}
        >
          {thumb ? (
            <img
              src={thumb}
              alt={photo.fileName}
              draggable={false}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center bg-canvas text-ink-muted">
              <Images className="h-4 w-4" />
            </div>
          )}

          {/* Bottom Duration Strip */}
          <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-1.5 pb-1 flex items-end justify-between text-[10px] font-mono text-white tabular-nums">
            <span>{String(index + 1).padStart(2, '0')}</span>
            <span>{photo.durationSec.toFixed(1)}s</span>
          </div>

          <div className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity rounded bg-black/55 p-0.5 text-white/90">
            <GripVertical className="h-3 w-3" />
          </div>

          {/* Real-time synchronized playhead line */}
          {playheadFraction !== null && (
            <div
              className="absolute inset-y-0 w-[2px] bg-accent shadow-[0_0_0_1px_rgba(255,255,255,0.85)] pointer-events-none"
              style={{ left: `${Math.max(0, Math.min(100, playheadFraction * 100))}%` }}
            />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={`Remove ${photo.fileName}`}
          className="absolute top-1 right-1 h-5 w-5 rounded bg-black/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-red-600 transition-all"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Subtle transition indicator between clips */}
      {hasNext && transitionLabel && segment && segment.effectiveTransitionOutSec > 0 && (
        <div
          title={`${transitionLabel} (${segment.effectiveTransitionOutSec.toFixed(1)}s)`}
          className="h-6 w-5 rounded bg-canvas border border-border flex items-center justify-center text-ink-muted shrink-0"
        >
          <Sparkles className="h-2.5 w-2.5 text-accent" />
        </div>
      )}
    </div>
  );
}

export function TimelineDock({
  photos,
  schedule,
  selectedPhotoId,
  textOverlays,
  selectedTextId,
  audioTrack,
  currentTimeSec,
  totalDurationSec,
  onSelectPhoto,
  onDeletePhoto,
  onReorderPhotos,
  onSelectText,
  onAddPhotosClick,
  onOpenMusicTab,
  onRemoveAudio,
}: TimelineDockProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const peaks = getCachedWaveformPeaks(audioTrack?.mediaId);
  const trimmedDuration = audioTrack
    ? Math.max(0, audioTrack.trimEndSec - audioTrack.trimStartSec)
    : 0;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = photos.findIndex((p) => p.id === active.id);
    const newIndex = photos.findIndex((p) => p.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onReorderPhotos(oldIndex, newIndex);
    }
  };

  return (
    <section
      aria-label="Photo timeline"
      className="h-[164px] shrink-0 bg-surface border-t border-border flex flex-col"
    >
      {/* Timeline Header */}
      <div className="h-9 px-4 border-b border-border flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-ink">Timeline</span>
          <span className="text-ink-muted tabular-nums font-mono">
            {photos.length} {photos.length === 1 ? 'photo' : 'photos'} ·{' '}
            {formatTimecode(currentTimeSec)} / {formatTimecode(totalDurationSec)}
          </span>
        </div>
        <span className="hidden sm:inline text-[11px] text-ink-muted">
          {photos.length > 1
            ? 'Drag thumbnails to reorder · click music or text chips to edit'
            : 'Click a photo to adjust duration & motion'}
        </span>
      </div>

      {/* Photo Strip & Audio/Text Lanes */}
      <div className="flex-1 min-h-0 px-4 py-2.5 flex flex-col justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max h-[68px]">
          {photos.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={photos.map((p) => p.id)}
                strategy={horizontalListSortingStrategy}
              >
                <div className="flex items-center gap-1.5 h-full">
                  {photos.map((photo, index) => {
                    const seg = schedule[index];
                    let playheadFraction: number | null = null;
                    if (seg && totalDurationSec > 0) {
                      const isLast = index === photos.length - 1;
                      const inRange = isLast
                        ? currentTimeSec >= seg.startSec && currentTimeSec <= seg.endSec
                        : currentTimeSec >= seg.startSec && currentTimeSec < seg.endSec;
                      if (inRange) {
                        playheadFraction =
                          seg.durationSec > 0
                            ? (currentTimeSec - seg.startSec) / seg.durationSec
                            : 0;
                      }
                    }

                    return (
                      <SortablePhotoCard
                        key={photo.id}
                        photo={photo}
                        segment={seg}
                        index={index}
                        isSelected={photo.id === selectedPhotoId && !selectedTextId}
                        hasNext={index < photos.length - 1}
                        playheadFraction={playheadFraction}
                        onSelect={() => onSelectPhoto(photo.id)}
                        onDelete={() => onDeletePhoto(photo.id)}
                      />
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
          ) : null}

          <button
            type="button"
            onClick={onAddPhotosClick}
            className="h-full w-[96px] shrink-0 rounded-lg border border-dashed border-border-strong bg-surface-subtle hover:bg-canvas hover:border-ink-muted flex flex-col items-center justify-center gap-1 text-ink-secondary transition-colors focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Plus className="h-4 w-4 text-accent" />
            <span className="text-[11px] font-medium whitespace-nowrap">
              Add photos
            </span>
          </button>

          {photos.length === 0 && (
            <div className="h-full px-5 rounded-lg bg-surface-subtle border border-border flex items-center text-xs text-ink-muted">
              Your uploaded photos will appear in order along this strip.
            </div>
          )}
        </div>

        {/* Bottom Audio + Text Markers Row */}
        <div className="flex items-center gap-2 min-w-0">
          {audioTrack ? (
            <div className="h-8 flex-1 max-w-md rounded-md border border-accent/35 bg-accent-soft/50 px-2.5 flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onOpenMusicTab}
                className="flex items-center gap-2 min-w-0 flex-1 text-left focus-visible:outline-none"
                title="Open Music settings"
              >
                <Music className="h-3.5 w-3.5 text-accent shrink-0" />
                <span className="text-[11px] font-medium text-ink truncate max-w-[140px]">
                  {audioTrack.fileName}
                </span>
                {peaks.length > 0 && (
                  <div className="hidden sm:flex items-center gap-[1.5px] h-4 flex-1 max-w-[120px] overflow-hidden">
                    {peaks.slice(0, 32).map((p, i) => {
                      const posSec = (i / 32) * audioTrack.rawDurationSec;
                      const inRange =
                        posSec >= audioTrack.trimStartSec &&
                        posSec <= audioTrack.trimEndSec;
                      return (
                        <span
                          key={i}
                          style={{ height: `${Math.round(p * 100)}%` }}
                          className={`flex-1 rounded-full min-h-[2px] ${
                            inRange ? 'bg-accent/70' : 'bg-border-strong/60'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
                <span className="font-mono text-[10px] text-ink-muted tabular-nums shrink-0">
                  {formatTimecode(trimmedDuration)}
                </span>
              </button>
              <button
                type="button"
                onClick={onRemoveAudio}
                aria-label="Remove background music"
                className="h-5 w-5 rounded flex items-center justify-center text-ink-muted hover:bg-red-50 hover:text-red-600 shrink-0"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenMusicTab}
              className="h-8 w-full max-w-[260px] rounded-md border border-border bg-surface-subtle hover:bg-canvas px-2.5 flex items-center gap-2 text-left text-[11px] text-ink-muted transition-colors focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Music className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Add background music</span>
            </button>
          )}

          {/* Compact Text Overlay Chips */}
          {textOverlays.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
              {textOverlays.map((overlay) => {
                const active = overlay.id === selectedTextId;
                return (
                  <button
                    key={overlay.id}
                    type="button"
                    onClick={() => onSelectText(overlay.id)}
                    className={`h-8 shrink-0 rounded-md border px-2.5 flex items-center gap-1.5 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      active
                        ? 'border-accent bg-accent-soft text-accent font-medium'
                        : 'border-border bg-surface-subtle hover:bg-canvas text-ink-secondary'
                    }`}
                  >
                    <Type className="h-3 w-3 shrink-0" />
                    <span className="max-w-[100px] truncate">
                      {overlay.content || 'Text'}
                    </span>
                    <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                      {formatTimecode(overlay.startTimeSec)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
