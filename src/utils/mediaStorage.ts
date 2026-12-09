import { PromoItem, ScreensaverSettings } from '../types/promo';

const DB_NAME = 'sibs_mart_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_blobs';

const PROMOS_STORAGE_KEY = 'sibs_mart_promos_v1';
const SETTINGS_STORAGE_KEY = 'sibs_mart_settings_v1';

export const DEFAULT_SETTINGS: ScreensaverSettings = {
  idleTimeoutSec: 60,
  showClockAndBrand: true,
  muteVideos: true,
  exitOnAnyClick: false,
  backgroundMode: 'tiled',
  backgroundOpacity: 0.14,
  storeTitle: 'SIBS Mart',
  storeTagline: 'Berkah, Hemat, Bersahabat',
  runningBannerNote: 'Selamat Datang di SIBS Mart · Belanja Kebutuhan Harian Halal, Segar & Hemat Setiap Hari',
};

export const STARTER_PROMOS: PromoItem[] = [
  {
    id: 'starter-grand-opening',
    type: 'image',
    sourceKind: 'template',
    templateTheme: 'forest',
    title: 'Grand Opening SIBS Mart — Belanja Berkah & Hemat',
    subtitle: 'Nikmati penawaran pembukaan untuk sembako pilihan, produk segar harian, dan paket keluarga halal terjangkau.',
    offerLabel: 'Hemat hingga 25%',
    validUntil: 'Berlaku selama periode pembukaan',
    durationSec: 8,
    playFullVideo: false,
    fitMode: 'cover',
    showOverlay: true,
    active: true,
    updatedAt: Date.now(),
  },
  {
    id: 'starter-paket-sembako',
    type: 'image',
    sourceKind: 'template',
    templateTheme: 'lime',
    title: 'Paket Hemat Keluarga — Beras Premium, Minyak & Gula',
    subtitle: 'Pilihan paket sembako lengkap dengan harga bersahabat untuk kebutuhan dapur harian keluarga Anda.',
    offerLabel: 'Paket Spesial Rp 99.000',
    validUntil: 'Setiap akhir pekan · Stok tersedia',
    durationSec: 8,
    playFullVideo: false,
    fitMode: 'cover',
    showOverlay: true,
    active: true,
    updatedAt: Date.now() - 1000,
  },
  {
    id: 'starter-halal-fresh',
    type: 'image',
    sourceKind: 'template',
    templateTheme: 'alabaster',
    title: 'Produk Halal Terjangkau — Supported by Amanmart',
    subtitle: 'Tambahkan video promosi atau flyer gambar toko Anda melalui tombol Tambah Promosi atau ubah slide ini kapan saja.',
    offerLabel: '100% Halal & Terjangkau',
    validUntil: 'Update promosi harian dengan mudah',
    durationSec: 8,
    playFullVideo: false,
    fitMode: 'cover',
    showOverlay: true,
    active: true,
    updatedAt: Date.now() - 2000,
  },
];

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open media database.'));
  });
}

export async function saveMediaBlob(mediaId: string, file: Blob): Promise<void> {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(file, mediaId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save media file.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getMediaBlob(mediaId: string): Promise<Blob | null> {
  try {
    const db = await openMediaDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(mediaId);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read media file.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(mediaId: string): Promise<void> {
  try {
    const db = await openMediaDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(mediaId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore cleanup errors
  }
}

export function loadPromosFromStorage(): PromoItem[] {
  try {
    const raw = localStorage.getItem(PROMOS_STORAGE_KEY);
    if (!raw) return STARTER_PROMOS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    if (Array.isArray(parsed) && parsed.length === 0) {
      return [];
    }
    return STARTER_PROMOS;
  } catch {
    return STARTER_PROMOS;
  }
}

export function savePromosToStorage(promos: PromoItem[]): void {
  try {
    localStorage.setItem(PROMOS_STORAGE_KEY, JSON.stringify(promos));
  } catch {
    // Ignore storage quota errors for metadata
  }
}

export function loadSettingsFromStorage(): ScreensaverSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettingsToStorage(settings: ScreensaverSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
