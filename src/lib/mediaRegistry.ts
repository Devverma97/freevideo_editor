export interface MediaEntry {
  mediaId: string;
  blob: Blob;
  objectUrl: string;
  thumbnailUrl: string;
  thumbnailBlob?: Blob;
  fileName: string;
  mimeType: string;
}

const entries = new Map<string, MediaEntry>();

export function registerMedia(entry: MediaEntry): void {
  const existing = entries.get(entry.mediaId);
  if (existing && existing.objectUrl !== entry.objectUrl) {
    URL.revokeObjectURL(existing.objectUrl);
  }
  if (
    existing &&
    existing.thumbnailUrl !== entry.thumbnailUrl &&
    existing.thumbnailUrl.startsWith('blob:')
  ) {
    URL.revokeObjectURL(existing.thumbnailUrl);
  }
  entries.set(entry.mediaId, entry);
}

export function getMediaEntry(mediaId: string): MediaEntry | undefined {
  return entries.get(mediaId);
}

export function getMediaObjectUrl(mediaId: string): string | undefined {
  return entries.get(mediaId)?.objectUrl;
}

export function getMediaThumbnailUrl(mediaId: string): string | undefined {
  return entries.get(mediaId)?.thumbnailUrl;
}

export function hasMedia(mediaId: string): boolean {
  return entries.has(mediaId);
}

export function removeMedia(mediaId: string): void {
  const existing = entries.get(mediaId);
  if (!existing) return;
  URL.revokeObjectURL(existing.objectUrl);
  if (existing.thumbnailUrl.startsWith('blob:')) {
    URL.revokeObjectURL(existing.thumbnailUrl);
  }
  entries.delete(mediaId);
}

/**
 * Releases all runtime blob URLs when resetting a project or unmounting.
 * Deleted items during active editing stay cached until reset so Undo/Redo
 * can restore thumbnails and preview images losslessly.
 */
export function clearAllMedia(): void {
  for (const entry of entries.values()) {
    URL.revokeObjectURL(entry.objectUrl);
    if (entry.thumbnailUrl.startsWith('blob:')) {
      URL.revokeObjectURL(entry.thumbnailUrl);
    }
  }
  entries.clear();
}
