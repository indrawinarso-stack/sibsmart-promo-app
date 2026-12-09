import fs from 'node:fs/promises';
import path from 'node:path';
import { del, head, put } from '@vercel/blob';
import { Redis } from '@upstash/redis';
import { DEFAULT_SETTINGS } from './defaults.js';
import type {
  BackgroundMode,
  PromoFitMode,
  PromoItem,
  PromoMediaType,
  PromoSourceKind,
  ScreensaverSettings,
  StorageCapabilities,
  SyncedStoreState,
  TemplateTheme,
} from './types.js';

const REDIS_STATE_KEY = 'sibsmart:state:v1';
const BLOB_STATE_PATH = '_sibsmart/playlist-state.json';

export const LOCAL_DATA_DIR = path.resolve(process.cwd(), '.sibsmart-local');
export const LOCAL_STATE_FILE = path.join(LOCAL_DATA_DIR, 'state.json');
export const LOCAL_MEDIA_DIR = path.join(LOCAL_DATA_DIR, 'media');

function isConfiguredEnvValue(value?: string): value is string {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes('MASUKKAN_') ||
    trimmed.includes('your-upstash-redis') ||
    trimmed.startsWith('MY_')
  ) {
    return false;
  }
  return true;
}

export function getConfiguredBlobToken(): string | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return isConfiguredEnvValue(token) ? token.trim() : null;
}

export function getStorageCapabilities(): StorageCapabilities {
  const hasBlob = Boolean(getConfiguredBlobToken());
  const rawRedisUrl =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const rawRedisToken =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  const hasRedis =
    isConfiguredEnvValue(rawRedisUrl) && isConfiguredEnvValue(rawRedisToken);
  const isVercel = Boolean(process.env.VERCEL);

  const mode =
    hasBlob && hasRedis
      ? 'cloud-full'
      : hasBlob
      ? 'cloud-blob-only'
      : isVercel
      ? 'unconfigured'
      : 'local-disk';

  return {
    mode,
    hasBlob,
    hasRedis,
    isVercel,
  };
}

function getRedisClient(): Redis | null {
  const rawUrl =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const rawToken =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (!isConfiguredEnvValue(rawUrl) || !isConfiguredEnvValue(rawToken)) {
    return null;
  }
  return new Redis({ url: rawUrl.trim(), token: rawToken.trim() });
}

function sanitizePromoType(value: unknown): PromoMediaType {
  return value === 'video' ? 'video' : 'image';
}

function sanitizeSourceKind(value: unknown): PromoSourceKind {
  if (value === 'url' || value === 'template') return value;
  return 'uploaded';
}

function sanitizeFitMode(value: unknown): PromoFitMode {
  return value === 'contain' ? 'contain' : 'cover';
}

function sanitizeTheme(value: unknown): TemplateTheme | undefined {
  if (value === 'forest' || value === 'lime' || value === 'alabaster') {
    return value;
  }
  return undefined;
}

export function sanitizePromos(input: unknown): PromoItem[] {
  if (!Array.isArray(input)) return [];

  const sanitized: PromoItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
    if (!id) continue;

    const type = sanitizePromoType(item.type);
    const sourceKind = sanitizeSourceKind(item.sourceKind);
    const durationNum = Number(item.durationSec);
    const durationSec = Number.isFinite(durationNum)
      ? Math.max(3, Math.min(300, Math.round(durationNum)))
      : type === 'video'
      ? 15
      : 8;

    const promo: PromoItem = {
      id,
      type,
      sourceKind,
      mediaId: typeof item.mediaId === 'string' && item.mediaId ? item.mediaId : undefined,
      mediaUrl: typeof item.mediaUrl === 'string' && item.mediaUrl ? item.mediaUrl : undefined,
      fileName: typeof item.fileName === 'string' && item.fileName ? item.fileName : undefined,
      fileSize:
        typeof item.fileSize === 'number' && Number.isFinite(item.fileSize) && item.fileSize > 0
          ? item.fileSize
          : undefined,
      mimeType: typeof item.mimeType === 'string' && item.mimeType ? item.mimeType : undefined,
      title: typeof item.title === 'string' ? item.title.slice(0, 200) : 'SIBS Mart Promotion',
      subtitle: typeof item.subtitle === 'string' ? item.subtitle.slice(0, 600) : '',
      offerLabel: typeof item.offerLabel === 'string' ? item.offerLabel.slice(0, 120) : '',
      validUntil: typeof item.validUntil === 'string' ? item.validUntil.slice(0, 120) : '',
      durationSec,
      playFullVideo: type === 'video' ? Boolean(item.playFullVideo) : false,
      fitMode: sanitizeFitMode(item.fitMode),
      showOverlay: Boolean(item.showOverlay),
      active: item.active !== false,
      templateTheme:
        sourceKind === 'template' ? sanitizeTheme(item.templateTheme) ?? 'forest' : undefined,
      updatedAt:
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : Date.now(),
    };

    sanitized.push(promo);
  }

  return sanitized;
}

