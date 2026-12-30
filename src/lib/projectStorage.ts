import type { Project, RecentProjectSummary } from '../types/project';
import { getMediaEntry, registerMedia } from './mediaRegistry';
import { getTotalDurationSec } from './timeline';

const DB_NAME = 'framestory_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_MEDIA = 'media';
const STORE_META = 'meta';
const META_LAST_ACTIVE = 'lastActiveProjectId';

interface StoredMediaRecord {
  mediaId: string;
  blob: Blob;
  thumbnailBlob?: Blob;
  fileName: string;
  mimeType: string;
}

interface StoredMetaRecord {
  key: string;
  value: string | null;
}

export interface RecentProjectWithCover extends RecentProjectSummary {
  coverUrl?: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function isIndexedDBSupported(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  if (!isIndexedDBSupported()) {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'mediaId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open local project database.'));
    };
  });

  return dbPromise;
}

function stripTransientUrls(project: Project): Project {
  return {
    ...project,
    photos: project.photos.map((photo) => {
      const { thumbnailUrl: _ignored, ...serializable } = photo;
      return serializable;
    }),
  };
}

function collectReferencedMediaIds(project: Project): string[] {
  const ids = new Set<string>();
  for (const photo of project.photos) {
    ids.add(photo.mediaId);
  }
  if (project.audioTrack) {
    ids.add(project.audioTrack.mediaId);
  }
  return Array.from(ids);
}

export function isProjectWorthSaving(project: Project): boolean {
  return (
    project.photos.length > 0 ||
    project.textOverlays.length > 0 ||
    project.audioTrack !== null
  );
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export async function saveProjectToStorage(
  project: Project,
  markAsActive = true
): Promise<void> {
  const db = await openDatabase();
  const referencedIds = collectReferencedMediaIds(project);

  // Check which media IDs are already persisted so routine autosaves stay instant
  const readTx = db.transaction(STORE_MEDIA, 'readonly');
  const existingKeys = new Set(
    ((await requestToPromise(readTx.objectStore(STORE_MEDIA).getAllKeys())) as IDBValidKey[]).map(
      String
    )
  );

  const tx = db.transaction([STORE_PROJECTS, STORE_MEDIA, STORE_META], 'readwrite');
  const projectsStore = tx.objectStore(STORE_PROJECTS);
  const mediaStore = tx.objectStore(STORE_MEDIA);
  const metaStore = tx.objectStore(STORE_META);

  for (const mediaId of referencedIds) {
    if (existingKeys.has(mediaId)) continue;
    const entry = getMediaEntry(mediaId);
    if (!entry) continue;
    const record: StoredMediaRecord = {
      mediaId: entry.mediaId,
      blob: entry.blob,
      thumbnailBlob: entry.thumbnailBlob,
      fileName: entry.fileName,
      mimeType: entry.mimeType,
    };
    mediaStore.put(record);
  }

  projectsStore.put(stripTransientUrls(project));

  if (markAsActive) {
    const meta: StoredMetaRecord = { key: META_LAST_ACTIVE, value: project.id };
    metaStore.put(meta);
  }

  await transactionDone(tx);
}

export async function setLastActiveProjectId(projectId: string | null): Promise<void> {
  if (!isIndexedDBSupported()) return;
  const db = await openDatabase();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put({ key: META_LAST_ACTIVE, value: projectId });
  await transactionDone(tx);
}

export async function getLastActiveProjectId(): Promise<string | null> {
  if (!isIndexedDBSupported()) return null;
  const db = await openDatabase();
  const tx = db.transaction(STORE_META, 'readonly');
  const record = (await requestToPromise(
    tx.objectStore(STORE_META).get(META_LAST_ACTIVE)
  )) as StoredMetaRecord | undefined;
  return record?.value ?? null;
}

export async function listRecentProjects(): Promise<RecentProjectWithCover[]> {
  if (!isIndexedDBSupported()) return [];
  const db = await openDatabase();
  const tx = db.transaction([STORE_PROJECTS, STORE_MEDIA], 'readonly');
  const projects = (await requestToPromise(
    tx.objectStore(STORE_PROJECTS).getAll()
  )) as Project[];
  const mediaStore = tx.objectStore(STORE_MEDIA);

  const sorted = projects.sort((a, b) => b.updatedAt - a.updatedAt);
  const summaries: RecentProjectWithCover[] = [];

  for (const project of sorted) {
    let coverUrl: string | undefined;
    const firstPhoto = project.photos[0];
    if (firstPhoto) {
      const mediaRecord = (await requestToPromise(
        mediaStore.get(firstPhoto.mediaId)
      )) as StoredMediaRecord | undefined;
      const blob = mediaRecord?.thumbnailBlob ?? mediaRecord?.blob;
      if (blob) {
        coverUrl = URL.createObjectURL(blob);
      }
    }

    summaries.push({
      id: project.id,
      name: project.name,
      format: project.format,
      photoCount: project.photos.length,
      totalDurationSec: getTotalDurationSec(project.photos),
      updatedAt: project.updatedAt,
      coverUrl,
    });
  }

  return summaries;
}

export async function loadProjectFromStorage(projectId: string): Promise<Project | null> {
  if (!isIndexedDBSupported()) return null;
  const db = await openDatabase();
  const tx = db.transaction([STORE_PROJECTS, STORE_MEDIA], 'readonly');
  const project = (await requestToPromise(
    tx.objectStore(STORE_PROJECTS).get(projectId)
  )) as Project | undefined;

  if (!project) return null;

  const mediaStore = tx.objectStore(STORE_MEDIA);
  const mediaIds = collectReferencedMediaIds(project);
  const thumbUrls = new Map<string, string>();

  for (const mediaId of mediaIds) {
    const record = (await requestToPromise(
      mediaStore.get(mediaId)
    )) as StoredMediaRecord | undefined;
    if (!record) continue;

    const objectUrl = URL.createObjectURL(record.blob);
    const thumbnailUrl = record.thumbnailBlob
      ? URL.createObjectURL(record.thumbnailBlob)
      : objectUrl;

    registerMedia({
      mediaId: record.mediaId,
      blob: record.blob,
      objectUrl,
      thumbnailUrl,
      thumbnailBlob: record.thumbnailBlob,
      fileName: record.fileName,
      mimeType: record.mimeType,
    });

    thumbUrls.set(mediaId, thumbnailUrl);
  }

  return {
    ...project,
    photos: project.photos.map((photo) => ({
      ...photo,
      thumbnailUrl: thumbUrls.get(photo.mediaId),
    })),
  };
}

export async function renameProjectInStorage(
  projectId: string,
  nextName: string
): Promise<void> {
  if (!isIndexedDBSupported()) return;
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, 'readwrite');
  const store = tx.objectStore(STORE_PROJECTS);
  const existing = (await requestToPromise(store.get(projectId))) as Project | undefined;
  if (!existing) return;

  store.put({
    ...existing,
    name: nextName,
    updatedAt: Date.now(),
  });
  await transactionDone(tx);
}

