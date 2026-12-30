import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Film,
  FolderOpen,
  ImagePlus,
  Lock,
  Monitor,
  Pencil,
  Smartphone,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { formatTimecode, VIDEO_FORMATS } from '../../constants/presets';
import type { RecentProjectWithCover } from '../../lib/projectStorage';
import type { VideoFormatId } from '../../types/project';

interface HomeViewProps {
  recentProjects: RecentProjectWithCover[];
  onCreateNew: (format?: VideoFormatId) => void;
  onStartWithFiles: (files: FileList) => void;
  onOpenProject: (projectId: string) => void;
  onRenameProject: (projectId: string, nextName: string) => void;
  onDeleteProject: (projectId: string) => void;
}

const FORMAT_ICONS: Record<VideoFormatId, React.ReactNode> = {
  '16:9': <Monitor className="h-4 w-4 text-ink-muted" />,
  '9:16': <Smartphone className="h-4 w-4 text-ink-muted" />,
  '1:1': <Square className="h-4 w-4 text-ink-muted" />,
  '4:5': <RectangleIcon />,
};

function RectangleIcon() {
  return (
    <span
      className="inline-block h-4 w-3 rounded-[2px] border-[1.5px] border-ink-muted"
      aria-hidden="true"
    />
  );
}

function formatSavedDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return 'Saved locally';
  }
}

const HERO_IMAGE_URL = '/src/assets/images/hero_photo_preview_1798639519012.jpg';

