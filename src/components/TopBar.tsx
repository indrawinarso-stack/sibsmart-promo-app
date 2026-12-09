import React from 'react';
import { MonitorPlay } from 'lucide-react';

interface TopBarProps {
  storeTitle: string;
  onStartScreensaver: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  storeTitle,
  onStartScreensaver,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/88 backdrop-blur-md border-b border-[#DCE6DD]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#showcase"
          className="font-display text-lg font-extrabold tracking-tight text-[#0B4A1E] whitespace-nowrap shrink-0"
        >
          {storeTitle || 'SIBS Mart'}
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#35533E]"
        >
          <a
            href="#showcase"
            className="hover:text-[#0B4A1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Showcase
          </a>
          <a
            href="#promotions"
            className="hover:text-[#0B4A1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Promotions
          </a>
          <a
            href="#screensaver-setup"
            className="hover:text-[#0B4A1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Screensaver
          </a>
          <a
            href="#store-settings"
            className="hover:text-[#0B4A1E] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Settings
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onStartScreensaver}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#0B4A1E] hover:bg-[#083816] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4A1E] cursor-pointer"
          >
            <MonitorPlay className="w-4 h-4 shrink-0" />
            <span>Start Screensaver</span>
          </button>
        </div>
      </div>
    </header>
  );
};
