import React, { useState } from 'react';
import { Cloud, MonitorPlay, RefreshCw, RotateCcw } from 'lucide-react';
import { BackgroundMode, ScreensaverSettings, StorageCapabilities } from '../types/promo';

interface StoreSettingsSectionProps {
  settings: ScreensaverSettings;
  capabilities: StorageCapabilities | null;
  syncVersion: number | null;
  lastSyncedAt: number | null;
  isSyncing: boolean;
  syncError: string | null;
  onSyncNow: () => void;
  onUpdateSettings: (partial: Partial<ScreensaverSettings>) => void;
  onResetDefaults: () => void;
  onLaunchScreensaver: () => void;
}

const IDLE_OPTIONS = [
  { label: 'Manual only (Off)', value: 0 },
  { label: '15 seconds', value: 15 },
  { label: '30 seconds', value: 30 },
  { label: '1 minute', value: 60 },
  { label: '3 minutes', value: 180 },
  { label: '5 minutes', value: 300 },
];

export const StoreSettingsSection: React.FC<StoreSettingsSectionProps> = ({
  settings,
  capabilities,
  syncVersion,
  lastSyncedAt,
  isSyncing,
  syncError,
  onSyncNow,
  onUpdateSettings,
  onResetDefaults,
  onLaunchScreensaver,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const modeDescription =
    capabilities?.mode === 'cloud-full'
      ? 'Cloud Sync Active (Vercel Blob + Upstash Redis)'
      : capabilities?.mode === 'cloud-blob-only'
      ? 'Cloud Blob Active (add Upstash Redis for instant <10s sync)'
      : capabilities?.mode === 'unconfigured'
      ? 'Cloud Setup Needed (add Vercel Blob & Upstash Redis)'
      : 'Local Dev Server Sync (.sibsmart-local)';

  const lastSyncedLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Not synced yet';

  return (
    <>
      <section id="screensaver-setup" className="py-10 border-t border-[#E2ECE3]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0E2414]">
                Screensaver &amp; Idle Behavior
              </h2>
              <p className="text-sm text-[#43614B] mt-1">
                Turn any store monitor, cashier screen, or tablet into an automatic SIBS Mart promo screensaver.
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchScreensaver}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-sm font-semibold text-white bg-[#0B4A1E] hover:bg-[#083816] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MonitorPlay className="w-4 h-4" />
              <span>Test Screensaver Now</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white/92 backdrop-blur-xs border border-[#D8E4DA] rounded-xl p-6 space-y-5">
              <div>
                <label
                  htmlFor="idle-timeout"
                  className="block text-sm font-semibold text-[#112416] mb-1.5"
                >
                  Auto-Start Screensaver When Idle
                </label>
                <p className="text-xs text-[#4A6852] mb-2.5">
                  Automatically launches full-screen screensaver mode after no mouse, touch, or keyboard activity.
                </p>
                <select
                  id="idle-timeout"
                  value={settings.idleTimeoutSec}
                  onChange={(e) => onUpdateSettings({ idleTimeoutSec: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
                >
                  {IDLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-[#E8EFE9] space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showClockAndBrand}
                    onChange={(e) =>
                      onUpdateSettings({ showClockAndBrand: e.target.checked })
                    }
                    className="accent-[#0B4A1E] w-4 h-4 mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#112416]">
                      Show SIBS Mart logo &amp; live clock corner card
                    </span>
                    <span className="block text-xs text-[#4A6852]">
                      Keeps store branding and current time visible during screensaver playback.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.muteVideos}
                    onChange={(e) => onUpdateSettings({ muteVideos: e.target.checked })}
                    className="accent-[#0B4A1E] w-4 h-4 mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#112416]">
                      Mute video audio by default
                    </span>
                    <span className="block text-xs text-[#4A6852]">
                      Recommended for reliable autoplay across browsers; unmute anytime from the player.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.exitOnAnyClick}
                    onChange={(e) =>
                      onUpdateSettings({ exitOnAnyClick: e.target.checked })
                    }
                    className="accent-[#0B4A1E] w-4 h-4 mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#112416]">
                      Exit screensaver on any screen tap or click
                    </span>
                    <span className="block text-xs text-[#4A6852]">
                      When unchecked, exit using Escape or the top-right Exit Screensaver button.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div
              id="store-settings"
              className="bg-white/92 backdrop-blur-xs border border-[#D8E4DA] rounded-xl p-6 space-y-5"
            >
              <div>
                <h3 className="font-display text-lg font-bold text-[#112416]">
                  Store Branding &amp; Logo Background
                </h3>
                <p className="text-xs text-[#4A6852] mt-1">
                  Customize how the attached SIBS Mart logo appears as the app background and edit store text.
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#2A4732] mb-2">
                  Background Logo Layout
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'centered', label: 'Centered Logo' },
                      { id: 'tiled', label: 'Patterned' },
                      { id: 'framed', label: 'Subtle Corner' },
                    ] as { id: BackgroundMode; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdateSettings({ backgroundMode: mode.id })}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        settings.backgroundMode === mode.id
                          ? 'bg-[#0B4A1E] text-white border-[#0B4A1E]'
                          : 'bg-white text-[#35533E] border-[#C9D9CB] hover:border-[#0B4A1E]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="bg-opacity" className="font-semibold text-[#2A4732]">
                    Logo Background Visibility
                  </label>
                  <span className="font-mono tabular-nums text-[#3D5B45]">
                    {Math.round(settings.backgroundOpacity * 100)}%
                  </span>
                </div>
                <input
                  id="bg-opacity"
                  type="range"
                  min={0.05}
                  max={0.35}
                  step={0.01}
                  value={settings.backgroundOpacity}
                  onChange={(e) =>
                    onUpdateSettings({ backgroundOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-[#0B4A1E] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="store-title"
                    className="block text-xs font-semibold text-[#2A4732] mb-1"
                  >
                    Store Name
                  </label>
                  <input
                    id="store-title"
                    type="text"
                    value={settings.storeTitle}
                    onChange={(e) => onUpdateSettings({ storeTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="store-tagline"
                    className="block text-xs font-semibold text-[#2A4732] mb-1"
                  >
                    Store Tagline
                  </label>
                  <input
                    id="store-tagline"
                    type="text"
                    value={settings.storeTagline}
                    onChange={(e) => onUpdateSettings({ storeTagline: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="store-banner-note"
                  className="block text-xs font-semibold text-[#2A4732] mb-1"
                >
                  Footer Store Announcement
                </label>
                <input
                  id="store-banner-note"
                  type="text"
                  value={settings.runningBannerNote}
                  onChange={(e) => onUpdateSettings({ runningBannerNote: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
                />
              </div>

              <div className="pt-3 border-t border-[#E8EFE9] flex items-center justify-between gap-3">
                {confirmReset ? (
                  <div className="flex items-center justify-between w-full gap-3">
                    <span className="text-xs font-medium text-[#991B1B]">
                      Restore starter promotions and default settings?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="px-3 py-1.5 text-xs font-medium text-[#35533E] bg-[#F2F6F2] rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReset(false);
                          onResetDefaults();
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] rounded-md cursor-pointer"
                      >
                        Confirm Reset
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="text-xs text-[#4A6852]">
                      Need a clean slate?
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#35533E] hover:text-[#0B4A1E] border border-[#D4E2D6] rounded-lg hover:bg-[#F3F8F3] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore Starter Promos</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 bg-white/92 backdrop-blur-xs border border-[#D8E4DA] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-[#EEF5EF] text-[#0B4A1E] shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#112416]">
                  Multi-Device Sync Status
                </h3>
                <p className="text-xs font-medium text-[#2A4732] mt-0.5">{modeDescription}</p>
                <p className="text-xs text-[#4A6852] mt-1 font-mono tabular-nums">
                  {syncVersion !== null ? `Version v${syncVersion}` : 'No cloud version yet'} · Last
                  sync: {lastSyncedLabel}
                </p>
                {syncError && (
                  <p className="text-xs font-medium text-[#991B1B] mt-1">{syncError}</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-[#0B4A1E] bg-[#EEF5EF] hover:bg-[#DFECE1] border border-[#C7D8C9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