export function HomeView({
  recentProjects,
  onCreateNew,
  onStartWithFiles,
  onOpenProject,
  onRenameProject,
  onDeleteProject,
}: HomeViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      onStartWithFiles(event.dataTransfer.files);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onStartWithFiles(event.target.files);
      event.target.value = '';
    }
  };

  const beginRename = (project: RecentProjectWithCover) => {
    setEditingProjectId(project.id);
    setDraftName(project.name);
    setConfirmDeleteId(null);
  };

  const commitRename = (projectId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameProject(projectId, trimmed);
    }
    setEditingProjectId(null);
  };

  return (
    <div className="min-h-screen bg-surface text-ink flex flex-col">
      {/* Clean 3-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur border-b border-border">
        <div className="mx-auto max-w-6xl h-full px-6 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
          >
            FrameStory
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-secondary"
          >
            <a
              href="#how-it-works"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#formats"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Formats
            </a>
            <a
              href="#recent"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Projects
            </a>
            <a
              href="#privacy"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Button variant="primary" size="md" onClick={() => onCreateNew('16:9')}>
              Create New Video
            </Button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-ink-muted tracking-wide">
                Free · No watermark · No sign-up
              </p>
              <h1
                className="mt-3 text-[clamp(2.2rem,4vw,3.35rem)] font-bold leading-[1.08] tracking-tight text-ink"
                style={{ textWrap: 'balance' }}
              >
                Turn your photos into a clean video in minutes.
              </h1>
              <p className="mt-4 text-base text-ink-secondary leading-relaxed max-w-[54ch]">
                Arrange photographs, add soft transitions, set background music, and
                download a real MP4 directly from your browser. Your media never leaves
                your device.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => onCreateNew('16:9')}
                >
                  Create New Video
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  Select Photos
                </Button>
              </div>

              {/* Compact Upload Dropzone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`mt-6 rounded-xl border border-dashed px-5 py-4 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
                  isDragging
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-strong bg-surface-subtle hover:border-ink-muted hover:bg-canvas/70'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="flex items-center gap-3.5">
                  <div className="h-10 w-10 rounded-lg bg-surface border border-border flex items-center justify-center shrink-0">
                    <Upload className="h-4 w-4 text-accent" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      Drop JPG, PNG, or WEBP photos here
                    </p>
                    <p className="text-xs text-ink-muted">
                      Or click to browse from your computer — processed locally
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Visual Showcase */}
            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl border border-border bg-canvas p-4 sm:p-5 flex flex-col justify-between">
                <div className="relative overflow-hidden rounded-xl bg-zinc-900 aspect-video flex-1">
                  {!imageError ? (
                    <img
                      src={HERO_IMAGE_URL}
                      alt="Sample photo frame overlooking a sunlit coastal highway"
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-zinc-700 to-zinc-900 flex flex-col items-center justify-center text-white/80 gap-2">
                      <Film className="h-8 w-8" />
                      <span className="text-sm font-medium">Coastal Roadtrip</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-4 flex items-end justify-between">
                    <div>
                      <p className="text-white font-display font-semibold text-base leading-tight">
                        Coastal Roadtrip
                      </p>
                      <p className="text-white/80 text-xs mt-0.5 tabular-nums">
                        16:9 · 1080p · 30 fps
                      </p>
                    </div>
                    <span className="font-mono text-xs text-white/90 tabular-nums">
                      00:03.0 / 00:12.0
                    </span>
                  </div>
                </div>

                {/* Simplified Timeline Strip Preview */}
                <div className="mt-4 pt-3 border-t border-border flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <div className="h-7 flex-1 rounded-md bg-accent/15 border border-accent/30 flex items-center px-2.5 text-[11px] font-medium text-accent truncate">
                      01 · 3.0s
                    </div>
                    <div className="h-7 flex-1 rounded-md bg-surface border border-border flex items-center px-2.5 text-[11px] font-medium text-ink-secondary truncate">
                      02 · 3.0s
                    </div>
                    <div className="h-7 flex-1 rounded-md bg-surface border border-border flex items-center px-2.5 text-[11px] font-medium text-ink-secondary truncate">
                      03 · 3.0s
                    </div>
                    <div className="hidden sm:flex h-7 flex-1 rounded-md bg-surface border border-border items-center px-2.5 text-[11px] font-medium text-ink-secondary truncate">
                      04 · 3.0s
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink-muted tabular-nums shrink-0">
                    MP4 · No watermark
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-border bg-surface-subtle"
        >
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 className="text-xl font-semibold tracking-tight text-ink">
              Simple as making a document
            </h2>
            <p className="mt-1.5 text-sm text-ink-secondary">
              Three clear steps from a folder of photos to a shareable MP4.
            </p>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <p className="font-mono text-xs text-ink-muted tabular-nums">01</p>
                <h3 className="mt-2 text-base font-semibold text-ink">
                  Add and order photos
                </h3>
                <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                  Upload JPG, PNG, or WEBP pictures of any orientation, drag to rearrange,
                  and set how long each photo stays on screen.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs text-ink-muted tabular-nums">02</p>
                <h3 className="mt-2 text-base font-semibold text-ink">
                  Style, music & captions
                </h3>
                <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                  Apply gentle Ken Burns motion or fade transitions, trim background
                  music with smooth fades, and add clean text overlays.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs text-ink-muted tabular-nums">03</p>
                <h3 className="mt-2 text-base font-semibold text-ink">
                  Preview & download MP4
                </h3>
                <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                  Review your full video with audio sync, then export a real H.264 MP4
                  in 720p or 1080p at 30 FPS with no watermark.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Formats */}
        <section id="formats" className="border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-ink">
                  Ready for every screen
                </h2>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Pick a starting format now—you can switch anytime inside the editor.
                </p>
              </div>
              <p className="text-xs text-ink-muted">
                Supports Fit, Fill, and Blurred Background framing
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {VIDEO_FORMATS.map((format) => (
                <button
                  key={format.id}
                  type="button"
                  onClick={() => onCreateNew(format.id)}
                  className="text-left rounded-xl border border-border bg-surface p-5 hover:border-border-strong hover:bg-surface-subtle transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {format.id}
                    </span>
                    {FORMAT_ICONS[format.id]}
                  </div>
                  <p className="mt-3 text-sm font-medium text-ink">{format.label}</p>
                  <p className="mt-1 text-xs text-ink-muted tabular-nums">
                    {format.dimensions1080.width} × {format.dimensions1080.height}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Recent Projects */}
        <section
          id="recent"
          className="border-t border-border bg-surface-subtle"
        >
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-ink">
                  Recent projects
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Saved privately in this browser using IndexedDB
                </p>
              </div>
            </div>

            {recentProjects.length === 0 ? (
              <div className="mt-6 rounded-xl border border-border bg-surface px-6 py-10 text-center">
                <div className="mx-auto h-10 w-10 rounded-lg bg-canvas flex items-center justify-center">
                  <FolderOpen className="h-5 w-5 text-ink-muted" />
                </div>
                <p className="mt-3 text-sm font-medium text-ink">
                  No saved projects yet
                </p>
                <p className="mt-1 text-sm text-ink-muted max-w-md mx-auto">
                  Projects with photos, music, or text automatically save here so you can
                  pick up right where you left off.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-5"
                  onClick={() => onCreateNew('16:9')}
                >
                  Start your first video
                </Button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recentProjects.map((project) => {
                  const isEditing = editingProjectId === project.id;
                  const isConfirmingDelete = confirmDeleteId === project.id;

                  return (
                    <article
                      key={project.id}
                      className="rounded-xl border border-border bg-surface overflow-hidden flex flex-col hover:border-border-strong transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="relative aspect-video w-full bg-canvas overflow-hidden flex items-center justify-center focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {project.coverUrl ? (
                          <img
                            src={project.coverUrl}
                            alt={project.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Film className="h-7 w-7 text-ink-muted" />
                        )}
                      </button>

                      <div className="p-4 flex flex-col gap-3 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(project.id);
                                if (e.key === 'Escape') setEditingProjectId(null);
                              }}
                              aria-label="Rename project"
                              className="flex-1 min-w-0 h-8 rounded-md border border-accent px-2.5 text-sm font-medium text-ink focus:outline-none"
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => commitRename(project.id)}
                              aria-label="Save new name"
                            >
                              <Check className="h-4 w-4 text-accent" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingProjectId(null)}
                              aria-label="Cancel rename"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <div>
                            <button
                              type="button"
                              onClick={() => onOpenProject(project.id)}
                              className="text-left text-sm font-semibold text-ink hover:text-accent transition-colors truncate block w-full"
                            >
                              {project.name}
                            </button>
                            <p className="mt-1 text-xs text-ink-muted font-mono tabular-nums">
                              {project.format} · {project.photoCount}{' '}
                              {project.photoCount === 1 ? 'photo' : 'photos'} ·{' '}
                              {formatTimecode(project.totalDurationSec)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-ink-muted">
                              Updated {formatSavedDate(project.updatedAt)}
                            </p>
                          </div>
                        )}

                        <div className="mt-auto pt-2 border-t border-border flex items-center justify-between gap-2">
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-between w-full gap-2">
                              <span className="text-xs text-red-700 font-medium">
                                Delete draft?
                              </span>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    onDeleteProject(project.id);
                                  }}
                                >
                                  Delete
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => onOpenProject(project.id)}
                              >
                                Open
                              </Button>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Rename ${project.name}`}
                                  onClick={() => beginRename(project)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Delete ${project.name}`}
                                  className="hover:bg-red-50 hover:text-red-600"
                                  onClick={() => setConfirmDeleteId(project.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Privacy Strip */}
        <section id="privacy" className="border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" />
              <p className="text-sm text-ink-secondary">
                <span className="font-medium text-ink">Private by design.</span> Photos,
                music, and rendered MP4 files are processed locally inside your browser
                without cloud uploads.
              </p>
            </div>
            <span className="text-xs text-ink-muted whitespace-nowrap shrink-0">
              FrameStory · Local-first video tool
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
