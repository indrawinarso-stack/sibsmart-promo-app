import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX, X } from 'lucide-react';
import { PromoItem, ScreensaverSettings, STORE_LOGO_PATH } from '../types/promo';
import { PromoVisualRenderer } from './PromoVisualRenderer';

interface ScreensaverOverlayProps {
  isOpen: boolean;
  activePromos: PromoItem[];
  resolvedUrls: Record<string, string>;
  settings: ScreensaverSettings;
  startIndex: number;
  onExit: () => void;
}

export const ScreensaverOverlay: React.FC<ScreensaverOverlayProps> = ({
  isOpen,
  activePromos,
  resolvedUrls,
  settings,
  startIndex,
  onExit,
}) => {
  const [index, setIndex] = useState(startIndex);
  const [muted, setMuted] = useState(settings.muteVideos);
  const [now, setNow] = useState(() => new Date());
  const [controlsVisible, setControlsVisible] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setIndex(startIndex);
      setControlsVisible(true);
    }
  }, [isOpen, startIndex]);

  useEffect(() => {
    setMuted(settings.muteVideos);
  }, [settings.muteVideos]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
      } else if (e.key === 'ArrowRight' && activePromos.length > 1) {
        setIndex((prev) => (prev + 1) % activePromos.length);
      } else if (e.key === 'ArrowLeft' && activePromos.length > 1) {
        setIndex((prev) => (prev - 1 + activePromos.length) % activePromos.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activePromos.length, onExit]);

  useEffect(() => {
    if (!isOpen) return;
    let hideTimer: number | undefined;
    const bumpControls = () => {
      setControlsVisible(true);
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => setControlsVisible(false), 3200);
    };
    bumpControls();
    window.addEventListener('mousemove', bumpControls);
    window.addEventListener('touchstart', bumpControls);
    return () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      window.removeEventListener('mousemove', bumpControls);
      window.removeEventListener('touchstart', bumpControls);
    };
  }, [isOpen]);

  const safeIndex = activePromos.length > 0 ? index % activePromos.length : 0;
  const currentPromo = activePromos[safeIndex];

  useEffect(() => {
    if (!isOpen || !currentPromo || activePromos.length <= 1) return;
    if (currentPromo.type === 'video' && currentPromo.playFullVideo) {
      return;
    }
    const ms = Math.max(3, currentPromo.durationSec) * 1000;
    const timer = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % activePromos.length);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [isOpen, currentPromo, activePromos.length, safeIndex]);

  if (!isOpen) return null;

  const formattedTime = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleStageClick = () => {
    if (settings.exitOnAnyClick) {
      onExit();
    } else {
      setControlsVisible(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#07140B] select-none overflow-hidden"
      onClick={handleStageClick}
      role="region"
      aria-label="SIBS Mart Screensaver"
    >
      {currentPromo ? (
        <div className="w-full h-full">
          <PromoVisualRenderer
            promo={currentPromo}
            resolvedUrl={currentPromo.mediaId ? resolvedUrls[currentPromo.mediaId] : undefined}
            isPlaying
            muted={muted}
            isScreensaver
            onVideoEnded={() => {
              if (activePromos.length > 1) {
                setIndex((prev) => (prev + 1) % activePromos.length);
              }
            }}
          />
        </div>
      ) : (
        <div className="w-full h-full bg-[#F7FAF7] flex flex-col items-center justify-center p-8 text-center">
          <img
            src={STORE_LOGO_PATH}
            alt="SIBS Mart"
            referrerPolicy="no-referrer"
            className="w-full max-w-2xl h-auto object-contain mix-blend-multiply"
          />
          <p className="mt-6 font-display text-xl sm:text-2xl font-bold text-[#0B4A1E]">
            {settings.storeTagline}
          </p>
          {settings.runningBannerNote && (
            <p className="mt-2 text-sm sm:text-base text-[#35533E] max-w-xl">
              {settings.runningBannerNote}
            </p>
          )}
        </div>
      )}

      {settings.showClockAndBrand && currentPromo && (
        <div className="absolute top-5 left-5 sm:top-7 sm:left-7 z-20 flex items-center gap-3 bg-white/92 backdrop-blur-md rounded-xl px-3.5 py-2 shadow-md border border-black/10 pointer-events-none">
          <img
            src={STORE_LOGO_PATH}
            alt={settings.storeTitle}
            referrerPolicy="no-referrer"
            className="h-7 sm:h-8 w-auto object-contain"
          />
          <span aria-hidden="true" className="h-5 w-px bg-[#D4E2D6]" />
          <span className="font-mono tabular-nums text-sm sm:text-base font-semibold text-[#0B4A1E]">
            {formattedTime}
          </span>
        </div>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute top-5 right-5 sm:top-7 sm:right-7 z-30 flex items-center gap-2 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {activePromos.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setIndex((prev) => (prev - 1 + activePromos.length) % activePromos.length)
              }
              aria-label="Previous slide"
              className="p-2.5 min-h-[42px] min-w-[42px] rounded-lg bg-black/65 hover:bg-black/85 text-white border border-white/15 backdrop-blur-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev + 1) % activePromos.length)}
              aria-label="Next slide"
              className="p-2.5 min-h-[42px] min-w-[42px] rounded-lg bg-black/65 hover:bg-black/85 text-white border border-white/15 backdrop-blur-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {currentPromo?.type === 'video' && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute video' : 'Mute video'}
            className="p-2.5 min-h-[42px] min-w-[42px] rounded-lg bg-black/65 hover:bg-black/85 text-white border border-white/15 backdrop-blur-md transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        )}

        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-white/95 hover:bg-white text-[#0B4A1E] text-xs sm:text-sm font-semibold shadow-md transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Exit Screensaver</span>
        </button>
      </div>

      {activePromos.length > 1 && (
        <div
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-xs transition-opacity duration-200 pointer-events-none ${
            controlsVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {activePromos.map((item, idx) => (
            <span
              key={item.id}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIndex ? 'w-6 bg-[#7EE030]' : 'w-1.5 bg-white/45'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
