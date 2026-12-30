import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Download,
  Play,
  Redo2,
  Save,
  Undo2,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '../ui/Button';

interface TopToolbarProps {
  projectName: string;
  canUndo: boolean;
  canRedo: boolean;
  saveLabel: string;
  onBackHome: () => void;
  onRenameProject: (nextName: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveClick: () => void;
  onPreviewClick: () => void;
  onExportClick: () => void;
  onToggleInspectorMobile: () => void;
}

export function TopToolbar({
  projectName,
  canUndo,
  canRedo,
  saveLabel,
  onBackHome,
  onRenameProject,
  onUndo,
  onRedo,
  onSaveClick,
  onPreviewClick,
  onExportClick,
  onToggleInspectorMobile,
}: TopToolbarProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(projectName);
  }, [projectName]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.select();
    }
  }, [isEditing]);

  const commitName = () => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameProject(trimmed);
    } else {
      setDraftName(projectName);
    }
    setIsEditing(false);
  };

  return (
    <header className="h-14 shrink-0 bg-surface border-b border-border px-3 sm:px-4 flex items-center justify-between gap-3">
      {/* Left: Back + Editable Project Name */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={onBackHome}
          aria-label="Back to Home"
          title="Back to Home"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>

        <span className="h-5 w-px bg-border shrink-0" aria-hidden="true" />

        <div className="min-w-0 flex items-center gap-2">
          {isEditing ? (
            <input
              ref={inputRef}
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName();
                if (e.key === 'Escape') {
                  setDraftName(projectName);
                  setIsEditing(false);
                }
              }}
              aria-label="Project name"
              className="h-8 w-44 sm:w-64 rounded-md border border-accent bg-surface px-2.5 text-sm font-semibold text-ink focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              title="Click to rename project"
              className="h-8 max-w-[160px] sm:max-w-[260px] rounded-md px-2 text-left text-sm font-semibold text-ink truncate hover:bg-canvas transition-colors focus-visible:outline-2 focus-visible:outline-accent"
            >
              {projectName}
            </button>
          )}
          <span className="hidden lg:inline text-xs text-ink-muted whitespace-nowrap">
            {saveLabel}
          </span>
        </div>
      </div>

      {/* Center: Undo / Redo / Save */}
      <div className="hidden sm:flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
        >
          <Redo2 className="h-4 w-4" />
        </Button>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
        <Button
          variant="ghost"
          size="sm"
          onClick={onSaveClick}
          title="Save project locally"
        >
          <Save className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Save</span>
        </Button>
      </div>

      {/* Right: Mobile inspector toggle, Preview, Export */}
      <div className="flex items-center gap-2 shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onToggleInspectorMobile}
          aria-label="Toggle settings panel"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onPreviewClick}
          className="hidden sm:inline-flex"
        >
          <Play className="h-3.5 w-3.5" />
          Preview
        </Button>
        <Button variant="primary" size="sm" onClick={onExportClick}>
          <Download className="h-3.5 w-3.5" />
          Export MP4
        </Button>
      </div>
    </header>
  );
}