function sanitizeBackgroundMode(value: unknown): BackgroundMode {
  if (value === 'centered' || value === 'tiled' || value === 'framed') return value;
  return DEFAULT_SETTINGS.backgroundMode;
}

export function sanitizeSettings(input: unknown): ScreensaverSettings {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  const raw = input as Record<string, unknown>;
  const idleNum = Number(raw.idleTimeoutSec);
  const opacityNum = Number(raw.backgroundOpacity);

  return {
    idleTimeoutSec:
      Number.isFinite(idleNum) && idleNum >= 0 && idleNum <= 3600
        ? Math.round(idleNum)
        : DEFAULT_SETTINGS.idleTimeoutSec,
    showClockAndBrand:
      typeof raw.showClockAndBrand === 'boolean'
        ? raw.showClockAndBrand
        : DEFAULT_SETTINGS.showClockAndBrand,
    muteVideos:
      typeof raw.muteVideos === 'boolean' ? raw.muteVideos : DEFAULT_SETTINGS.muteVideos,
    exitOnAnyClick:
      typeof raw.exitOnAnyClick === 'boolean'
        ? raw.exitOnAnyClick
        : DEFAULT_SETTINGS.exitOnAnyClick,
    backgroundMode: sanitizeBackgroundMode(raw.backgroundMode),
    backgroundOpacity:
      Number.isFinite(opacityNum)
        ? Math.max(0.05, Math.min(0.35, Number(opacityNum.toFixed(2))))
        : DEFAULT_SETTINGS.backgroundOpacity,
    storeTitle:
      typeof raw.storeTitle === 'string'
        ? raw.storeTitle.slice(0, 80)
        : DEFAULT_SETTINGS.storeTitle,
    storeTagline:
      typeof raw.storeTagline === 'string'
        ? raw.storeTagline.slice(0, 120)
        : DEFAULT_SETTINGS.storeTagline,
    runningBannerNote:
      typeof raw.runningBannerNote === 'string'
        ? raw.runningBannerNote.slice(0, 240)
        : DEFAULT_SETTINGS.runningBannerNote,
  };
}

function normalizeStatePayload(raw: unknown): SyncedStoreState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.promos)) return null;

  return {
    version:
      typeof obj.version === 'number' && Number.isFinite(obj.version) ? obj.version : 1,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
    promos: sanitizePromos(obj.promos),
    settings: sanitizeSettings(obj.settings),
  };
}

