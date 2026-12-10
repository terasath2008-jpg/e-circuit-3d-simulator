import React, { useState } from 'react';
import { Award, CheckCircle2, Trophy, X } from 'lucide-react';
import { CHALLENGES } from '../simulation/challenges';
import { calculateEngineerRank } from '../utils/circuitStorage';
import type { ChallengeDefinition } from '../types/circuit';

interface ChallengeModalProps {
  isOpen: boolean;
  activeChallengeId: number;
  completedIds: number[];
  onSelectChallenge: (c: ChallengeDefinition) => void;
  onClose: () => void;
}

type TierFilter = 'All' | ChallengeDefinition['tier'];

const TIER_FILTERS: TierFilter[] = [
  'All',
  'Fundamentals',
  'Switching & Control',
  'Sensors & Passives',
  'Heavy Industrial',
  'Master Lab',
];

export const ChallengeModal: React.FC<ChallengeModalProps> = ({
  isOpen,
  activeChallengeId,
  completedIds,
  onSelectChallenge,
  onClose,
}) => {
  const [activeTier, setActiveTier] = useState<TierFilter>('All');

  if (!isOpen) return null;

  const filtered =
    activeTier === 'All'
      ? [...CHALLENGES].sort((a, b) => a.id - b.id)
      : CHALLENGES.filter((c) => c.tier === activeTier);

  const rankInfo = calculateEngineerRank(completedIds.length);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Challenge Levels"
        className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl border border-sky-500/40 bg-[#090e1a] shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="font-display font-bold text-base text-white">
                Engineering Challenges ({completedIds.length}/{CHALLENGES.length} Completed)
              </h2>
              <div className="flex items-center gap-2 text-[11px] font-mono-tech text-amber-300 mt-0.5">
                <Award className="w-3.5 h-3.5" />
                <span>{rankInfo.rank}</span>
                <span className="text-slate-600">|</span>
                <span className="text-emerald-300">{rankInfo.xp} XP</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 px-4 py-2.5 border-b border-slate-800 bg-slate-950/60">
          {TIER_FILTERS.map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setActiveTier(tier)}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition ${
                activeTier === tier
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {tier === 'All' ? `All Levels (${CHALLENGES.length})` : tier}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto lab-scroll p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filtered.map((ch) => {
            const done = completedIds.includes(ch.id);
            const isCurrent = ch.id === activeChallengeId;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  onSelectChallenge(ch);
                  onClose();
                }}
                className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                  isCurrent
                    ? 'bg-sky-500/20 border-sky-400'
                    : done
                      ? 'bg-emerald-950/30 border-emerald-500/40 hover:border-emerald-400'
                      : 'bg-slate-900/80 border-slate-800 hover:border-sky-500/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-mono-tech text-sky-400 font-semibold">
                    LEVEL #{ch.id} · {ch.tier}
                  </span>
                  {done ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech text-emerald-300">
                      +100 XP
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono-tech text-slate-500">+100 XP</span>
                  )}
                </div>
                <div className="font-display font-bold text-sm text-white">
                  {ch.title}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                  {ch.goalSummary}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
