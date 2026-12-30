import { create } from 'zustand';
import { createEmptyProject, TEXT_STYLE_PRESETS } from '../constants/presets';
import { clearAudioCache } from '../lib/audioEngine';
import { clearImageCache } from '../lib/imageCache';
import { clearAllMedia } from '../lib/mediaRegistry';
import { clampDuration } from '../lib/timeline';
import type {
  AnimationType,
  AudioTrack,
  ExportResolution,
  FitMode,
  PhotoItem,
  Project,
  ProjectDefaults,
  TextOverlay,
  TextStylePresetId,
  TransitionType,
  VideoFormatId,
} from '../types/project';

const MAX_HISTORY = 50;

function clampTransitionDuration(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0.6;
  return Math.round(Math.min(2.0, Math.max(0.2, seconds)) * 10) / 10;
}

interface ProjectStoreState {
  project: Project;
  selectedPhotoId: string | null;
  selectedTextId: string | null;
  historyPast: Project[];
  historyFuture: Project[];

  resetProject: (format?: VideoFormatId, name?: string) => void;
  hydrateProject: (project: Project) => void;
  renameProject: (name: string) => void;
  setFormat: (format: VideoFormatId) => void;
  updateDefaults: (patch: Partial<ProjectDefaults>) => void;
  setExportResolution: (resolution: ExportResolution) => void;

  addPhotos: (newPhotos: PhotoItem[]) => void;
  selectPhoto: (photoId: string | null) => void;
  updatePhoto: (photoId: string, patch: Partial<Omit<PhotoItem, 'id' | 'mediaId'>>, recordHistory?: boolean) => void;
  deletePhoto: (photoId: string) => void;
  reorderPhotos: (fromIndex: number, toIndex: number) => void;

  setAudioTrack: (track: AudioTrack | null) => void;
  updateAudioTrack: (patch: Partial<Omit<AudioTrack, 'id' | 'mediaId'>>) => void;
  removeAudioTrack: () => void;

  addTextOverlay: (presetId?: TextStylePresetId, startTimeSec?: number, defaultDurationSec?: number) => TextOverlay;
  selectTextOverlay: (textId: string | null) => void;
  updateTextOverlay: (textId: string, patch: Partial<Omit<TextOverlay, 'id'>>, recordHistory?: boolean) => void;
  deleteTextOverlay: (textId: string) => void;

  applyDurationToAll: (durationSec: number) => void;
  applyFitModeToAll: (fitMode: FitMode) => void;
  applyAnimationToAll: (animation: AnimationType) => void;
  applyTransitionToAll: (transition: TransitionType, transitionDurationSec?: number) => void;

  undo: () => void;
  redo: () => void;
}

function pushHistory(past: Project[], snapshot: Project): Project[] {
  const next = [...past, snapshot];
  if (next.length > MAX_HISTORY) {
    return next.slice(next.length - MAX_HISTORY);
  }
  return next;
}

