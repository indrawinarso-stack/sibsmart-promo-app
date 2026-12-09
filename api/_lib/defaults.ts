import type { PromoItem, ScreensaverSettings } from './types.js';

export const DEFAULT_SETTINGS: ScreensaverSettings = {
  idleTimeoutSec: 60,
  showClockAndBrand: true,
  muteVideos: true,
  exitOnAnyClick: false,
  backgroundMode: 'tiled',
  backgroundOpacity: 0.14,
  storeTitle: 'SIBS Mart',
  storeTagline: 'Berkah, Hemat, Bersahabat',
  runningBannerNote:
    'Selamat Datang di SIBS Mart · Belanja Kebutuhan Harian Halal, Segar & Hemat Setiap Hari',
};

export const STARTER_PROMOS: PromoItem[] = [
  {
    id: 'starter-grand-opening',
    type: 'image',
    sourceKind: 'template',
    templateTheme: 'forest',
    title: 'Grand Opening SIBS Mart — Belanja Berkah & Hemat',
    subtitle:
      'Nikmati penawaran pembukaan untuk sembako pilihan, produk segar harian, dan paket keluarga halal terjangkau.',
    offerLabel: 'Hemat hingga 25%',
    validUntil: 'Berlaku selama periode pembukaan',
    durationSec: 8,
    playFullVideo: false,
    fitMode: 'cover',
    showOverlay: true,
    active: true,
    updatedAt: 1700000003000,
  },
  {
    id: 'starter-paket-sembako',
    type: 'image',
    sourceKind: 'template',
    templateTheme: 'lime',
    title: 'Paket Hemat Keluarga — Beras Premium, Minyak & Gula',
    subtitle:
      'Pilihan paket sembako lengkap dengan harga bersahabat untuk kebutuhan dapur harian keluarga Anda.',
    offerLabel: 'Paket Spesial Rp 99.000',
    validUntil: 'Setiap akhir pekan · Stok tersedia',
    durationSec: 8,
    playFullVideo: false,
    fitMode: 'cover',
    showOverlay: true,
    active: true,
    updatedAt: 1700000002000,
  },
  {
    id: 'starter-halal-fresh',
    type: 'image',
    sourceKind: 'template',
    templateTheme: 'alabaster',
    title: 'Produk Halal Terjangkau — Supported by Amanmart',
    subtitle:
      'Tambahkan video promosi atau flyer gambar toko Anda melalui tombol Tambah Promosi atau ubah slide ini kapan saja.',
    offerLabel: '100% Halal & Terjangkau',
    validUntil: 'Update promosi harian dengan mudah',
    durationSec: 8,
    playFullVideo: false,
    fitMode: 'cover',
    showOverlay: true,
    active: true,
    updatedAt: 1700000001000,
  },
];
