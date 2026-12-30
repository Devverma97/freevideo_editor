import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useProjectStore } from '../../stores/useProjectStore';
import {
  decodeAudioFile,
  hasDecodedAudioBuffer,
  startAudioPlayback,
  stopAudioPlayback,
  updateLiveAudioGain,
} from '../../lib/audioEngine';
import { getMediaEntry, registerMedia } from '../../lib/mediaRegistry';
import {
  isProjectWorthSaving,
  saveProjectToStorage,
} from '../../lib/projectStorage';
import { buildTimelineSchedule, getTotalDurationSec } from '../../lib/timeline';
import type { EditorTab, TextStylePresetId } from '../../types/project';
import { TopToolbar } from './TopToolbar';
import { LeftPanel } from './LeftPanel';
import { PreviewStage } from './PreviewStage';
import { RightInspector } from './RightInspector';
import { TimelineDock } from './TimelineDock';
import { ExportDialog } from './ExportDialog';

interface EditorViewProps {
  isImporting: boolean;
  initialNotice?: { message: string; isError?: boolean } | null;
  onClearInitialNotice?: () => void;
  onBackHome: () => void;
  onImportPhotos: (files: FileList | File[]) => Promise<{ message: string; isError?: boolean }>;
}

export function EditorView({
  isImporting,
  initialNotice,
  onClearInitialNotice,
  onBackHome,
  onImportPhotos,
}: EditorViewProps) {
  const project = useProjectStore((s) => s.project);
  const selectedPhotoId = useProjectStore((s) => s.selectedPhotoId);
  const selectedTextId = useProjectStore((s) => s.selectedTextId);
  const canUndo = useProjectStore((s) => s.historyPast.length > 0);
  const canRedo = useProjectStore((s) => s.historyFuture.length > 0);

  const renameProject = useProjectStore((s) => s.renameProject);
  const setFormat = useProjectStore((s) => s.setFormat);
  const updateDefaults = useProjectStore((s) => s.updateDefaults);
  const setExportResolution = useProjectStore((s) => s.setExportResolution);
  const selectPhoto = useProjectStore((s) => s.selectPhoto);
  const updatePhoto = useProjectStore((s) => s.updatePhoto);
  const deletePhoto = useProjectStore((s) => s.deletePhoto);
  const reorderPhotos = useProjectStore((s) => s.reorderPhotos);
  const setAudioTrack = useProjectStore((s) => s.setAudioTrack);
  const updateAudioTrack = useProjectStore((s) => s.updateAudioTrack);
  const removeAudioTrack = useProjectStore((s) => s.removeAudioTrack);
  const addTextOverlay = useProjectStore((s) => s.addTextOverlay);
  const selectTextOverlay = useProjectStore((s) => s.selectTextOverlay);
  const updateTextOverlay = useProjectStore((s) => s.updateTextOverlay);
  const deleteTextOverlay = useProjectStore((s) => s.deleteTextOverlay);
  const applyDurationToAll = useProjectStore((s) => s.applyDurationToAll);
  const applyFitModeToAll = useProjectStore((s) => s.applyFitModeToAll);
  const applyAnimationToAll = useProjectStore((s) => s.applyAnimationToAll);
  const applyTransitionToAll = useProjectStore((s) => s.applyTransitionToAll);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);

  const [activeTab, setActiveTab] = useState<EditorTab>('photos');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isMobileInspectorOpen, setIsMobileInspectorOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isDecodingAudio, setIsDecodingAudio] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [saveLabel, setSaveLabel] = useState('Local draft');
  const [notice, setNotice] = useState<{ message: string; isError?: boolean } | null>(null);

  const hiddenPhotoInputRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const playbackTimeRef = useRef<number>(0);

  const schedule = useMemo(() => buildTimelineSchedule(project.photos), [project.photos]);
  const totalDurationSec = useMemo(
    () => getTotalDurationSec(project.photos),
    [project.photos]
  );

  const selectedPhotoIndex = useMemo(() => {
    if (!selectedPhotoId) return -1;
    return project.photos.findIndex((p) => p.id === selectedPhotoId);
  }, [project.photos, selectedPhotoId]);

  const selectedPhoto =
    selectedPhotoIndex >= 0 ? project.photos[selectedPhotoIndex] : null;

  const selectedText = useMemo(() => {
    if (!selectedTextId) return null;
    return project.textOverlays.find((t) => t.id === selectedTextId) ?? null;
  }, [project.textOverlays, selectedTextId]);

  const showNotice = useCallback((message: string, isError = false) => {
    setNotice({ message, isError });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    if (initialNotice?.message) {
      showNotice(initialNotice.message, initialNotice.isError);
      onClearInitialNotice?.();
    }
  }, [initialNotice, onClearInitialNotice, showNotice]);

  useEffect(() => {
    return () => {
      stopAudioPlayback();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const lastPersistedKeyRef = useRef<string | null>(
    `${project.id}:${project.updatedAt}`
  );

  const persistNow = useCallback(
    async (showFeedback: boolean) => {
      const latest = useProjectStore.getState().project;
      if (!isProjectWorthSaving(latest)) {
        if (showFeedback) {
          showNotice('Add at least one photo, song, or caption before saving.');
        }
        return;
      }

      setSaveLabel('Saving…');
      try {
        await saveProjectToStorage(latest, true);
        lastPersistedKeyRef.current = `${latest.id}:${latest.updatedAt}`;
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        setSaveLabel(`Saved ${hh}:${mm}`);
        if (showFeedback) {
          showNotice('Project saved locally in your browser.');
        }
      } catch {
        setSaveLabel('Save failed');
        if (showFeedback) {
          showNotice(
            'Could not save locally. Your browser storage may be full or restricted.',
            true
          );
        }
      }
    },
    [showNotice]
  );

  // Debounced automatic local saving whenever the project changes
  useEffect(() => {
    if (!isProjectWorthSaving(project)) return;
    const currentKey = `${project.id}:${project.updatedAt}`;
    if (lastPersistedKeyRef.current === currentKey) return;

    setSaveLabel('Unsaved changes');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistNow(false);
    }, 900);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [project, persistNow]);

  // Keep ref in sync for rAF loop
  useEffect(() => {
    playbackTimeRef.current = currentTimeSec;
  }, [currentTimeSec]);

  // Stop playback and clamp playhead if photos are removed or shortened
  useEffect(() => {
    if (totalDurationSec === 0) {
      setIsPlaying(false);
      stopAudioPlayback();
      setCurrentTimeSec(0);
    } else if (currentTimeSec > totalDurationSec) {
      setCurrentTimeSec(totalDurationSec);
      setIsPlaying(false);
      stopAudioPlayback();
    }
  }, [totalDurationSec, currentTimeSec]);

  // Re-decode audio buffer from mediaRegistry if restored via Undo/Redo
  useEffect(() => {
    const track = project.audioTrack;
    if (!track || hasDecodedAudioBuffer(track.mediaId)) return;
    const entry = getMediaEntry(track.mediaId);
    if (!entry) return;

    let cancelled = false;
    decodeAudioFile(track.mediaId, entry.blob)
      .then(() => {
        if (!cancelled && isPlaying && totalDurationSec > 0) {
          startAudioPlayback(track, playbackTimeRef.current, totalDurationSec, isMuted);
        }
      })
      .catch(() => {
        // Ignore decode failure during undo recovery
      });

    return () => {
      cancelled = true;
    };
  }, [project.audioTrack?.mediaId]);

  // Synchronize Web Audio playback with play/pause state & audio track settings
  useEffect(() => {
    if (isPlaying && project.audioTrack && totalDurationSec > 0) {
      startAudioPlayback(
        project.audioTrack,
        playbackTimeRef.current,
        totalDurationSec,
        isMuted
      );
    } else {
      stopAudioPlayback();
    }
  }, [
    isPlaying,
    project.audioTrack?.mediaId,
    project.audioTrack?.trimStartSec,
    project.audioTrack?.trimEndSec,
    project.audioTrack?.fadeInSec,
    project.audioTrack?.fadeOutSec,
    totalDurationSec,
  ]);

  // Smooth live volume/mute updates without restarting audio buffer
  useEffect(() => {
    if (isPlaying && project.audioTrack) {
      updateLiveAudioGain(
        project.audioTrack,
        playbackTimeRef.current,
        totalDurationSec,
        isMuted
      );
    }
  }, [isPlaying, isMuted, project.audioTrack?.volume, totalDurationSec]);

  // Accurate wall-clock requestAnimationFrame playback loop
  useEffect(() => {
    if (!isPlaying || totalDurationSec <= 0) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTsRef.current = null;
      return;
    }

    const step = (timestamp: number) => {
      if (lastFrameTsRef.current === null) {
        lastFrameTsRef.current = timestamp;
      }
      const deltaSec = Math.min(0.1, (timestamp - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = timestamp;

      const nextTime = playbackTimeRef.current + deltaSec;
      if (nextTime >= totalDurationSec) {
        playbackTimeRef.current = totalDurationSec;
        setCurrentTimeSec(totalDurationSec);
        stopAudioPlayback();
        setIsPlaying(false);
        return;
      }

      playbackTimeRef.current = nextTime;
      setCurrentTimeSec(nextTime);

      // Keep timeline active photo synced as playback enters each clip (if not editing text)
      const store = useProjectStore.getState();
      if (!store.selectedTextId) {
        const hit = schedule.find(
          (seg) => nextTime >= seg.startSec && nextTime < seg.endSec
        );
        if (hit && hit.photo.id !== store.selectedPhotoId) {
          store.selectPhoto(hit.photo.id);
        }
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTsRef.current = null;
    };
  }, [isPlaying, totalDurationSec, schedule]);

  const handleTogglePlay = useCallback(() => {
    if (totalDurationSec === 0) {
      showNotice('Add photos to play your video preview.');
      return;
    }
    setIsPlaying((prev) => {
      if (!prev && playbackTimeRef.current >= totalDurationSec - 0.02) {
        playbackTimeRef.current = 0;
        setCurrentTimeSec(0);
        if (schedule[0] && !useProjectStore.getState().selectedTextId) {
          selectPhoto(schedule[0].photo.id);
        }
      }
      return !prev;
    });
  }, [totalDurationSec, schedule, selectPhoto, showNotice]);

  // Keyboard shortcuts: Space (Play/Pause) and Undo/Redo
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      if (event.code === 'Space' && !isExportOpen) {
        event.preventDefault();
        handleTogglePlay();
        return;
      }

      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;

      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (
        (event.key.toLowerCase() === 'z' && event.shiftKey) ||
        event.key.toLowerCase() === 'y'
      ) {
        event.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, handleTogglePlay, isExportOpen]);

  const handlePickPhotos = async (files: FileList) => {
    const result = await onImportPhotos(files);
    if (result.message) {
      showNotice(result.message, result.isError);
    }
  };

  const handleSeek = (timeSec: number) => {
    const clamped = Math.max(0, Math.min(totalDurationSec, timeSec));
    playbackTimeRef.current = clamped;
    setCurrentTimeSec(clamped);

    if (isPlaying && project.audioTrack && totalDurationSec > 0) {
      startAudioPlayback(project.audioTrack, clamped, totalDurationSec, isMuted);
    }

    if (!selectedTextId) {
      const hit = schedule.find((seg) => clamped >= seg.startSec && clamped < seg.endSec);
      if (hit) {
        selectPhoto(hit.photo.id);
      } else if (schedule.length > 0 && clamped >= totalDurationSec) {
        selectPhoto(schedule[schedule.length - 1].photo.id);
      }
    }
  };

  const handleSelectPhoto = (photoId: string) => {
    setIsPlaying(false);
    stopAudioPlayback();
    selectPhoto(photoId);
    const seg = schedule.find((s) => s.photo.id === photoId);
    if (seg) {
      playbackTimeRef.current = seg.startSec;
      setCurrentTimeSec(seg.startSec);
    }
  };

  const handlePreviewFromStart = () => {
    if (totalDurationSec === 0) {
      showNotice('Add photos to preview your video.');
      return;
    }
    playbackTimeRef.current = 0;
    setCurrentTimeSec(0);
    if (schedule[0]) {
      selectPhoto(schedule[0].photo.id);
    }
    setIsPlaying(true);
  };

  const handlePickAudio = async (file: File) => {
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name)) {
      showNotice('Please choose a valid audio file (MP3, WAV, M4A, or OGG).', true);
      return;
    }

    setIsDecodingAudio(true);
    try {
      const mediaId = `audio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const decoded = await decodeAudioFile(mediaId, file);
      if (decoded.durationSec <= 0) {
        throw new Error('Empty audio track');
      }

      const objectUrl = URL.createObjectURL(file);
      registerMedia({
        mediaId,
        blob: file,
        objectUrl,
        thumbnailUrl: '',
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
      });

      setAudioTrack({
        id: `track_${Date.now()}`,
        mediaId,
        fileName: file.name,
        rawDurationSec: decoded.durationSec,
        trimStartSec: 0,
        trimEndSec: decoded.durationSec,
        volume: 0.8,
        fadeInSec: 0.5,
        fadeOutSec: 1.0,
      });

      showNotice(`Added music: "${file.name}".`);
    } catch {
      showNotice(
        `Could not read "${file.name}". Try a standard MP3, WAV, or M4A audio file.`,
        true
      );
    } finally {
      setIsDecodingAudio(false);
    }
  };

  const handleRemoveAudio = () => {
    removeAudioTrack();
    showNotice('Background music removed.');
  };

  const handleAddText = (presetId: TextStylePresetId = 'classic') => {
    const start = Math.max(0, Math.min(totalDurationSec > 0 ? totalDurationSec - 0.5 : 0, currentTimeSec));
    const defaultDur =
      totalDurationSec > 0 ? Math.min(3, Math.max(0.5, totalDurationSec - start)) : 3;
    addTextOverlay(presetId, start, defaultDur);
  };

  const handleSelectText = (textId: string) => {
    selectTextOverlay(textId);
    const overlay = project.textOverlays.find((t) => t.id === textId);
    if (overlay) {
      setIsPlaying(false);
      stopAudioPlayback();
      const targetTime = Math.min(
        Math.max(0, totalDurationSec),
        overlay.startTimeSec + 0.1
      );
      playbackTimeRef.current = targetTime;
      setCurrentTimeSec(targetTime);
    }
  };

  return (
    <div className="h-screen w-full flex flex-col bg-canvas overflow-hidden">
      <input
        ref={hiddenPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handlePickPhotos(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <TopToolbar
        projectName={project.name}
        canUndo={canUndo}
        canRedo={canRedo}
        saveLabel={saveLabel}
        onBackHome={() => {
          setIsPlaying(false);
          stopAudioPlayback();
          if (saveTimerRef.current !== null) {
            window.clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
          }
          if (isProjectWorthSaving(useProjectStore.getState().project)) {
            void saveProjectToStorage(useProjectStore.getState().project, false).finally(
              onBackHome
            );
          } else {
            onBackHome();
          }
        }}
        onRenameProject={renameProject}
        onUndo={undo}
        onRedo={redo}
        onSaveClick={() => {
          if (saveTimerRef.current !== null) {
            window.clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
          }
          void persistNow(true);
        }}
        onPreviewClick={handlePreviewFromStart}
        onExportClick={() => {
          setIsPlaying(false);
          stopAudioPlayback();
          setIsExportOpen(true);
        }}
        onToggleInspectorMobile={() =>
          setIsMobileInspectorOpen((open) => !open)
        }
      />

      {/* Middle 3-column Workspace */}
      <div className="flex-1 min-h-0 flex flex-col sm:flex-row relative overflow-hidden">
        <div className="sm:h-full max-h-[260px] sm:max-h-none shrink-0">
          <LeftPanel
            activeTab={activeTab}
            photos={project.photos}
            selectedPhotoId={selectedPhotoId}
            audioTrack={project.audioTrack}
            isDecodingAudio={isDecodingAudio}
            isPlaying={isPlaying}
            textOverlays={project.textOverlays}
            selectedTextId={selectedTextId}
            defaults={project.defaults}
            isImporting={isImporting}
            onSelectTab={setActiveTab}
            onPickPhotos={(files) => void handlePickPhotos(files)}
            onSelectPhoto={handleSelectPhoto}
            onDeletePhoto={deletePhoto}
            onMovePhoto={reorderPhotos}
            onPickAudio={(file) => void handlePickAudio(file)}
            onUpdateAudio={updateAudioTrack}
            onRemoveAudio={handleRemoveAudio}
            onTogglePlay={handleTogglePlay}
            onAddText={handleAddText}
            onSelectText={handleSelectText}
            onDeleteText={deleteTextOverlay}
            onUpdateDefaults={updateDefaults}
            onApplyAnimationToAll={applyAnimationToAll}
            onApplyTransitionToAll={applyTransitionToAll}
            onNotify={(msg) => showNotice(msg)}
          />
        </div>

        <PreviewStage
          format={project.format}
          defaults={project.defaults}
          schedule={schedule}
          textOverlays={project.textOverlays}
          selectedPhoto={selectedPhoto}
          currentTimeSec={currentTimeSec}
          totalDurationSec={totalDurationSec}
          isPlaying={isPlaying}
          isMuted={isMuted}
          onTogglePlay={handleTogglePlay}
          onRestart={() => {
            setIsPlaying(false);
            stopAudioPlayback();
            playbackTimeRef.current = 0;
            setCurrentTimeSec(0);
            if (project.photos[0]) {
              selectPhoto(project.photos[0].id);
            }
          }}
          onSeek={handleSeek}
          onToggleMute={() => setIsMuted((m) => !m)}
          onAddPhotosClick={() => hiddenPhotoInputRef.current?.click()}
        />

        {/* Desktop Right Inspector */}
        <div className="hidden lg:block h-full shrink-0">
          <RightInspector
            format={project.format}
            defaults={project.defaults}
            selectedPhoto={selectedPhoto}
            selectedPhotoIndex={selectedPhotoIndex}
            photoCount={project.photos.length}
            selectedText={selectedText}
            totalDurationSec={totalDurationSec}
            onChangeFormat={setFormat}
            onUpdateDefaults={updateDefaults}
            onUpdatePhoto={updatePhoto}
            onDeletePhoto={deletePhoto}
            onMovePhoto={reorderPhotos}
            onUpdateText={updateTextOverlay}
            onDeleteText={deleteTextOverlay}
            onApplyDurationToAll={applyDurationToAll}
            onApplyFitModeToAll={applyFitModeToAll}
            onApplyAnimationToAll={applyAnimationToAll}
            onApplyTransitionToAll={applyTransitionToAll}
            onNotify={(msg) => showNotice(msg)}
          />
        </div>

        {/* Mobile/Tablet Inspector Drawer */}
        {isMobileInspectorOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex justify-end bg-zinc-950/30">
            <div className="relative h-full bg-surface shadow-xl flex flex-col">
              <div className="flex items-center justify-end px-3 py-2 border-b border-border">
                <button
                  type="button"
                  onClick={() => setIsMobileInspectorOpen(false)}
                  aria-label="Close settings panel"
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-ink-muted hover:bg-canvas hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <RightInspector
                  format={project.format}
                  defaults={project.defaults}
                  selectedPhoto={selectedPhoto}
                  selectedPhotoIndex={selectedPhotoIndex}
                  photoCount={project.photos.length}
                  selectedText={selectedText}
                  totalDurationSec={totalDurationSec}
                  onChangeFormat={setFormat}
                  onUpdateDefaults={updateDefaults}
                  onUpdatePhoto={updatePhoto}
                  onDeletePhoto={deletePhoto}
                  onMovePhoto={reorderPhotos}
                  onUpdateText={updateTextOverlay}
                  onDeleteText={deleteTextOverlay}
                  onApplyDurationToAll={applyDurationToAll}
                  onApplyFitModeToAll={applyFitModeToAll}
                  onApplyAnimationToAll={applyAnimationToAll}
                  onApplyTransitionToAll={applyTransitionToAll}
                  onNotify={(msg) => showNotice(msg)}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <TimelineDock
        photos={project.photos}
        schedule={schedule}
        selectedPhotoId={selectedPhotoId}
        textOverlays={project.textOverlays}
        selectedTextId={selectedTextId}
        audioTrack={project.audioTrack}
        currentTimeSec={currentTimeSec}
        totalDurationSec={totalDurationSec}
        onSelectPhoto={handleSelectPhoto}
        onDeletePhoto={deletePhoto}
        onReorderPhotos={reorderPhotos}
        onSelectText={handleSelectText}
        onAddPhotosClick={() => hiddenPhotoInputRef.current?.click()}
        onOpenMusicTab={() => setActiveTab('music')}
        onRemoveAudio={handleRemoveAudio}
      />

      <ExportDialog
        open={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        project={project}
        onChangeResolution={setExportResolution}
      />

      {/* Quiet inline toast notice */}
      {notice && (
        <div
          role={notice.isError ? 'alert' : 'status'}
          aria-live="polite"
          className={`fixed bottom-44 left-1/2 -translate-x-1/2 z-50 max-w-md rounded-lg text-white text-xs font-medium px-4 py-2.5 shadow-lg flex items-center gap-3 ${
            notice.isError ? 'bg-red-700' : 'bg-ink'
          }`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="text-white/70 hover:text-white shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