function arrayMove<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export const useProjectStore = create<ProjectStoreState>((set) => ({
  project: createEmptyProject('Untitled Video'),
  selectedPhotoId: null,
  selectedTextId: null,
  historyPast: [],
  historyFuture: [],

  resetProject: (format = '16:9', name = 'Untitled Video') => {
    clearAudioCache();
    clearImageCache();
    clearAllMedia();
    const fresh = createEmptyProject(name);
    fresh.format = format;
    set({
      project: fresh,
      selectedPhotoId: null,
      selectedTextId: null,
      historyPast: [],
      historyFuture: [],
    });
  },

  hydrateProject: (project) => {
    set({
      project,
      selectedPhotoId: project.photos[0]?.id ?? null,
      selectedTextId: null,
      historyPast: [],
      historyFuture: [],
    });
  },

  renameProject: (name) =>
    set((state) => {
      if (state.project.name === name) return state;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          name,
          updatedAt: Date.now(),
        },
      };
    }),

  setFormat: (format) =>
    set((state) => {
      if (state.project.format === format) return state;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          format,
          updatedAt: Date.now(),
        },
      };
    }),

  updateDefaults: (patch) =>
    set((state) => ({
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
      project: {
        ...state.project,
        defaults: {
          ...state.project.defaults,
          ...patch,
          durationSec:
            patch.durationSec !== undefined
              ? clampDuration(patch.durationSec)
              : state.project.defaults.durationSec,
          transitionDurationSec:
            patch.transitionDurationSec !== undefined
              ? clampTransitionDuration(patch.transitionDurationSec)
              : state.project.defaults.transitionDurationSec,
        },
        updatedAt: Date.now(),
      },
    })),

  setExportResolution: (resolution) =>
    set((state) => ({
      project: {
        ...state.project,
        exportSettings: {
          ...state.project.exportSettings,
          resolution,
        },
      },
    })),

  addPhotos: (newPhotos) =>
    set((state) => {
      if (newPhotos.length === 0) return state;
      const merged = [...state.project.photos, ...newPhotos];
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          photos: merged,
          updatedAt: Date.now(),
        },
        selectedPhotoId: state.selectedPhotoId ?? newPhotos[0].id,
      };
    }),

  selectPhoto: (photoId) => set({ selectedPhotoId: photoId, selectedTextId: null }),

  updatePhoto: (photoId, patch, recordHistory = true) =>
    set((state) => {
      const idx = state.project.photos.findIndex((p) => p.id === photoId);
      if (idx === -1) return state;

      const updatedPhoto: PhotoItem = {
        ...state.project.photos[idx],
        ...patch,
        durationSec:
          patch.durationSec !== undefined
            ? clampDuration(patch.durationSec)
            : state.project.photos[idx].durationSec,
        transitionDurationSec:
          patch.transitionDurationSec !== undefined
            ? clampTransitionDuration(patch.transitionDurationSec)
            : state.project.photos[idx].transitionDurationSec,
      };

      const nextPhotos = [...state.project.photos];
      nextPhotos[idx] = updatedPhoto;

      return {
        historyPast: recordHistory
          ? pushHistory(state.historyPast, state.project)
          : state.historyPast,
        historyFuture: recordHistory ? [] : state.historyFuture,
        project: {
          ...state.project,
          photos: nextPhotos,
          updatedAt: Date.now(),
        },
      };
    }),

  deletePhoto: (photoId) =>
    set((state) => {
      const idx = state.project.photos.findIndex((p) => p.id === photoId);
      if (idx === -1) return state;

      const nextPhotos = state.project.photos.filter((p) => p.id !== photoId);
      let nextSelected = state.selectedPhotoId;
      if (state.selectedPhotoId === photoId) {
        if (nextPhotos.length === 0) {
          nextSelected = null;
        } else {
          const fallbackIdx = Math.min(idx, nextPhotos.length - 1);
          nextSelected = nextPhotos[fallbackIdx].id;
        }
      }

      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          photos: nextPhotos,
          updatedAt: Date.now(),
        },
        selectedPhotoId: nextSelected,
      };
    }),

  reorderPhotos: (fromIndex, toIndex) =>
    set((state) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.project.photos.length ||
        toIndex >= state.project.photos.length
      ) {
        return state;
      }

      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          photos: arrayMove(state.project.photos, fromIndex, toIndex),
          updatedAt: Date.now(),
        },
      };
    }),

  applyDurationToAll: (durationSec) =>
    set((state) => {
      const clamped = clampDuration(durationSec);
      if (state.project.photos.length === 0) return state;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          defaults: {
            ...state.project.defaults,
            durationSec: clamped,
          },
          photos: state.project.photos.map((photo) => ({
            ...photo,
            durationSec: clamped,
          })),
          updatedAt: Date.now(),
        },
      };
    }),

  applyFitModeToAll: (fitMode) =>
    set((state) => {
      if (state.project.photos.length === 0) return state;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          defaults: {
            ...state.project.defaults,
            fitMode,
          },
          photos: state.project.photos.map((photo) => ({
            ...photo,
            fitMode,
          })),
          updatedAt: Date.now(),
        },
      };
    }),

  applyAnimationToAll: (animation) =>
    set((state) => {
      if (state.project.photos.length === 0) return state;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          defaults: {
            ...state.project.defaults,
            animation,
          },
          photos: state.project.photos.map((photo) => ({
            ...photo,
            animation,
          })),
          updatedAt: Date.now(),
        },
      };
    }),

  applyTransitionToAll: (transition, transitionDurationSec) =>
    set((state) => {
      if (state.project.photos.length === 0) return state;
      const nextDur =
        transitionDurationSec !== undefined
          ? clampTransitionDuration(transitionDurationSec)
          : state.project.defaults.transitionDurationSec;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          defaults: {
            ...state.project.defaults,
            transition,
            transitionDurationSec: nextDur,
          },
          photos: state.project.photos.map((photo) => ({
            ...photo,
            transitionOut: transition,
            transitionDurationSec: nextDur,
          })),
          updatedAt: Date.now(),
        },
      };
    }),

  setAudioTrack: (track) =>
    set((state) => ({
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
      project: {
        ...state.project,
        audioTrack: track,
        updatedAt: Date.now(),
      },
    })),

  updateAudioTrack: (patch) =>
    set((state) => {
      if (!state.project.audioTrack) return state;
      const current = state.project.audioTrack;
      const rawDur = current.rawDurationSec;
      const nextStart =
        patch.trimStartSec !== undefined
          ? Math.max(0, Math.min(rawDur - 0.5, patch.trimStartSec))
          : current.trimStartSec;
      const nextEnd =
        patch.trimEndSec !== undefined
          ? Math.min(rawDur, Math.max(nextStart + 0.5, patch.trimEndSec))
          : Math.max(nextStart + 0.5, current.trimEndSec);
      const nextVolume =
        patch.volume !== undefined
          ? Math.max(0, Math.min(1, patch.volume))
          : current.volume;

      return {
        project: {
          ...state.project,
          audioTrack: {
            ...current,
            ...patch,
            trimStartSec: Math.round(nextStart * 10) / 10,
            trimEndSec: Math.round(nextEnd * 10) / 10,
            volume: nextVolume,
            fadeInSec:
              patch.fadeInSec !== undefined
                ? Math.max(0, Math.min(5, Math.round(patch.fadeInSec * 10) / 10))
                : current.fadeInSec,
            fadeOutSec:
              patch.fadeOutSec !== undefined
                ? Math.max(0, Math.min(5, Math.round(patch.fadeOutSec * 10) / 10))
                : current.fadeOutSec,
          },
          updatedAt: Date.now(),
        },
      };
    }),

  removeAudioTrack: () => {
    clearAudioCache();
    set((state) => {
      if (!state.project.audioTrack) return state;
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          audioTrack: null,
          updatedAt: Date.now(),
        },
      };
    });
  },

  addTextOverlay: (presetId = 'classic', startTimeSec = 0, defaultDurationSec = 3) => {
    const preset =
      TEXT_STYLE_PRESETS.find((p) => p.id === presetId) ?? TEXT_STYLE_PRESETS[0];
    const overlay: TextOverlay = {
      id: `text_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      content: preset.sample,
      stylePreset: preset.id,
      fontSize: preset.defaultFontSize,
      color: preset.defaultColor,
      align: 'center',
      positionX: 0.5,
      positionY: preset.id === 'subtitle-box' ? 0.84 : 0.5,
      startTimeSec: Math.max(0, Math.round(startTimeSec * 10) / 10),
      durationSec: Math.max(0.5, Math.round(defaultDurationSec * 10) / 10),
    };

    set((state) => ({
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
      project: {
        ...state.project,
        textOverlays: [...state.project.textOverlays, overlay],
        updatedAt: Date.now(),
      },
      selectedTextId: overlay.id,
    }));

    return overlay;
  },

  selectTextOverlay: (textId) => set({ selectedTextId: textId }),

  updateTextOverlay: (textId, patch, recordHistory = false) =>
    set((state) => {
      const idx = state.project.textOverlays.findIndex((t) => t.id === textId);
      if (idx === -1) return state;

      const current = state.project.textOverlays[idx];
      const updated: TextOverlay = {
        ...current,
        ...patch,
        fontSize:
          patch.fontSize !== undefined
            ? Math.max(16, Math.min(96, Math.round(patch.fontSize)))
            : current.fontSize,
        positionX:
          patch.positionX !== undefined
            ? Math.max(0.05, Math.min(0.95, patch.positionX))
            : current.positionX,
        positionY:
          patch.positionY !== undefined
            ? Math.max(0.06, Math.min(0.94, patch.positionY))
            : current.positionY,
        startTimeSec:
          patch.startTimeSec !== undefined
            ? Math.max(0, Math.round(patch.startTimeSec * 10) / 10)
            : current.startTimeSec,
        durationSec:
          patch.durationSec !== undefined
            ? Math.max(0.5, Math.round(patch.durationSec * 10) / 10)
            : current.durationSec,
      };

      const nextList = [...state.project.textOverlays];
      nextList[idx] = updated;

      return {
        historyPast: recordHistory
          ? pushHistory(state.historyPast, state.project)
          : state.historyPast,
        historyFuture: recordHistory ? [] : state.historyFuture,
        project: {
          ...state.project,
          textOverlays: nextList,
          updatedAt: Date.now(),
        },
      };
    }),

  deleteTextOverlay: (textId) =>
    set((state) => {
      const exists = state.project.textOverlays.some((t) => t.id === textId);
      if (!exists) return state;
      const nextList = state.project.textOverlays.filter((t) => t.id !== textId);
      return {
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
        project: {
          ...state.project,
          textOverlays: nextList,
          updatedAt: Date.now(),
        },
        selectedTextId: state.selectedTextId === textId ? null : state.selectedTextId,
      };
    }),

  undo: () =>
    set((state) => {
      if (state.historyPast.length === 0) return state;
      const previous = state.historyPast[state.historyPast.length - 1];
      const nextPast = state.historyPast.slice(0, -1);
      const selectedStillExists =
        state.selectedPhotoId !== null &&
        previous.photos.some((p) => p.id === state.selectedPhotoId);
      const textStillExists =
        state.selectedTextId !== null &&
        previous.textOverlays.some((t) => t.id === state.selectedTextId);

      return {
        project: previous,
        historyPast: nextPast,
        historyFuture: [state.project, ...state.historyFuture].slice(0, MAX_HISTORY),
        selectedPhotoId: selectedStillExists
          ? state.selectedPhotoId
          : previous.photos[0]?.id ?? null,
        selectedTextId: textStillExists ? state.selectedTextId : null,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.historyFuture.length === 0) return state;
      const next = state.historyFuture[0];
      const remainingFuture = state.historyFuture.slice(1);
      const selectedStillExists =
        state.selectedPhotoId !== null &&
        next.photos.some((p) => p.id === state.selectedPhotoId);
      const textStillExists =
        state.selectedTextId !== null &&
        next.textOverlays.some((t) => t.id === state.selectedTextId);

      return {
        project: next,
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: remainingFuture,
        selectedPhotoId: selectedStillExists
          ? state.selectedPhotoId
          : next.photos[0]?.id ?? null,
        selectedTextId: textStillExists ? state.selectedTextId : null,
      };
    }),
}));
