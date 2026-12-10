import React from 'react';
import { BookOpen, Cpu, Trophy, Zap } from 'lucide-react';
import type { GameMode } from '../types/circuit';

interface TitleOverlayProps {
  onStart: (mode: GameMode) => void;
  selectedMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  onStart,
  selectedMode,
  onSelectMode,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-12 pointer-events-none">
      {/* Subtle dark left vignette over calm negative space */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(7,11,20,0.92) 0%, rgba(7,11,20,0.72) 38%, rgba(7,11,20,0.12) 75%, rgba(7,11,20,0.28) 100%)',
        }}
      />

      {/* Top Left Brand Mark */}
      <div className="relative z-10 flex items-center gap-3 pointer-events-auto">
        <div className="flex items-center gap-2 text-xs font-mono-tech uppercase tracking-[0.22em] text-sky-400">
          <span className="inline-block w-2 h-2 rounded-full bg-sky-400" />
          3D ELECTRICAL SANDBOX
        </div>
      </div>

      {/* Main Hero Left Third */}
      <div className="relative z-10 max-w-xl my-auto pointer-events-auto">
        {/* Custom Inline SVG Title Lockup */}
        <svg
          viewBox="0 0 460 110"
          className="w-full max-w-[440px] h-auto mb-3 drop-shadow-[0_6px_24px_rgba(56,189,248,0.28)]"
          aria-label="E-CIRCUIT Logo"
        >
          {/* Circuit trace frame */}
          <path
            d="M12 55 H34 L46 25 H80 M12 72 H28 L42 92 H120"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="55" r="4" fill="#38bdf8" />
          <circle cx="12" cy="72" r="4" fill="#0ea5e9" />
          {/* Electric bolt emblem */}
          <polygon
            points="66,18 46,56 62,56 54,90 84,46 66,46"
            fill="#f59e0b"
            stroke="#fef3c7"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Display wordmark */}
          <text
            x="104"
            y="68"
            fill="#f8fafc"
            fontFamily="Space Grotesk, sans-serif"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3"
          >
            E-CIRCUIT
          </text>
          <path
            d="M106 82 H390 L405 67 H442"
            fill="none"
            stroke="#0284c7"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="445" cy="67" r="4.5" fill="#22c55e" />
        </svg>

        <p className="font-display text-xl md:text-2xl text-sky-200 font-medium tracking-tight mb-6">
          Build Anything. Power Everything.
        </p>

        {/* Mode Selector */}
        <div className="grid grid-cols-3 gap-2.5 mb-6 max-w-md">
          <button
            type="button"
            onClick={() => onSelectMode('free')}
            className={`px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
              selectedMode === 'free'
                ? 'bg-sky-500/20 border-sky-400 text-white'
                : 'bg-[#0b1220]/90 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Cpu className="w-4 h-4 text-sky-400 mb-1" />
            <div className="text-xs font-semibold">Free Build</div>
            <div className="text-[11px] text-slate-400">Unlimited parts</div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('challenge')}
            className={`px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
              selectedMode === 'challenge'
                ? 'bg-amber-500/20 border-amber-400 text-white'
                : 'bg-[#0b1220]/90 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Trophy className="w-4 h-4 text-amber-400 mb-1" />
            <div className="text-xs font-semibold">Challenges</div>
            <div className="text-[11px] text-slate-400">54 Lab Missions</div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('learn')}
            className={`px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
              selectedMode === 'learn'
                ? 'bg-emerald-500/20 border-emerald-400 text-white'
                : 'bg-[#0b1220]/90 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-400 mb-1" />
            <div className="text-xs font-semibold">Learn Lab</div>
            <div className="text-[11px] text-slate-400">3D Pin Guides</div>
          </button>
        </div>

        {/* Primary CTA */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={() => onStart(selectedMode)}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-slate-950 font-display font-bold text-base tracking-wide shadow-[0_0_24px_rgba(56,189,248,0.4)] transition cursor-pointer"
          >
            <Zap className="w-5 h-5 fill-current" />
            Enter 3D Workbench
          </button>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="relative z-10 text-xs font-mono-tech text-slate-400 tracking-wide">
        Drag to Orbit · Scroll to Zoom · Click Pins to Wire · R Rotate · Right-Click Delete · Enter to Start
      </div>
    </div>
  );
};
