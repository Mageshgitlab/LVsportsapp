import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Check } from 'lucide-react';
import { LiveScoreboardLogos } from '../tv/LiveScoreboardLogos';
import { exportScoreboardPng } from '../../utils/exportScoreboard';

interface DownloadScoreboardButtonProps {
  className?: string;
  label?: string;
}

export const DownloadScoreboardButton: React.FC<DownloadScoreboardButtonProps> = ({
  className = '',
  label = 'Download as Image',
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'done' | 'error'>('idle');
  const posterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isExporting || !posterRef.current) return;

    let cancelled = false;
    const runExport = async () => {
      try {
        await exportScoreboardPng(posterRef.current!);
        if (!cancelled) {
          setStatus('done');
          window.setTimeout(() => setStatus('idle'), 3000);
        }
      } catch (err) {
        console.error('Scoreboard image export failed:', err);
        if (!cancelled) {
          setStatus('error');
          window.setTimeout(() => setStatus('idle'), 4000);
        }
      } finally {
        if (!cancelled) {
          setIsExporting(false);
        }
      }
    };

    runExport();

    return () => {
      cancelled = true;
    };
  }, [isExporting]);

  const handleClick = () => {
    if (isExporting) return;
    setStatus('idle');
    setIsExporting(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={isExporting}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 text-sm font-black uppercase tracking-wide text-slate-950 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-wait ${className}`}
        title="Download 1920x1080 TV scoreboard poster as PNG"
      >
        {isExporting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Preparing PNG...</span>
          </>
        ) : status === 'done' ? (
          <>
            <Check className="w-4 h-4 shrink-0" />
            <span>Image Downloaded</span>
          </>
        ) : status === 'error' ? (
          <>
            <Download className="w-4 h-4 shrink-0" />
            <span>Retry Download</span>
          </>
        ) : (
          <>
            <Download className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </>
        )}
      </button>

      {isExporting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: '-10000px',
              top: '0px',
              width: '1920px',
              height: '1080px',
              overflow: 'hidden',
              pointerEvents: 'none',
              zIndex: -1,
            }}
          >
            <div ref={posterRef} className="w-[1920px] h-[1080px]">
              <LiveScoreboardLogos />
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
