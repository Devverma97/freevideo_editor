/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { HomeView } from './components/home/HomeView';
import { EditorView } from './components/editor/EditorView';
import { clearAudioCache } from './lib/audioEngine';
import { clearImageCache } from './lib/imageCache';
import { processPhotoFiles } from './lib/imageProcessor';
import { clearAllMedia } from './lib/mediaRegistry';
import {
  deleteProjectFromStorage,
  getLastActiveProjectId,
  listRecentProjects,
  loadProjectFromStorage,
  renameProjectInStorage,
  setLastActiveProjectId,
  type RecentProjectWithCover,
} from './lib/projectStorage';
import { useProjectStore } from './stores/useProjectStore';
import type { AppView, VideoFormatId } from './types/project';

function revokeCoverUrls(items: RecentProjectWithCover[]): void {
  for (const item of items) {
    if (item.coverUrl && item.coverUrl.startsWith('blob:')) {
      URL.revokeObjectURL(item.coverUrl);
    }
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [isImporting, setIsImporting] = useState(false);
  const [recentProjects, setRecentProjects] = useState<RecentProjectWithCover[]>([]);
  const [importNotice, setImportNotice] = useState<{ message: string; isError?: boolean } | null>(null);

  const recentProjectsRef = useRef<RecentProjectWithCover[]>([]);
  const resetProject = useProjectStore((s) => s.resetProject);
  const hydrateProject = useProjectStore((s) => s.hydrateProject);
  const addPhotos = useProjectStore((s) => s.addPhotos);

  const refreshRecentProjects = useCallback(async () => {
    try {
      const next = await listRecentProjects();
      revokeCoverUrls(recentProjectsRef.current);
      recentProjectsRef.current = next;
      setRecentProjects(next);
    } catch {
      // Ignore storage read failures (e.g. restricted private mode)
    }
  }, []);

  // Load saved projects and attempt accidental-refresh recovery on initial boot
  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const lastActiveId = await getLastActiveProjectId();
        if (lastActiveId && !cancelled) {
          clearAudioCache();
          clearImageCache();
          clearAllMedia();
          const recovered = await loadProjectFromStorage(lastActiveId);
          if (recovered && !cancelled) {
            hydrateProject(recovered);
            setImportNotice({
              message: `Recovered "${recovered.name}" from local browser storage.`,
            });
            setView('editor');
            return;
          }
        }
      } catch {
        // Proceed to home screen silently if recovery fails
      }

      if (!cancelled) {
        void refreshRecentProjects();
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      revokeCoverUrls(recentProjectsRef.current);
    };
  }, [hydrateProject, refreshRecentProjects]);

  const handleImportPhotos = async (
    files: FileList | File[]
  ): Promise<{ message: string; isError?: boolean }> => {
    const snapshot = Array.from(files);
    if (snapshot.length === 0) {
      return { message: '' };
    }

    setIsImporting(true);
    try {
      const defaults = useProjectStore.getState().project.defaults;
      const result = await processPhotoFiles(snapshot, defaults);
      if (result.photos.length > 0) {
        addPhotos(result.photos);
      }

      const parts: string[] = [];
      if (result.photos.length > 0) {
        parts.push(
          `Added ${result.photos.length} ${result.photos.length === 1 ? 'photo' : 'photos'}.`
        );
      }
      if (result.warnings.length > 0) {
        parts.push(result.warnings[0]);
      }
      if (result.errors.length > 0) {
        parts.push(result.errors[0]);
      }

      return {
        message: parts.join(' '),
        isError: result.photos.length === 0 && result.errors.length > 0,
      };
    } finally {
      setIsImporting(false);
    }
  };

  const handleCreateNew = (format: VideoFormatId = '16:9') => {
    resetProject(format, 'Untitled Video');
    setImportNotice(null);
    setView('editor');
  };

  const handleStartWithFiles = (files: FileList) => {
    const snapshot = Array.from(files);
    resetProject('16:9', 'Untitled Video');
    setImportNotice(null);
    setView('editor');
    void handleImportPhotos(snapshot).then((result) => {
      if (result.message) {
        setImportNotice(result);
      }
    });
  };

  const handleOpenProject = async (projectId: string) => {
    try {
      clearAudioCache();
      clearImageCache();
      clearAllMedia();
      const loaded = await loadProjectFromStorage(projectId);
      if (!loaded) {
        await refreshRecentProjects();
        return;
      }
      hydrateProject(loaded);
      await setLastActiveProjectId(loaded.id);
      setImportNotice({ message: `Opened "${loaded.name}".` });
      setView('editor');
    } catch {
      await refreshRecentProjects();
    }
  };

  const handleRenameSavedProject = async (projectId: string, nextName: string) => {
    try {
      await renameProjectInStorage(projectId, nextName);
      await refreshRecentProjects();
    } catch {
      // Keep current list on failure
    }
  };

  const handleDeleteSavedProject = async (projectId: string) => {
    try {
      await deleteProjectFromStorage(projectId);
      await refreshRecentProjects();
    } catch {
      // Keep current list on failure
    }
  };

  const handleBackHome = () => {
    setImportNotice(null);
    void setLastActiveProjectId(null).finally(() => {
      setView('home');
      void refreshRecentProjects();
    });
  };

  if (view === 'home') {
    return (
      <HomeView
        recentProjects={recentProjects}
        onCreateNew={handleCreateNew}
        onStartWithFiles={handleStartWithFiles}
        onOpenProject={(id) => void handleOpenProject(id)}
        onRenameProject={(id, nextName) => void handleRenameSavedProject(id, nextName)}
        onDeleteProject={(id) => void handleDeleteSavedProject(id)}
      />
    );
  }

  return (
    <EditorView
      isImporting={isImporting}
      initialNotice={importNotice}
      onClearInitialNotice={() => setImportNotice(null)}
      onBackHome={handleBackHome}
      onImportPhotos={handleImportPhotos}
    />
  );
}
