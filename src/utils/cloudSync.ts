import { upload } from '@vercel/blob/client';
import {
  PromoItem,
  PromoMediaType,
  ScreensaverSettings,
  StorageCapabilities,
  SyncedStoreState,
} from '../types/promo';
import { getMediaBlob, saveMediaBlob } from './mediaStorage';

const CLIENT_ID_STORAGE_KEY = 'sibs_mart_client_id_v1';

export type FetchRemoteStateResult =
  | {
      kind: 'unchanged';
      version: number;
      updatedAt: number;
      capabilities: StorageCapabilities;
    }
  | {
      kind: 'ok';
      state: SyncedStoreState;
      capabilities: StorageCapabilities;
    }
  | {
      kind: 'empty';
      state: null;
      capabilities: StorageCapabilities;
    };

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `device-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function isCloudMediaUrl(url?: string): boolean {
  return Boolean(url && /^https?:\/\//i.test(url));
}

export function isLocalServerMediaUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('/api/local-media/'));
}

/**
 * Returns true if an uploaded promo's binary is NOT stored in persistent cloud storage yet
 * (either living only in browser IndexedDB or only on the local Vite dev disk).
 */
export function isPromoPendingCloudUpload(promo: PromoItem): boolean {
  if (promo.sourceKind !== 'uploaded') return false;
  return !isCloudMediaUrl(promo.mediaUrl);
}

/**
 * Returns true if an uploaded promo's binary lives only in browser IndexedDB
 * (no server/cloud mediaUrl at all).
 */
export function isPromoBrowserOnly(promo: PromoItem): boolean {
  if (promo.sourceKind !== 'uploaded') return false;
  return !promo.mediaUrl;
}

export async function fetchRemoteState(sinceVersion?: number): Promise<FetchRemoteStateResult> {
  const query =
    sinceVersion !== undefined && Number.isFinite(sinceVersion)
      ? `?sinceVersion=${encodeURIComponent(String(sinceVersion))}`
      : '';
  const res = await fetch(`/api/state${query}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });

  const data = (await res.json()) as {
    status?: 'unchanged' | 'ok' | 'empty';
    version?: number;
    updatedAt?: number;
    state?: SyncedStoreState | null;
    capabilities?: StorageCapabilities;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || `Failed to load sync state (${res.status})`);
  }

  const capabilities: StorageCapabilities = data.capabilities ?? {
    mode: 'local-disk',
    hasBlob: false,
    hasRedis: false,
    isVercel: false,
  };

  if (data.status === 'unchanged' && typeof data.version === 'number') {
    return {
      kind: 'unchanged',
      version: data.version,
      updatedAt: data.updatedAt ?? Date.now(),
      capabilities,
    };
  }

  if (data.status === 'ok' && data.state) {
    return {
      kind: 'ok',
      state: data.state,
      capabilities,
    };
  }

  return {
    kind: 'empty',
    state: null,
    capabilities,
  };
}

export async function pushRemoteState(
  promos: PromoItem[],
  settings: ScreensaverSettings
): Promise<{ state: SyncedStoreState; capabilities: StorageCapabilities }> {
  const res = await fetch('/api/state', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      promos,
      settings,
      updatedBy: getOrCreateClientId(),
    }),
  });

  const data = (await res.json()) as {
    status?: string;
    state?: SyncedStoreState;
    capabilities?: StorageCapabilities;
    error?: string;
  };

  if (!res.ok || !data.state) {
    throw new Error(data.error || `Failed to save sync state (${res.status})`);
  }

  return {
    state: data.state,
    capabilities: data.capabilities ?? {
      mode: 'local-disk',
      hasBlob: false,
      hasRedis: false,
      isVercel: false,
    },
  };
}

function sanitizeUploadFilename(name: string, mediaType: PromoMediaType): string {
  const fallback = mediaType === 'video' ? 'promo-video.mp4' : 'promo-image.jpg';
  const cleaned = (name || fallback).replace(/[^a-zA-Z0-9._-]+/g, '_');
  return cleaned || fallback;
}

