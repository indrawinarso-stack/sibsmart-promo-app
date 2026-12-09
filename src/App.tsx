import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PromoEditorModal } from './components/PromoEditorModal';
import { MigrationProgressState, PromoPlaylistGrid } from './components/PromoPlaylistGrid';
import { PromoPreviewStage } from './components/PromoPreviewStage';
import { ScreensaverOverlay } from './components/ScreensaverOverlay';
import { StoreSettingsSection } from './components/StoreSettingsSection';
import { TopBar } from './components/TopBar';
import {
  PromoItem,
  PromoMediaType,
  ScreensaverSettings,
  StorageCapabilities,
  STORE_LOGO_PATH,
  SyncedStoreState,
} from './types/promo';
import {
  fetchRemoteState,
  isCloudMediaUrl,
  isPromoBrowserOnly,
  isPromoPendingCloudUpload,
  migratePromosMedia,
  pushRemoteState,
} from './utils/cloudSync';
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

const SYNC_CHANNEL_NAME = 'sibsmart-promo-sync-v1';

export default function App() {
  const [promos, setPromos] = useState<PromoItem[]>(() => loadPromosFromStorage());
  const [settings, setSettings] = useState<ScreensaverSettings>(() =>
    loadSettingsFromStorage()
  );
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  const [capabilities, setCapabilities] = useState<StorageCapabilities | null>(null);
  const [syncVersion, setSyncVersion] = useState<number | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [migrationProgress, setMigrationProgress] = useState<MigrationProgressState | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);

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
  const promosRef = useRef<PromoItem[]>(promos);
  const settingsRef = useRef<ScreensaverSettings>(settings);
  const capabilitiesRef = useRef<StorageCapabilities | null>(capabilities);
  const lastSyncedVersionRef = useRef<number | null>(null);
  const hasPendingLocalWriteRef = useRef(false);
  const pendingWriteCountRef = useRef(0);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const settingsDebounceRef = useRef<number | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    promosRef.current = promos;
  }, [promos]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    capabilitiesRef.current = capabilities;
  }, [capabilities]);

  const applyRemoteState = useCallback((remote: SyncedStoreState) => {
    lastSyncedVersionRef.current = remote.version;
    setSyncVersion(remote.version);
    setLastSyncedAt(remote.updatedAt || Date.now());
    setSyncError(null);

    promosRef.current = remote.promos;
    setPromos(remote.promos);
    savePromosToStorage(remote.promos);

    const prevMute = settingsRef.current.muteVideos;
    settingsRef.current = remote.settings;
    setSettings(remote.settings);
    saveSettingsToStorage(remote.settings);
    if (remote.settings.muteVideos !== prevMute) {
      setMuted(remote.settings.muteVideos);
    }
  }, []);

  const enqueueRemoteWrite = useCallback(
    (nextPromos: PromoItem[], nextSettings: ScreensaverSettings) => {
      const cap = capabilitiesRef.current;
      if (cap?.mode === 'unconfigured') {
        setSyncError(
          'Cloud storage is not connected on Vercel yet. Changes are saved in this browser only.'
        );
        return Promise.resolve();
      }

      pendingWriteCountRef.current += 1;
      hasPendingLocalWriteRef.current = true;
      setIsSyncing(true);

      const run = async () => {
        try {
          const res = await pushRemoteState(nextPromos, nextSettings);
          setCapabilities(res.capabilities);
          capabilitiesRef.current = res.capabilities;
          lastSyncedVersionRef.current = res.state.version;
          setSyncVersion(res.state.version);
          setLastSyncedAt(res.state.updatedAt || Date.now());
          setSyncError(null);
          broadcastRef.current?.postMessage({
            type: 'state-updated',
            state: res.state,
          });
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Failed to sync changes.');
        } finally {
          pendingWriteCountRef.current = Math.max(0, pendingWriteCountRef.current - 1);
          if (pendingWriteCountRef.current === 0 && settingsDebounceRef.current === null) {
            hasPendingLocalWriteRef.current = false;
          }
          setIsSyncing(pendingWriteCountRef.current > 0);
        }
      };

      const nextTask = writeQueueRef.current.then(run, run);
      writeQueueRef.current = nextTask;
      return nextTask;
    },
    []
  );

  const syncFromServer = useCallback(
    async (isInitial: boolean) => {
      if (!isInitial && hasPendingLocalWriteRef.current) {
        return;
      }

      setIsSyncing(true);
      try {
        const sinceVersion =
          isInitial || lastSyncedVersionRef.current === null
            ? undefined
            : lastSyncedVersionRef.current;

        const res = await fetchRemoteState(sinceVersion);
        setCapabilities(res.capabilities);
        capabilitiesRef.current = res.capabilities;

        if (res.kind === 'unchanged') {
          setSyncError(null);
          return;
        }

        if (res.kind === 'ok') {
          if (!isInitial && hasPendingLocalWriteRef.current) {
            return;
          }

          if (isInitial) {
            const remoteById = new Map(res.state.promos.map((p) => [p.id, p]));
            const localUnsynced = promosRef.current.filter((p) => {
              const isLocal = res.capabilities.hasBlob
                ? isPromoPendingCloudUpload(p)
                : isPromoBrowserOnly(p);
              if (!isLocal) return false;
              const remoteMatch = remoteById.get(p.id);
              return !remoteMatch || !isCloudMediaUrl(remoteMatch.mediaUrl);
            });

            if (localUnsynced.length > 0) {
              const localUnsyncedIds = new Set(localUnsynced.map((p) => p.id));
              const mergedPromos = [
                ...localUnsynced,
                ...res.state.promos.filter((p) => !localUnsyncedIds.has(p.id)),
              ];
              promosRef.current = mergedPromos;
              setPromos(mergedPromos);
              savePromosToStorage(mergedPromos);

              lastSyncedVersionRef.current = res.state.version;
              setSyncVersion(res.state.version);
              setLastSyncedAt(res.state.updatedAt || Date.now());
              setSyncError(null);
              return;
            }
          }

          applyRemoteState(res.state);
          return;
        }

        // Server store is empty (first run)
        setSyncError(null);
        if (isInitial && res.capabilities.mode !== 'unconfigured') {
          const hasLocalMediaNeedingUpload = promosRef.current.some((p) =>
            res.capabilities.hasBlob ? isPromoPendingCloudUpload(p) : isPromoBrowserOnly(p)
          );

          if (!hasLocalMediaNeedingUpload) {
            await enqueueRemoteWrite(promosRef.current, settingsRef.current);
          }
        }
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Unable to reach sync server.');
      } finally {
        if (pendingWriteCountRef.current === 0) {
          setIsSyncing(false);
        }
      }
    },
    [applyRemoteState, enqueueRemoteWrite]
  );

  // Initial load from server + same-browser BroadcastChannel listener
  useEffect(() => {
    syncFromServer(true);

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      broadcastRef.current = channel;
      channel.onmessage = (event: MessageEvent<{ type?: string; state?: SyncedStoreState }>) => {
        if (event.data?.type === 'state-updated' && event.data.state) {
          if (!hasPendingLocalWriteRef.current) {
            applyRemoteState(event.data.state);
          }
        }
      };
    }

    return () => {
      broadcastRef.current?.close();
      broadcastRef.current = null;
      if (settingsDebounceRef.current !== null) {
        window.clearTimeout(settingsDebounceRef.current);
        settingsDebounceRef.current = null;
      }
    };
  }, [applyRemoteState, syncFromServer]);

  // Cross-device auto polling + focus/visibility/online sync
  useEffect(() => {
    const mode = capabilities?.mode;
    if (mode === 'unconfigured') return;

    const intervalMs = mode === 'cloud-blob-only' ? 30000 : 10000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFromServer(false);
      }
    }, intervalMs);

    const handleWakeSync = () => {
      if (document.visibilityState === 'visible') {
        syncFromServer(false);
      }
    };

    window.addEventListener('focus', handleWakeSync);
    window.addEventListener('online', handleWakeSync);
    document.addEventListener('visibilitychange', handleWakeSync);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleWakeSync);
      window.removeEventListener('online', handleWakeSync);
      document.removeEventListener('visibilitychange', handleWakeSync);
    };
  }, [capabilities?.mode, syncFromServer]);

  // Hydrate browser-only media blobs from IndexedDB when mediaUrl is absent
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      const neededIds = promos
        .filter((p) => p.sourceKind === 'uploaded' && !p.mediaUrl && p.mediaId)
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

  // Persist local cache whenever promos or settings change
  useEffect(() => {
    savePromosToStorage(promos);
  }, [promos]);

  useEffect(() => {
    saveSettingsToStorage(settings);
  }, [settings]);

  const pendingMigrationPromos = useMemo(() => {
    if (capabilities?.hasBlob) {
      return promos.filter(isPromoPendingCloudUpload);
    }
    if (capabilities?.mode === 'local-disk') {
      return promos.filter(isPromoBrowserOnly);
    }
    return [];
  }, [promos, capabilities]);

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

  const commitPromosUpdate = (nextPromos: PromoItem[]) => {
    promosRef.current = nextPromos;
    setPromos(nextPromos);
    savePromosToStorage(nextPromos);
    enqueueRemoteWrite(nextPromos, settingsRef.current);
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

    const prev = promosRef.current;
    const exists = prev.some((p) => p.id === savedPromo.id);
    const nextPromos = exists
      ? prev.map((p) => (p.id === savedPromo.id ? savedPromo : p))
      : [savedPromo, ...prev];

    commitPromosUpdate(nextPromos);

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
    const prev = promosRef.current;
    const idx = prev.findIndex((p) => p.id === promo.id);
    const next = [...prev];
    next.splice(idx + 1, 0, copy);
    commitPromosUpdate(next);
  };

  const handleDeletePromo = (id: string) => {
    const prev = promosRef.current;
    const target = prev.find((p) => p.id === id);
    const remaining = prev.filter((p) => p.id !== id);
    commitPromosUpdate(remaining);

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
    const next = promosRef.current.map((p) =>
      p.id === id ? { ...p, active: !p.active, updatedAt: Date.now() } : p
    );
    commitPromosUpdate(next);
  };

  const handleMovePromo = (id: string, direction: 'up' | 'down') => {
    const prev = promosRef.current;
    const idx = prev.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= prev.length) return;
    const next = [...prev];
    const [item] = next.splice(idx, 1);
    next.splice(targetIdx, 0, item);
    commitPromosUpdate(next);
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
    const nextSettings: ScreensaverSettings = { ...settingsRef.current, ...partial };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    saveSettingsToStorage(nextSettings);

    if (partial.muteVideos !== undefined) {
      setMuted(partial.muteVideos);
    }

    hasPendingLocalWriteRef.current = true;
    if (settingsDebounceRef.current !== null) {
      window.clearTimeout(settingsDebounceRef.current);
    }
    settingsDebounceRef.current = window.setTimeout(() => {
      settingsDebounceRef.current = null;
      enqueueRemoteWrite(promosRef.current, settingsRef.current);
    }, 500);
  };

  const handleResetDefaults = () => {
    if (settingsDebounceRef.current !== null) {
      window.clearTimeout(settingsDebounceRef.current);
      settingsDebounceRef.current = null;
    }

    const oldMediaIds = promosRef.current
      .map((p) => p.mediaId)
      .filter((id): id is string => Boolean(id));

    promosRef.current = STARTER_PROMOS;
    settingsRef.current = DEFAULT_SETTINGS;
    setPromos(STARTER_PROMOS);
    setSettings(DEFAULT_SETTINGS);
    savePromosToStorage(STARTER_PROMOS);
    saveSettingsToStorage(DEFAULT_SETTINGS);
    setCurrentIndex(0);
    setMuted(DEFAULT_SETTINGS.muteVideos);

    for (const mediaId of oldMediaIds) {
      deleteMediaBlob(mediaId);
      const oldUrl = objectUrlsRef.current[mediaId];
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
        delete objectUrlsRef.current[mediaId];
      }
    }

    enqueueRemoteWrite(STARTER_PROMOS, DEFAULT_SETTINGS);
  };

  const handleMigrateLocalMedia = async () => {
    const cap = capabilitiesRef.current;
    if (!cap || pendingMigrationPromos.length === 0 || migrationProgress) return;

    setMigrationError(null);
    hasPendingLocalWriteRef.current = true;

    try {
      const { updatedMap, failedTitles } = await migratePromosMedia(
        pendingMigrationPromos,
        cap,
        (progress) => setMigrationProgress(progress)
      );

      const migratedItems = Object.values(updatedMap);
      if (migratedItems.length > 0) {
        const nextPromos = promosRef.current.map((p) => updatedMap[p.id] ?? p);
        promosRef.current = nextPromos;
        setPromos(nextPromos);
        savePromosToStorage(nextPromos);
        await enqueueRemoteWrite(nextPromos, settingsRef.current);

        for (const orig of pendingMigrationPromos) {
          if (updatedMap[orig.id] && orig.mediaId) {
            deleteMediaBlob(orig.mediaId);
            const oldUrl = objectUrlsRef.current[orig.mediaId];
            if (oldUrl) {
              URL.revokeObjectURL(oldUrl);
              delete objectUrlsRef.current[orig.mediaId];
            }
          }
        }
      }

      if (failedTitles.length > 0) {
        setMigrationError(
          `Could not migrate: ${failedTitles.join(', ')}. Make sure you run this from the browser where those files were originally uploaded.`
        );
      }
    } catch (err) {
      setMigrationError(
        err instanceof Error ? err.message : 'Failed to migrate local media.'
      );
    } finally {
      setMigrationProgress(null);
      if (pendingWriteCountRef.current === 0 && settingsDebounceRef.current === null) {
        hasPendingLocalWriteRef.current = false;
      }
    }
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
            capabilities={capabilities}
            pendingMigrationPromos={pendingMigrationPromos}
            migrationProgress={migrationProgress}
            migrationError={migrationError}
            onMigrateLocalMedia={handleMigrateLocalMedia}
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
            capabilities={capabilities}
            syncVersion={syncVersion}
            lastSyncedAt={lastSyncedAt}
            isSyncing={isSyncing}
            syncError={syncError}
            onSyncNow={() => syncFromServer(false)}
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
        capabilities={capabilities}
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
