import React, { useState } from 'react';
import { Monitor, SlidersHorizontal } from 'lucide-react';
import { LiveScoreboardLogos } from './LiveScoreboardLogos';
import { HeroSlide } from './slides/HeroSlide';
import { TVScaleWrapper } from './TVScaleWrapper';
import { DownloadScoreboardButton } from '../common/DownloadScoreboardButton';

export const TVLoop: React.FC = () => {
  const [view, setView] = useState<'scoreboard' | 'hero'>('scoreboard');

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#05070F]">
      <TVScaleWrapper isInteractive={true}>
        <div className="w-[1920px] h-[1080px] overflow-hidden">
          {view === 'scoreboard' ? <LiveScoreboardLogos /> : <HeroSlide />}
        </div>
      </TVScaleWrapper>

      {/* External Floating Controls (Outside the 1920x1080 TV Poster Canvas) */}
      <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-white/15 bg-[#081022]/90 px-3 py-2 backdrop-blur-md shadow-2xl">
        <DownloadScoreboardButton />

        <button
          type="button"
          onClick={() => setView((prev) => (prev === 'scoreboard' ? 'hero' : 'scoreboard'))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-bold uppercase tracking-wide text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Monitor className="w-3.5 h-3.5 shrink-0" />
          <span>{view === 'scoreboard' ? 'Welcome Screen' : 'Scoreboard'}</span>
        </button>

        <a
          href="#/admin"
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-2 text-xs font-black uppercase tracking-wide text-slate-950 whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>Admin</span>
        </a>
      </div>
    </div>
  );
};