function uploadToLocalServer(
  file: Blob,
  fileName: string,
  contentType: string,
  onProgress?: (percentage: number) => void,
  abortSignal?: AbortSignal
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/local-media');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(fileName));
    xhr.setRequestHeader('Content-Type', contentType);

    if (abortSignal) {
      if (abortSignal.aborted) {
        reject(new Error('Upload cancelled.'));
        return;
      }
      abortSignal.addEventListener(
        'abort',
        () => {
          xhr.abort();
          reject(new Error('Upload cancelled.'));
        },
        { once: true }
      );
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress?.(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText || '{}') as {
          url?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.url) {
          onProgress?.(100);
          resolve(payload.url);
        } else {
          reject(new Error(payload.error || `Local upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Local upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to local server.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(file);
  });
}

export interface UploadedMediaResult {
  mediaUrl?: string;
  mediaId?: string;
  objectPreviewUrl?: string;
}

export async function uploadPromoMedia(
  file: Blob,
  options: {
    fileName?: string;
    mimeType?: string;
    mediaType: PromoMediaType;
    capabilities: StorageCapabilities | null;
    onProgress?: (percentage: number) => void;
    abortSignal?: AbortSignal;
  }
): Promise<UploadedMediaResult> {
  const { fileName, mimeType, mediaType, capabilities, onProgress, abortSignal } = options;
  const resolvedName = sanitizeUploadFilename(
    fileName || (file instanceof File ? file.name : ''),
    mediaType
  );
  const resolvedType =
    mimeType ||
    (file instanceof File && file.type ? file.type : '') ||
    file.type ||
    (mediaType === 'video' ? 'video/mp4' : 'image/jpeg');

  if (capabilities?.hasBlob) {
    const pathname = `sibsmart-media/${Date.now()}-${resolvedName}`;
    const blob = await upload(pathname, file, {
      access: 'public',
      handleUploadUrl: '/api/blob/upload',
      contentType: resolvedType,
      multipart: file.size > 5 * 1024 * 1024,
      abortSignal,
      onUploadProgress: (evt) => {
        onProgress?.(Math.min(100, Math.round(evt.percentage)));
      },
    });
    return {
      mediaUrl: blob.url,
    };
  }

  if (!capabilities || capabilities.mode === 'local-disk') {
    try {
      const localUrl = await uploadToLocalServer(
        file,
        resolvedName,
        resolvedType,
        onProgress,
        abortSignal
      );
      return {
        mediaUrl: localUrl,
      };
    } catch (error) {
      if (abortSignal?.aborted || (error instanceof Error && error.message === 'Upload cancelled.')) {
        throw error;
      }
      // Fallback to browser IndexedDB if local dev middleware is unavailable (e.g., vite preview)
    }
  }

  if (capabilities?.mode === 'unconfigured') {
    throw new Error(
      'Cloud storage is not connected on Vercel yet. Connect Vercel Blob (BLOB_READ_WRITE_TOKEN) in Vercel Project Storage and redeploy.'
    );
  }

  const mediaId = `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await saveMediaBlob(mediaId, file);
  const objectPreviewUrl = URL.createObjectURL(file);
  onProgress?.(100);
  return {
    mediaId,
    objectPreviewUrl,
  };
}

export async function loadBlobForLocalPromo(promo: PromoItem): Promise<Blob | null> {
  if (isLocalServerMediaUrl(promo.mediaUrl) && promo.mediaUrl) {
    try {
      const res = await fetch(promo.mediaUrl);
      if (res.ok) {
        return await res.blob();
      }
    } catch {
      // Fall through to IndexedDB lookup if available
    }
  }

  if (promo.mediaId) {
    return await getMediaBlob(promo.mediaId);
  }

  return null;
}

export async function migratePromosMedia(
  promosToMigrate: PromoItem[],
  capabilities: StorageCapabilities,
  onItemProgress: (info: {
    index: number;
    total: number;
    title: string;
    percentage: number;
  }) => void
): Promise<{
  updatedMap: Record<string, PromoItem>;
  failedTitles: string[];
}> {
  const updatedMap: Record<string, PromoItem> = {};
  const failedTitles: string[] = [];

  for (let i = 0; i < promosToMigrate.length; i++) {
    const promo = promosToMigrate[i];
    onItemProgress({
      index: i + 1,
      total: promosToMigrate.length,
      title: promo.title || promo.fileName || 'Media',
      percentage: 0,
    });

    try {
      const blob = await loadBlobForLocalPromo(promo);
      if (!blob) {
        failedTitles.push(promo.title || promo.id);
        continue;
      }

      const uploaded = await uploadPromoMedia(blob, {
        fileName: promo.fileName,
        mimeType: promo.mimeType || blob.type,
        mediaType: promo.type,
        capabilities,
        onProgress: (pct) => {
          onItemProgress({
            index: i + 1,
            total: promosToMigrate.length,
            title: promo.title || promo.fileName || 'Media',
            percentage: pct,
          });
        },
      });

      if (!uploaded.mediaUrl) {
        failedTitles.push(promo.title || promo.id);
        continue;
      }

      updatedMap[promo.id] = {
        ...promo,
        mediaUrl: uploaded.mediaUrl,
        mediaId: undefined,
        fileSize: promo.fileSize ?? blob.size,
        mimeType: promo.mimeType || blob.type || undefined,
        updatedAt: Date.now(),
      };
    } catch {
      failedTitles.push(promo.title || promo.id);
    }
  }

  return { updatedMap, failedTitles };
}
