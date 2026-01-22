
import React from 'react';
import { BrainAnalysis } from '../types';
import { Brain, Zap, BatteryWarning, Clock, AlertTriangle, ShieldCheck } from 'lucide-react';

interface Props {
  brain: BrainAnalysis;
}

export const BrainMonitor: React.FC<Props> = ({ brain }) => {
  const { state, intent, timeFactor, fatigue, psychology } = brain;

  // Colors & Icons based on State
  let stateColor = 'text-emerald-400';
  let stateBg = 'bg-emerald-500/10 border-emerald-500/30';
  let StateIcon = Brain;

  if (state === 'FATIGUED') {
      stateColor = 'text-rose-400';
      stateBg = 'bg-rose-500/10 border-rose-500/30';
      StateIcon = BatteryWarning;
  } else if (state === 'CAUTIOUS') {
      stateColor = 'text-yellow-400';
      stateBg = 'bg-yellow-500/10 border-yellow-500/30';
      StateIcon = ShieldCheck;
  } else if (state === 'WAITING') {
      stateColor = 'text-slate-400';
      stateBg = 'bg-slate-700/30 border-slate-700';
      StateIcon = Clock;
  }

  return (
    <div className={`w-full rounded-xl border p-4 mb-4 ${stateBg} animate-in fade-in duration-500`}>
      <div className="flex items-start justify-between">
        
        {/* Left: Main State */}
        <div className="flex items-center gap-3">
            <div className={`p-3 rounded-full bg-slate-900 border border-slate-700 ${stateColor}`}>
                <StateIcon size={24} className={state === 'FOCUSED' ? 'animate-pulse' : ''} />
            </div>
            <div>
                <h3 className={`text-sm font-black uppercase tracking-widest ${stateColor}`}>
                    {state === 'FOCUSED' ? 'BARON: ODAKLANMIŞ' : 
                     state === 'FATIGUED' ? 'BARON: YORGUN (MOLA)' : 
                     state === 'CAUTIOUS' ? 'BARON: TEMKİNLİ' : 'BARON: BEKLEMEDE'}
                </h3>
                <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700 font-mono">
                        {timeFactor.message}
                    </span>
                    {intent === 'TRAP_LIKELY' && (
                        <span className="text-[10px] bg-rose-950 text-rose-400 px-1.5 py-0.5 rounded border border-rose-500/30 font-bold flex items-center gap-1">
                            <AlertTriangle size={8} /> TUZAK İHTİMALİ
                        </span>
                    )}
                </div>
            </div>
        </div>

        {/* Right: Risk Factor */}
        <div className="text-right hidden sm:block">
            <div className="text-[10px] text-slate-500 uppercase font-bold">RİSK AYARI</div>
            <div className={`font-mono text-xl font-bold ${psychology.riskAdjustment < 1 ? 'text-rose-400' : 'text-emerald-400'}`}>
                %{Math.round(psychology.riskAdjustment * 100)}
            </div>
        </div>
      </div>

      {/* Psychology Tip (Silent Teacher) */}
      <div className="mt-3 pt-3 border-t border-slate-700/50">
          <p className="text-xs text-slate-300 italic text-center opacity-80">
              "{psychology.tip}"
          </p>
      </div>
    </div>
  );
};