export async function deleteProjectFromStorage(projectId: string): Promise<void> {
  if (!isIndexedDBSupported()) return;
  const db = await openDatabase();

  // Gather remaining projects first to safely garbage-collect unreferenced media blobs
  const readTx = db.transaction([STORE_PROJECTS, STORE_META], 'readonly');
  const allProjects = (await requestToPromise(
    readTx.objectStore(STORE_PROJECTS).getAll()
  )) as Project[];
  const lastActiveRecord = (await requestToPromise(
    readTx.objectStore(STORE_META).get(META_LAST_ACTIVE)
  )) as StoredMetaRecord | undefined;

  const stillReferenced = new Set<string>();
  for (const proj of allProjects) {
    if (proj.id === projectId) continue;
    for (const id of collectReferencedMediaIds(proj)) {
      stillReferenced.add(id);
    }
  }

  const target = allProjects.find((p) => p.id === projectId);
  const orphanIds = target
    ? collectReferencedMediaIds(target).filter((id) => !stillReferenced.has(id))
    : [];

  const tx = db.transaction([STORE_PROJECTS, STORE_MEDIA, STORE_META], 'readwrite');
  tx.objectStore(STORE_PROJECTS).delete(projectId);
  const mediaStore = tx.objectStore(STORE_MEDIA);
  for (const id of orphanIds) {
    mediaStore.delete(id);
  }
  if (lastActiveRecord?.value === projectId) {
    tx.objectStore(STORE_META).put({ key: META_LAST_ACTIVE, value: null });
  }

  await transactionDone(tx);
}
