import React, { useEffect, useState } from 'react';
import { LiveScoreboardLogos } from './LiveScoreboardLogos';
import { HeroSlide } from './slides/HeroSlide';
import { TVScaleWrapper } from './TVScaleWrapper';
import { ProgressBar } from './ProgressBar';

export const TVLoop: React.FC = () => {
  const [page, setPage] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const duration = page === 0 ? 5000 : 50000;
    setElapsedMs(0);
    const timer = window.setTimeout(() => setPage((current) => (current + 1) % 2), duration);
    return () => window.clearTimeout(timer);
  }, [page]);

  useEffect(() => {
    const duration = page === 0 ? 5000 : 50000;
    const timer = window.setInterval(() => setElapsedMs((value) => Math.min(duration, value + 50)), 50);
    return () => window.clearInterval(timer);
  }, [page]);

  const screen = page === 1 ? <LiveScoreboardLogos /> : <HeroSlide />;
  const duration = page === 0 ? 5000 : 50000;
  return <TVScaleWrapper isInteractive={false}><div className="relative h-full w-full"><div className="h-full w-full">{screen}</div><div className="absolute bottom-0 left-0 right-0"><ProgressBar progressRatio={elapsedMs / duration} /></div></div></TVScaleWrapper>;
};
