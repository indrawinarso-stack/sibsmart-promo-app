import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PromoEditorModal } from './components/PromoEditorModal';
import { PromoPlaylistGrid } from './components/PromoPlaylistGrid';
import { PromoPreviewStage } from './components/PromoPreviewStage';
import { ScreensaverOverlay } from './components/ScreensaverOverlay';
import { StoreSettingsSection } from './components/StoreSettingsSection';
import { TopBar } from './components/TopBar';
import {
  PromoItem,
  PromoMediaType,
  ScreensaverSettings,
  STORE_LOGO_PATH,
} from './types/promo';
import {
  DEFAULT_SETTINGS,
  deleteMediaBlob,
  getMediaBlob,
  loadPromosFromStorage,
  loadSettingsFromStorage,
  savePromosToStorage,
  saveSettingsToStorage,
  STARTER_PROMOS,
} from './utils/mediaStorage';

export default function App() {
  const [promos, setPromos] = useState<PromoItem[]>(() => loadPromosFromStorage());
  const [settings, setSettings] = useState<ScreensaverSettings>(() =>
    loadSettingsFromStorage()
  );
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [muted, setMuted] = useState(settings.muteVideos);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  const [isScreensaverOpen, setIsScreensaverOpen] = useState(false);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState<number | null>(
    settings.idleTimeoutSec > 0 ? settings.idleTimeoutSec : null
  );

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitialMode, setEditorInitialMode] = useState<PromoMediaType>('video');
  const [editingPromo, setEditingPromo] = useState<PromoItem | null>(null);

  const objectUrlsRef = useRef<Record<string, string>>({});

  // Hydrate uploaded media blobs from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      const neededIds = promos
        .filter((p) => p.sourceKind === 'uploaded' && p.mediaId)
        .map((p) => p.mediaId as string);

      const loaded: Record<string, string> = {};
      for (const mediaId of neededIds) {
        if (objectUrlsRef.current[mediaId]) {
          loaded[mediaId] = objectUrlsRef.current[mediaId];
          continue;
        }
        const blob = await getMediaBlob(mediaId);
        if (blob && !cancelled) {
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current[mediaId] = url;
          loaded[mediaId] = url;
        }
      }
      if (!cancelled && Object.keys(loaded).length > 0) {
        setResolvedUrls((prev) => ({ ...prev, ...loaded }));
      }
    };
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [promos]);

  // Cleanup all Object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(objectUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Persist promos and settings
  useEffect(() => {
    savePromosToStorage(promos);
  }, [promos]);

  useEffect(() => {
    saveSettingsToStorage(settings);
  }, [settings]);

  const activePromos = useMemo(() => promos.filter((p) => p.active), [promos]);

  const safeIndex = activePromos.length > 0 ? currentIndex % activePromos.length : 0;
  const currentPromo = activePromos[safeIndex];

  const handleNext = useCallback(() => {
    if (activePromos.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % activePromos.length);
  }, [activePromos.length]);

  const handlePrev = useCallback(() => {
    if (activePromos.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + activePromos.length) % activePromos.length);
  }, [activePromos.length]);

  // Showcase stage auto-advance timer when not in screensaver
  useEffect(() => {
    if (isScreensaverOpen || !isPlaying || !currentPromo || activePromos.length === 0) {
      setSecondsRemaining(null);
      return;
    }

    if (currentPromo.type === 'video' && currentPromo.playFullVideo) {
      setSecondsRemaining(null);
      return;
    }

    const total = Math.max(3, currentPromo.durationSec);
    setSecondsRemaining(total);

    const interval = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev === null) return total - 1;
        if (prev <= 1) {
          if (activePromos.length > 1) {
            setCurrentIndex((idx) => (idx + 1) % activePromos.length);
          }
          return total;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isScreensaverOpen, isPlaying, currentPromo, activePromos.length, safeIndex]);

  // Auto-idle screensaver watcher
  useEffect(() => {
    if (settings.idleTimeoutSec <= 0 || isScreensaverOpen || editorOpen) {
      setIdleSecondsLeft(settings.idleTimeoutSec > 0 ? settings.idleTimeoutSec : null);
      return;
    }

    let remaining = settings.idleTimeoutSec;
    setIdleSecondsLeft(remaining);

    const resetIdle = () => {
      remaining = settings.idleTimeoutSec;
      setIdleSecondsLeft(remaining);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetIdle, { passive: true }));

    const ticker = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        setIsScreensaverOpen(true);
        setIdleSecondsLeft(null);
      } else {
        setIdleSecondsLeft(remaining);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetIdle));
      window.clearInterval(ticker);
    };
  }, [settings.idleTimeoutSec, isScreensaverOpen, editorOpen]);

  const launchScreensaver = () => {
    setIsScreensaverOpen(true);
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {
        // Ignore iframe fullscreen restrictions; overlay still covers viewport cleanly
      });
    }
  };

  const exitScreensaver = () => {
    setIsScreensaverOpen(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const openNewEditor = (type: PromoMediaType) => {
    setEditingPromo(null);
    setEditorInitialMode(type);
    setEditorOpen(true);
  };

  const openEditModal = (promo: PromoItem) => {
    setEditingPromo(promo);
    setEditorInitialMode(promo.type);
    setEditorOpen(true);
  };

  const handleSavePromo = (
    savedPromo: PromoItem,
    newObjectUrl?: { mediaId: string; url: string }
  ) => {
    if (newObjectUrl) {
      objectUrlsRef.current[newObjectUrl.mediaId] = newObjectUrl.url;
      setResolvedUrls((prev) => ({
        ...prev,
        [newObjectUrl.mediaId]: newObjectUrl.url,
      }));
    }

    setPromos((prev) => {
      const exists = prev.some((p) => p.id === savedPromo.id);
      if (exists) {
        return prev.map((p) => (p.id === savedPromo.id ? savedPromo : p));
      }
      return [savedPromo, ...prev];
    });

    if (savedPromo.active) {
      setCurrentIndex(0);
    }
  };

  const handleDuplicatePromo = (promo: PromoItem) => {
    const copy: PromoItem = {
      ...promo,
      id: `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${promo.title} (Copy)`,
      updatedAt: Date.now(),
    };
    setPromos((prev) => {
      const idx = prev.findIndex((p) => p.id === promo.id);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const handleDeletePromo = (id: string) => {
    const target = promos.find((p) => p.id === id);
    const remaining = promos.filter((p) => p.id !== id);
    setPromos(remaining);

    if (target?.mediaId) {
      const stillReferenced = remaining.some((p) => p.mediaId === target.mediaId);
      if (!stillReferenced) {
        deleteMediaBlob(target.mediaId);
        const oldUrl = objectUrlsRef.current[target.mediaId];
        if (oldUrl) {
          URL.revokeObjectURL(oldUrl);
          delete objectUrlsRef.current[target.mediaId];
        }
      }
    }
  };

  const handleToggleActive = (id: string) => {
    setPromos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, active: !p.active, updatedAt: Date.now() } : p))
    );
  };

  const handleMovePromo = (id: string, direction: 'up' | 'down') => {
    setPromos((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const handlePreviewPromo = (id: string) => {
    const activeIdx = activePromos.findIndex((p) => p.id === id);
    if (activeIdx !== -1) {
      setCurrentIndex(activeIdx);
      setIsPlaying(true);
      document.getElementById('showcase')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleUpdateSettings = (partial: Partial<ScreensaverSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    if (partial.muteVideos !== undefined) {
      setMuted(partial.muteVideos);
    }
  };

  const handleResetDefaults = () => {
    setPromos(STARTER_PROMOS);
    setSettings(DEFAULT_SETTINGS);
    setCurrentIndex(0);
    setMuted(DEFAULT_SETTINGS.muteVideos);
  };

  return (
    <div className="relative min-h-screen bg-[#F6FAF6] text-[#112416] flex flex-col">
      {/* Persistent SIBS Mart Logo App Background Layer */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      >
        {settings.backgroundMode === 'centered' && (
          <div className="w-full h-full flex items-center justify-center p-8 sm:p-16">
            <img
              src={STORE_LOGO_PATH}
              alt=""
              referrerPolicy="no-referrer"
              style={{ opacity: settings.backgroundOpacity }}
              className="w-full max-w-4xl h-auto object-contain mix-blend-multiply"
            />
          </div>
        )}

        {settings.backgroundMode === 'tiled' && (
          <div
            style={{
              opacity: settings.backgroundOpacity,
              backgroundImage: `url(${STORE_LOGO_PATH})`,
              backgroundSize: '340px auto',
              backgroundRepeat: 'repeat',
              backgroundPosition: 'center',
            }}
            className="w-full h-full mix-blend-multiply"
          />
        )}

        {settings.backgroundMode === 'framed' && (
          <div className="w-full h-full relative">
            <img
              src={STORE_LOGO_PATH}
              alt=""
              referrerPolicy="no-referrer"
              style={{ opacity: settings.backgroundOpacity }}
              className="absolute bottom-6 right-6 w-72 sm:w-96 h-auto object-contain mix-blend-multiply"
            />
            <img
              src={STORE_LOGO_PATH}
              alt=""
              referrerPolicy="no-referrer"
              style={{ opacity: Math.max(0.04, settings.backgroundOpacity * 0.55) }}
              className="absolute top-20 left-6 w-64 sm:w-80 h-auto object-contain mix-blend-multiply"
            />
          </div>
        )}
      </div>

      <div className="relative z-10 flex-1 flex flex-col">
        <TopBar
          storeTitle={settings.storeTitle}
          onStartScreensaver={launchScreensaver}
        />

        <main className="flex-1">
          <PromoPreviewStage
            activePromos={activePromos}
            currentIndex={safeIndex}
            resolvedUrls={resolvedUrls}
            isPlaying={isPlaying}
            muted={muted}
            secondsRemaining={secondsRemaining}
            idleSecondsLeft={idleSecondsLeft}
            settings={settings}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onToggleMute={() => setMuted((m) => !m)}
            onPrev={handlePrev}
            onNext={handleNext}
            onSelectIndex={(idx) => setCurrentIndex(idx)}
            onEditPromo={openEditModal}
            onAddPromo={openNewEditor}
            onLaunchScreensaver={launchScreensaver}
          />

          <PromoPlaylistGrid
            promos={promos}
            resolvedUrls={resolvedUrls}
            onAddPromo={openNewEditor}
            onEditPromo={openEditModal}
            onDuplicatePromo={handleDuplicatePromo}
            onDeletePromo={handleDeletePromo}
            onToggleActive={handleToggleActive}
            onMovePromo={handleMovePromo}
            onPreviewPromo={handlePreviewPromo}
          />

          <StoreSettingsSection
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onResetDefaults={handleResetDefaults}
            onLaunchScreensaver={launchScreensaver}
          />
        </main>

        <footer className="border-t border-[#DCE6DD] bg-white/85 backdrop-blur-xs py-6">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src={STORE_LOGO_PATH}
                alt="SIBS Mart"
                referrerPolicy="no-referrer"
                className="h-9 w-auto object-contain mix-blend-multiply"
              />
            </div>
            <p className="text-xs text-[#43614B] text-center sm:text-right">
              {settings.runningBannerNote || `${settings.storeTitle} · ${settings.storeTagline}`}
            </p>
          </div>
        </footer>
      </div>

      <PromoEditorModal
        isOpen={editorOpen}
        initialMode={editorInitialMode}
        editingPromo={editingPromo}
        resolvedUrls={resolvedUrls}
        onClose={() => {
          setEditorOpen(false);
          setEditingPromo(null);
        }}
        onSave={handleSavePromo}
      />

      <ScreensaverOverlay
        isOpen={isScreensaverOpen}
        activePromos={activePromos}
        resolvedUrls={resolvedUrls}
        settings={settings}
        startIndex={safeIndex}
        onExit={exitScreensaver}
      />
    </div>
  );
}
