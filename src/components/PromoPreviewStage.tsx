import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MonitorPlay,
  Pause,
  Pencil,
  Play,
  Plus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PromoItem, ScreensaverSettings } from '../types/promo';
import { PromoVisualRenderer } from './PromoVisualRenderer';

interface PromoPreviewStageProps {
  activePromos: PromoItem[];
  currentIndex: number;
  resolvedUrls: Record<string, string>;
  isPlaying: boolean;
  muted: boolean;
  secondsRemaining: number | null;
  idleSecondsLeft: number | null;
  settings: ScreensaverSettings;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectIndex: (idx: number) => void;
  onEditPromo: (promo: PromoItem) => void;
  onAddPromo: (type: 'video' | 'image') => void;
  onLaunchScreensaver: () => void;
}

export const PromoPreviewStage: React.FC<PromoPreviewStageProps> = ({
  activePromos,
  currentIndex,
  resolvedUrls,
  isPlaying,
  muted,
  secondsRemaining,
  idleSecondsLeft,
  settings,
  onTogglePlay,
  onToggleMute,
  onPrev,
  onNext,
  onSelectIndex,
  onEditPromo,
  onAddPromo,
  onLaunchScreensaver,
}) => {
  const safeIndex = activePromos.length > 0 ? currentIndex % activePromos.length : 0;
  const currentPromo = activePromos[safeIndex];

  return (
    <section id="showcase" className="pt-8 pb-10">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#3B5E44] tracking-wide mb-2">
              {settings.storeTitle} · {settings.storeTagline}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-[#0E2414] leading-[1.12] [text-wrap:balance]">
              Store Promotion Showcase &amp; Screensaver
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[#36533D] leading-relaxed max-w-xl">
              Insert promotional videos or images, edit offers anytime, and switch into full-screen store screensaver mode.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onAddPromo('video')}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-sm font-semibold text-[#0B4A1E] bg-white border border-[#C7D8C9] hover:border-[#0B4A1E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Insert Video</span>
            </button>
            <button
              type="button"
              onClick={() => onAddPromo('image')}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-sm font-semibold text-[#0B4A1E] bg-white border border-[#C7D8C9] hover:border-[#0B4A1E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Insert Image</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#D8E4DA] rounded-2xl overflow-hidden shadow-sm">
          <div className="relative aspect-video w-full bg-[#09150D]">
            {currentPromo ? (
              <PromoVisualRenderer
                promo={currentPromo}
                resolvedUrl={currentPromo.mediaId ? resolvedUrls[currentPromo.mediaId] : undefined}
                isPlaying={isPlaying}
                muted={muted}
                onVideoEnded={onNext}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-white">
                <p className="font-display text-xl font-bold">No Active Promotions</p>
                <p className="text-sm text-emerald-100/75 mt-2 max-w-md">
                  Insert a promotional video or image, or enable an existing item in the playlist below to preview it here.
                </p>
                <div className="flex items-center gap-3 mt-5">
                  <button
                    type="button"
                    onClick={() => onAddPromo('video')}
                    className="px-4 py-2 text-sm font-semibold bg-[#5CB811] text-[#072610] rounded-lg hover:bg-[#69CA19] transition-colors cursor-pointer"
                  >
                    Insert Video
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddPromo('image')}
                    className="px-4 py-2 text-sm font-semibold bg-white/10 text-white border border-white/25 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    Insert Image
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 sm:px-6 sm:py-4 bg-white border-t border-[#E5EEE6] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              {currentPromo ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6852] font-mono tabular-nums">
                    <span>
                      Slide {safeIndex + 1} / {activePromos.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{currentPromo.type === 'video' ? 'Video' : 'Image'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {currentPromo.type === 'video' && currentPromo.playFullVideo
                        ? 'Full video'
                        : `${secondsRemaining ?? currentPromo.durationSec}s`}
                    </span>
                    {idleSecondsLeft !== null && settings.idleTimeoutSec > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Auto screensaver in {idleSecondsLeft}s</span>
                      </>
                    )}
                  </div>
                  <p className="font-display font-semibold text-base text-[#112416] truncate mt-0.5">
                    {currentPromo.title}
                  </p>
                </>
              ) : (
                <p className="text-sm text-[#4A6852]">
                  Add or activate a promotion below to begin playback.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onPrev}
                disabled={activePromos.length <= 1}
                aria-label="Previous promotion"
                className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#D4E2D6] text-[#1D3B25] hover:bg-[#F3F8F3] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                disabled={!currentPromo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#D4E2D6] text-sm font-medium text-[#1D3B25] hover:bg-[#F3F8F3] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={activePromos.length <= 1}
                aria-label="Next promotion"
                className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#D4E2D6] text-[#1D3B25] hover:bg-[#F3F8F3] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {currentPromo?.type === 'video' && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={muted ? 'Unmute video' : 'Mute video'}
                  className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#D4E2D6] text-[#1D3B25] hover:bg-[#F3F8F3] transition-colors cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

              {currentPromo && (
                <button
                  type="button"
                  onClick={() => onEditPromo(currentPromo)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#D4E2D6] text-sm font-medium text-[#1D3B25] hover:bg-[#F3F8F3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Slide</span>
                </button>
              )}

              <button
                type="button"
                onClick={onLaunchScreensaver}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#5CB811] hover:bg-[#51A50E] text-[#08240E] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MonitorPlay className="w-4 h-4" />
                <span>Full Screensaver</span>
              </button>
            </div>
          </div>

          {activePromos.length > 1 && (
            <div className="px-4 sm:px-6 pb-3 flex items-center gap-1.5 bg-white">
              {activePromos.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Show slide ${idx + 1}: ${item.title}`}
                  onClick={() => onSelectIndex(idx)}
                  className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                    idx === safeIndex ? 'bg-[#0B4A1E]' : 'bg-[#E2ECE3] hover:bg-[#C6DAC9]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
