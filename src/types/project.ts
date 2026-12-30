export type VideoFormatId = '9:16' | '16:9' | '1:1' | '4:5';

export type FitMode = 'fit' | 'fill' | 'blur';

export type AnimationType =
  | 'none'
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'ken-burns';

export type TransitionType =
  | 'none'
  | 'fade'
  | 'cross-dissolve'
  | 'slide-left'
  | 'slide-right';

export type TextStylePresetId =
  | 'classic'
  | 'bold-banner'
  | 'minimal-caption'
  | 'subtitle-box'
  | 'editorial';

export type TextAlign = 'left' | 'center' | 'right';

export type ExportResolution = '720p' | '1080p';

export type EditorTab = 'photos' | 'music' | 'text' | 'transitions';

export type AppView = 'home' | 'editor';

export interface PhotoItem {
  id: string;
  mediaId: string;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
  durationSec: number;
  fitMode: FitMode;
  animation: AnimationType;
  transitionOut: TransitionType;
  transitionDurationSec: number;
  thumbnailUrl?: string;
}

export interface AudioTrack {
  id: string;
  mediaId: string;
  fileName: string;
  rawDurationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  volume: number;
  fadeInSec: number;
  fadeOutSec: number;
}

export interface TextOverlay {
  id: string;
  content: string;
  stylePreset: TextStylePresetId;
  fontSize: number;
  color: string;
  align: TextAlign;
  positionX: number;
  positionY: number;
  startTimeSec: number;
  durationSec: number;
}

export interface ExportSettings {
  resolution: ExportResolution;
  fps: 30;
}

export interface ProjectDefaults {
  durationSec: number;
  fitMode: FitMode;
  animation: AnimationType;
  transition: TransitionType;
  transitionDurationSec: number;
}

export interface Project {
  id: string;
  name: string;
  updatedAt: number;
  format: VideoFormatId;
  defaults: ProjectDefaults;
  photos: PhotoItem[];
  textOverlays: TextOverlay[];
  audioTrack: AudioTrack | null;
  exportSettings: ExportSettings;
}

export interface RecentProjectSummary {
  id: string;
  name: string;
  format: VideoFormatId;
  photoCount: number;
  totalDurationSec: number;
  updatedAt: number;
}