export async function readStoreState(): Promise<{
  found: boolean;
  state: SyncedStoreState | null;
  capabilities: StorageCapabilities;
}> {
  const capabilities = getStorageCapabilities();

  if (capabilities.hasRedis) {
    const redis = getRedisClient();
    if (redis) {
      const raw = await redis.get<SyncedStoreState>(REDIS_STATE_KEY);
      const state = normalizeStatePayload(raw);
      return { found: Boolean(state), state, capabilities };
    }
  }

  const blobToken = getConfiguredBlobToken();
  if (capabilities.hasBlob && blobToken) {
    try {
      const meta = await head(BLOB_STATE_PATH, { token: blobToken });
      const res = await fetch(`${meta.url}?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const state = normalizeStatePayload(json);
        return { found: Boolean(state), state, capabilities };
      }
    } catch {
      // State blob does not exist yet
    }
    return { found: false, state: null, capabilities };
  }

  if (!capabilities.isVercel) {
    try {
      const content = await fs.readFile(LOCAL_STATE_FILE, 'utf8');
      const state = normalizeStatePayload(JSON.parse(content));
      return { found: Boolean(state), state, capabilities };
    } catch {
      return { found: false, state: null, capabilities };
    }
  }

  return { found: false, state: null, capabilities };
}

async function cleanupOrphanedMedia(
  prevPromos: PromoItem[],
  nextPromos: PromoItem[],
  capabilities: StorageCapabilities
): Promise<void> {
  const activeUrls = new Set(
    nextPromos
      .map((p) => p.mediaUrl)
      .filter((u): u is string => typeof u === 'string' && u.length > 0)
  );

  const removedUrls = Array.from(
    new Set(
      prevPromos
        .map((p) => p.mediaUrl)
        .filter(
          (u): u is string =>
            typeof u === 'string' && u.length > 0 && !activeUrls.has(u)
        )
    )
  );

  if (removedUrls.length === 0) return;

  const blobToken = getConfiguredBlobToken();
  if (capabilities.hasBlob && blobToken) {
    const blobUrls = removedUrls.filter(
      (url) =>
        url.includes('.blob.vercel-storage.com/') && url.includes('sibsmart-media/')
    );
    if (blobUrls.length > 0) {
      await del(blobUrls, { token: blobToken }).catch(() => {});
    }
  }

  if (!capabilities.isVercel) {
    const localUrls = removedUrls.filter((url) => url.startsWith('/api/local-media/'));
    for (const url of localUrls) {
      const fileName = path.basename(decodeURIComponent(url.replace('/api/local-media/', '')));
      if (!fileName || fileName.includes('..')) continue;
      const target = path.join(LOCAL_MEDIA_DIR, fileName);
      await fs.unlink(target).catch(() => {});
    }
  }
}

export async function writeStoreState(input: {
  promos: unknown;
  settings: unknown;
  updatedBy?: string;
}): Promise<{
  state: SyncedStoreState;
  capabilities: StorageCapabilities;
}> {
  const capabilities = getStorageCapabilities();
  if (capabilities.mode === 'unconfigured') {
    throw new Error(
      'Cloud storage is not configured on Vercel. Add BLOB_READ_WRITE_TOKEN and Upstash Redis.'
    );
  }

  let prevState: SyncedStoreState | null = null;
  try {
    const current = await readStoreState();
    prevState = current.state;
  } catch {
    prevState = null;
  }

  const nextState: SyncedStoreState = {
    version: (prevState?.version ?? 0) + 1,
    updatedAt: Date.now(),
    updatedBy: input.updatedBy?.slice(0, 64),
    promos: sanitizePromos(input.promos),
    settings: sanitizeSettings(input.settings),
  };

  if (capabilities.hasRedis) {
    const redis = getRedisClient();
    if (!redis) {
      throw new Error('Redis client could not be initialized.');
    }
    await redis.set(REDIS_STATE_KEY, nextState);
  } else if (capabilities.hasBlob) {
    const blobToken = getConfiguredBlobToken();
    if (!blobToken) {
      throw new Error('Vercel Blob token is missing.');
    }
    await put(BLOB_STATE_PATH, JSON.stringify(nextState), {
      token: blobToken,
      access: 'public',
      allowOverwrite: true,
      addRandomSuffix: false,
      cacheControlMaxAge: 60,
      contentType: 'application/json',
    });
  } else {
    await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_STATE_FILE, JSON.stringify(nextState, null, 2), 'utf8');
  }

  if (prevState) {
    await cleanupOrphanedMedia(prevState.promos, nextState.promos, capabilities).catch(
      () => {}
    );
  }

  return { state: nextState, capabilities };
}
