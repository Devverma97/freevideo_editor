import type { PhotoItem, ProjectDefaults } from '../types/project';
import { registerMedia } from './mediaRegistry';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const MAX_RECOMMENDED_BYTES = 20 * 1024 * 1024; // 20 MB warning threshold
const MAX_WORKING_EDGE = 2560; // Crisper than 1080p while preventing huge RAM spikes
const THUMBNAIL_MAX_EDGE = 280;

export interface ImportPhotosResult {
  photos: PhotoItem[];
  errors: string[];
  warnings: string[];
}

function isSupportedImage(file: File): boolean {
  if (file.type && ALLOWED_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  return ALLOWED_EXTENSIONS.test(file.name);
}

async function decodeImageDimensions(file: File): Promise<{
  width: number;
  height: number;
  bitmap: ImageBitmap | null;
  fallbackUrl: string;
}> {
  const fallbackUrl = URL.createObjectURL(file);

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      return {
        width: bitmap.width,
        height: bitmap.height,
        bitmap,
        fallbackUrl,
      };
    } catch {
      // Fall through to HTMLImageElement decoding
    }
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight,
        bitmap: null,
        fallbackUrl,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(fallbackUrl);
      reject(new Error('Could not decode image file'));
    };
    img.src = fallbackUrl;
  });
}

async function generateThumbnail(
  source: ImageBitmap | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number
): Promise<{ url: string; blob: Blob }> {
  const scale = Math.min(1, THUMBNAIL_MAX_EDGE / Math.max(naturalWidth, naturalHeight, 1));
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.82)
  );

  // Release temporary canvas backing memory
  canvas.width = 0;
  canvas.height = 0;

  if (blob) {
    return {
      url: URL.createObjectURL(blob),
      blob,
    };
  }
  throw new Error('Failed to generate thumbnail');
}

async function downscaleOversizedSource(
  source: ImageBitmap | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
  originalMimeType: string
): Promise<{ blob: Blob; width: number; height: number } | null> {
  const longest = Math.max(naturalWidth, naturalHeight);
  if (longest <= MAX_WORKING_EDGE) return null;

  const scale = MAX_WORKING_EDGE / longest;
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  const mime =
    originalMimeType === 'image/png' ? 'image/png' : originalMimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const quality = mime === 'image/png' ? undefined : 0.9;

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, quality)
  );

  canvas.width = 0;
  canvas.height = 0;

  if (!blob) return null;
  return { blob, width: targetWidth, height: targetHeight };
}

function loadFallbackImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for thumbnail'));
    img.src = url;
  });
}

export async function processPhotoFiles(
  fileList: FileList | File[],
  defaults: ProjectDefaults
): Promise<ImportPhotosResult> {
  const files = Array.from(fileList);
  const photos: PhotoItem[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const file of files) {
    if (!isSupportedImage(file)) {
      errors.push(`"${file.name}" skipped (only JPG, PNG, and WEBP are supported).`);
      continue;
    }

    if (file.size > MAX_RECOMMENDED_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      warnings.push(
        `"${file.name}" is large (${sizeMb} MB). Very large photos may slow down preview or export.`
      );
    }

    let objectUrl: string | null = null;
    let bitmap: ImageBitmap | null = null;

    try {
      const decoded = await decodeImageDimensions(file);
      objectUrl = decoded.fallbackUrl;
      bitmap = decoded.bitmap;

      if (decoded.width <= 0 || decoded.height <= 0) {
        throw new Error('Invalid image dimensions');
      }

      let thumbnail: { url: string; blob: Blob };
      let workingBlob: Blob = file;
      let finalWidth = decoded.width;
      let finalHeight = decoded.height;
      let workingObjectUrl = objectUrl;

      const sourceForResize: ImageBitmap | HTMLImageElement =
        bitmap ?? (await loadFallbackImageElement(objectUrl));

      const downscaled = await downscaleOversizedSource(
        sourceForResize,
        decoded.width,
        decoded.height,
        file.type || 'image/jpeg'
      );
      if (downscaled) {
        URL.revokeObjectURL(workingObjectUrl);
        workingBlob = downscaled.blob;
        workingObjectUrl = URL.createObjectURL(downscaled.blob);
        objectUrl = workingObjectUrl;
        finalWidth = downscaled.width;
        finalHeight = downscaled.height;
        warnings.push(
          `"${file.name}" was resized to ${finalWidth}×${finalHeight} for smoother playback and export.`
        );
      }

      thumbnail = await generateThumbnail(sourceForResize, decoded.width, decoded.height);
      if (bitmap) {
        bitmap.close();
        bitmap = null;
      }

      const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const photoId = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

      registerMedia({
        mediaId,
        blob: workingBlob,
        objectUrl: workingObjectUrl,
        thumbnailUrl: thumbnail.url,
        thumbnailBlob: thumbnail.blob,
        fileName: file.name,
        mimeType: workingBlob.type || file.type || 'image/jpeg',
      });

      photos.push({
        id: photoId,
        mediaId,
        fileName: file.name,
        naturalWidth: finalWidth,
        naturalHeight: finalHeight,
        durationSec: defaults.durationSec,
        fitMode: defaults.fitMode,
        animation: defaults.animation,
        transitionOut: defaults.transition,
        transitionDurationSec: defaults.transitionDurationSec,
        thumbnailUrl: thumbnail.url,
      });
    } catch {
      if (bitmap) {
        bitmap.close();
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      errors.push(`"${file.name}" could not be read. Try another JPG, PNG, or WEBP file.`);
    }
  }

  return { photos, errors, warnings };
}
