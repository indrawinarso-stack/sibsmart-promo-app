import React, { useEffect, useRef, useState } from 'react';
import { ImageOff, Play } from 'lucide-react';
import { PromoItem, STORE_LOGO_PATH } from '../types/promo';

interface PromoVisualRendererProps {
  promo: PromoItem;
  resolvedUrl?: string;
  isPlaying?: boolean;
  muted?: boolean;
  isScreensaver?: boolean;
  onVideoEnded?: () => void;
  onVideoDurationKnown?: (durationSec: number) => void;
}

export const PromoVisualRenderer: React.FC<PromoVisualRendererProps> = ({
  promo,
  resolvedUrl,
  isPlaying = true,
  muted = true,
  isScreensaver = false,
  onVideoEnded,
  onVideoDurationKnown,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    setMediaError(false);
  }, [promo.id, resolvedUrl, promo.mediaUrl]);

  const effectiveUrl =
    promo.sourceKind === 'uploaded'
      ? promo.mediaUrl || resolvedUrl
      : promo.sourceKind === 'url'
      ? promo.mediaUrl
      : undefined;

  useEffect(() => {
    const el = videoRef.current;
    if (!el || promo.type !== 'video') return;
    el.muted = muted;
    if (isPlaying) {
      el.play().catch(() => {
        // Browser autoplay policy fallback: keep muted and try again
        el.muted = true;
        el.play().catch(() => {});
      });
    } else {
      el.pause();
    }
  }, [isPlaying, muted, promo.id, promo.type, effectiveUrl]);

  if (promo.sourceKind === 'template') {
    const theme = promo.templateTheme ?? 'forest';
    const isForest = theme === 'forest';
    const isLime = theme === 'lime';

    return (
      <div
        className={`relative w-full h-full overflow-hidden flex flex-col justify-between p-6 sm:p-10 md:p-14 select-none ${
          isForest
            ? 'bg-gradient-to-br from-[#073616] via-[#0B4A1E] to-[#12682B] text-white'
            : isLime
            ? 'bg-gradient-to-br from-[#EDF7E5] via-[#F7FBF3] to-[#E2F3D2] text-[#0E2E17]'
            : 'bg-gradient-to-br from-[#FFFFFF] via-[#F6FAF6] to-[#EAF3EB] text-[#0E2E17]'
        }`}
      >
        <div
          aria-hidden="true"
          className={`absolute -right-12 -bottom-12 w-72 h-72 sm:w-96 sm:h-96 rounded-full opacity-15 pointer-events-none ${
            isForest ? 'bg-[#62BC17]' : 'bg-[#0B4A1E]'
          }`}
        />
        <div
          aria-hidden="true"
          className={`absolute right-8 top-8 w-40 h-40 sm:w-64 sm:h-64 rounded-full opacity-10 pointer-events-none ${
            isForest ? 'bg-white' : 'bg-[#5CB811]'
          }`}
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="bg-white/95 rounded-xl px-3.5 py-2 shadow-sm border border-black/5 inline-flex items-center">
            <img
              src={STORE_LOGO_PATH}
              alt="SIBS Mart"
              referrerPolicy="no-referrer"
              className="h-7 sm:h-9 w-auto object-contain"
            />
          </div>
          {promo.offerLabel && (
            <span
              className={`font-display font-bold tracking-tight ${
                isScreensaver ? 'text-lg sm:text-2xl' : 'text-sm sm:text-base'
              } ${isForest ? 'text-[#A3F063]' : 'text-[#0B4A1E]'}`}
            >
              {promo.offerLabel}
            </span>
          )}
        </div>

        <div className="relative z-10 max-w-3xl my-auto py-4">
          <h2
            className={`font-display font-bold tracking-tight leading-[1.12] [text-wrap:balance] ${
              isScreensaver
                ? 'text-3xl sm:text-5xl md:text-6xl'
                : 'text-xl sm:text-3xl md:text-4xl'
            }`}
          >
            {promo.title}
          </h2>
          {promo.subtitle && (
            <p
              className={`mt-3 sm:mt-4 leading-relaxed max-w-2xl ${
                isScreensaver ? 'text-base sm:text-xl' : 'text-sm sm:text-base'
              } ${isForest ? 'text-emerald-50/90' : 'text-[#284730]'}`}
            >
              {promo.subtitle}
            </p>
          )}
        </div>

        <div
          className={`relative z-10 flex flex-wrap items-center justify-between gap-3 pt-4 border-t ${
            isForest
              ? 'border-white/15 text-emerald-100/85'
              : 'border-[#0B4A1E]/15 text-[#36593F]'
          } text-xs sm:text-sm`}
        >
          <span>SIBS Mart · Berkah, Hemat, Bersahabat</span>
          {promo.validUntil && <span>{promo.validUntil}</span>}
        </div>
      </div>
    );
  }

  if (!effectiveUrl || mediaError) {
    return (
      <div className="relative w-full h-full bg-[#112216] text-white flex flex-col items-center justify-center p-8 text-center">
        <ImageOff className="w-10 h-10 text-emerald-300/70 mb-3" />
        <p className="font-display font-semibold text-base sm:text-lg">
          {promo.title || 'Promotional Media'}
        </p>
        <p className="text-xs sm:text-sm text-emerald-100/70 mt-1 max-w-md">
          {promo.sourceKind === 'uploaded'
            ? promo.mediaUrl
              ? 'Unable to load uploaded media from storage. Check your connection or re-upload this file.'
              : 'Stored only in the original browser. Sync local media to Cloud from that browser to play on all devices.'
            : 'Unable to load the specified media URL. Edit this slide to update the source.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#09150D] overflow-hidden flex items-center justify-center">
      {promo.type === 'video' ? (
        <video
          key={`${promo.id}-${effectiveUrl}`}
          ref={videoRef}
          src={effectiveUrl}
          playsInline
          autoPlay={isPlaying}
          muted={muted}
          loop={!promo.playFullVideo}
          onEnded={() => {
            if (promo.playFullVideo && onVideoEnded) {
              onVideoEnded();
            }
          }}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            if (vid.duration && Number.isFinite(vid.duration) && onVideoDurationKnown) {
              onVideoDurationKnown(Math.ceil(vid.duration));
            }
          }}
          onError={() => setMediaError(true)}
          className={`w-full h-full ${
            promo.fitMode === 'contain' ? 'object-contain' : 'object-cover'
          }`}
        />
      ) : (
        <img
          src={effectiveUrl}
          alt={promo.title || 'SIBS Mart Promotion'}
          referrerPolicy="no-referrer"
          onError={() => setMediaError(true)}
          className={`w-full h-full ${
            promo.fitMode === 'contain' ? 'object-contain' : 'object-cover'
          }`}
        />
      )}

      {!isPlaying && promo.type === 'video' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
          <div className="w-14 h-14 rounded-full bg-white/90 text-[#0B4A1E] flex items-center justify-center shadow-lg">
            <Play className="w-6 h-6 ml-0.5" />
          </div>
        </div>
      )}

      {promo.showOverlay && (promo.title || promo.subtitle || promo.offerLabel) && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 sm:p-8 pt-16 text-white pointer-events-none">
          <div className="max-w-3xl">
            {(promo.offerLabel || promo.validUntil) && (
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#9FE860] font-semibold mb-1.5">
                {promo.offerLabel && <span>{promo.offerLabel}</span>}
                {promo.offerLabel && promo.validUntil && (
                  <span aria-hidden="true" className="text-white/50">·</span>
                )}
                {promo.validUntil && (
                  <span className="text-white/80 font-normal">{promo.validUntil}</span>
                )}
              </div>
            )}
            {promo.title && (
              <h3
                className={`font-display font-bold tracking-tight leading-snug [text-wrap:balance] ${
                  isScreensaver ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'
                }`}
              >
                {promo.title}
              </h3>
            )}
            {promo.subtitle && (
              <p
                className={`mt-1.5 text-white/85 line-clamp-2 ${
                  isScreensaver ? 'text-sm sm:text-lg' : 'text-xs sm:text-sm'
                }`}
              >
                {promo.subtitle}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
