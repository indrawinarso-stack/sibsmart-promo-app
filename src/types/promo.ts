export type PromoMediaType = 'image' | 'video';

export type PromoSourceKind = 'uploaded' | 'url' | 'template';

export type PromoFitMode = 'contain' | 'cover';

export type TemplateTheme = 'forest' | 'lime' | 'alabaster';

export interface PromoItem {
  id: string;
  type: PromoMediaType;
  sourceKind: PromoSourceKind;
  mediaId?: string;
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  title: string;
  subtitle: string;
  offerLabel: string;
  validUntil: string;
  durationSec: number;
  playFullVideo: boolean;
  fitMode: PromoFitMode;
  showOverlay: boolean;
  active: boolean;
  templateTheme?: TemplateTheme;
  updatedAt: number;
}

export type BackgroundMode = 'centered' | 'tiled' | 'framed';

export interface ScreensaverSettings {
  idleTimeoutSec: number;
  showClockAndBrand: boolean;
  muteVideos: boolean;
  exitOnAnyClick: boolean;
  backgroundMode: BackgroundMode;
  backgroundOpacity: number;
  storeTitle: string;
  storeTagline: string;
  runningBannerNote: string;
}

export type SyncStorageMode = 'cloud-full' | 'cloud-blob-only' | 'local-disk' | 'unconfigured';

export interface StorageCapabilities {
  mode: SyncStorageMode;
  hasBlob: boolean;
  hasRedis: boolean;
  isVercel: boolean;
}

export interface SyncedStoreState {
  version: number;
  updatedAt: number;
  updatedBy?: string;
  promos: PromoItem[];
  settings: ScreensaverSettings;
}

export const STORE_LOGO_PATH = '/assets/aistudio/logo_sibs_baru_cd1ea413.jpg';
