import type {
  AnimationType,
  ExportResolution,
  FitMode,
  Project,
  TextStylePresetId,
  TransitionType,
  VideoFormatId,
} from '../types/project';

export interface VideoFormatOption {
  id: VideoFormatId;
  label: string;
  shortLabel: string;
  ratio: number;
  aspectClass: string;
  dimensions720: { width: number; height: number };
  dimensions1080: { width: number; height: number };
}

export const VIDEO_FORMATS: VideoFormatOption[] = [
  {
    id: '16:9',
    label: 'YouTube & Widescreen',
    shortLabel: 'YouTube',
    ratio: 16 / 9,
    aspectClass: 'aspect-video',
    dimensions720: { width: 1280, height: 720 },
    dimensions1080: { width: 1920, height: 1080 },
  },
  {
    id: '9:16',
    label: 'Reels & Shorts',
    shortLabel: 'Reels / Shorts',
    ratio: 9 / 16,
    aspectClass: 'aspect-[9/16]',
    dimensions720: { width: 720, height: 1280 },
    dimensions1080: { width: 1080, height: 1920 },
  },
  {
    id: '1:1',
    label: 'Square Post',
    shortLabel: 'Square',
    ratio: 1,
    aspectClass: 'aspect-square',
    dimensions720: { width: 720, height: 720 },
    dimensions1080: { width: 1080, height: 1080 },
  },
  {
    id: '4:5',
    label: 'Portrait Feed',
    shortLabel: 'Portrait',
    ratio: 4 / 5,
    aspectClass: 'aspect-[4/5]',
    dimensions720: { width: 720, height: 900 },
    dimensions1080: { width: 1080, height: 1350 },
  },
];

export const FIT_MODES: Array<{ id: FitMode; label: string; description: string }> = [
  { id: 'fit', label: 'Fit', description: 'Show full photo without cropping' },
  { id: 'fill', label: 'Fill', description: 'Edge-to-edge frame with smart crop' },
  { id: 'blur', label: 'Blurred BG', description: 'Full photo over soft blurred backdrop' },
];

export const ANIMATION_OPTIONS: Array<{ id: AnimationType; label: string; summary: string }> = [
  { id: 'none', label: 'None', summary: 'Static frame' },
  { id: 'ken-burns', label: 'Ken Burns', summary: 'Gentle zoom & drift' },
  { id: 'zoom-in', label: 'Zoom In', summary: 'Smooth push forward' },
  { id: 'zoom-out', label: 'Zoom Out', summary: 'Slow reveal outward' },
  { id: 'pan-left', label: 'Pan Left', summary: 'Steady horizontal glide' },
  { id: 'pan-right', label: 'Pan Right', summary: 'Steady reverse glide' },
];

export const TRANSITION_OPTIONS: Array<{ id: TransitionType; label: string; summary: string }> = [
  { id: 'none', label: 'Cut', summary: 'Instant switch' },
  { id: 'fade', label: 'Fade', summary: 'Soft dip through black' },
  { id: 'cross-dissolve', label: 'Dissolve', summary: 'Smooth blend across photos' },
  { id: 'slide-left', label: 'Slide Left', summary: 'Next photo slides in from right' },
  { id: 'slide-right', label: 'Slide Right', summary: 'Next photo slides in from left' },
];

export interface TextStylePreset {
  id: TextStylePresetId;
  label: string;
  sample: string;
  previewClass: string;
  defaultColor: string;
  defaultFontSize: number;
}

export const TEXT_STYLE_PRESETS: TextStylePreset[] = [
  {
    id: 'classic',
    label: 'Classic Title',
    sample: 'Summer Memories',
    previewClass: 'font-display font-bold text-zinc-900 tracking-tight',
    defaultColor: '#FFFFFF',
    defaultFontSize: 48,
  },
  {
    id: 'bold-banner',
    label: 'Bold Banner',
    sample: 'NEW CHAPTER',
    previewClass: 'font-display font-bold text-white bg-zinc-900 px-2.5 py-1 rounded text-xs tracking-wide',
    defaultColor: '#FFFFFF',
    defaultFontSize: 40,
  },
  {
    id: 'minimal-caption',
    label: 'Minimal Caption',
    sample: 'August 2026',
    previewClass: 'font-sans font-medium text-zinc-700 tracking-normal text-sm',
    defaultColor: '#FFFFFF',
    defaultFontSize: 28,
  },
  {
    id: 'subtitle-box',
    label: 'Subtitle Strip',
    sample: 'A quiet morning by the coast',
    previewClass: 'font-sans font-medium text-white bg-black/75 px-2.5 py-1 rounded-sm text-xs',
    defaultColor: '#FFFFFF',
    defaultFontSize: 26,
  },
  {
    id: 'editorial',
    label: 'Soft Serif',
    sample: 'Forever Grateful',
    previewClass: 'font-serif italic text-zinc-800 text-base',
    defaultColor: '#FFFFFF',
    defaultFontSize: 44,
  },
];

export function getFormatOption(id: VideoFormatId): VideoFormatOption {
  return VIDEO_FORMATS.find((f) => f.id === id) ?? VIDEO_FORMATS[0];
}

export function getResolutionDimensions(formatId: VideoFormatId, resolution: ExportResolution) {
  const format = getFormatOption(formatId);
  return resolution === '1080p' ? format.dimensions1080 : format.dimensions720;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function createEmptyProject(name = 'Untitled Video'): Project {
  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    updatedAt: Date.now(),
    format: '16:9',
    defaults: {
      durationSec: 3,
      fitMode: 'blur',
      animation: 'ken-burns',
      transition: 'cross-dissolve',
      transitionDurationSec: 0.6,
    },
    photos: [],
    textOverlays: [],
    audioTrack: null,
    exportSettings: {
      resolution: '1080p',
      fps: 30,
    },
  };
}
