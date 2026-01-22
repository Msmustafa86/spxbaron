
import React from 'react';
import { TradePlan, SignalType } from '../types';
import { ArrowUpCircle, ArrowDownCircle, PauseCircle, AlertOctagon, Ban, XCircle, TrendingUp, TrendingDown, Crosshair, Radar, Eye, Clock, Zap, Brain, Cpu } from 'lucide-react';

interface Props {
  plan: TradePlan;
}

export const SignalHero: React.FC<Props> = ({ plan }) => {
  if (plan.veto) {
    return (
      <div className="relative w-full rounded-2xl p-6 border-2 border-slate-700 bg-slate-900/80 shadow-2xl overflow-hidden">
         <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-rose-500 to-transparent"></div>
         <div className="flex items-center gap-4">
            <div className="p-3 bg-rose-950/50 rounded-full text-rose-500">
                <Ban size={32} />
            </div>
            <div>
                <h2 className="text-rose-500 font-bold uppercase tracking-wider text-sm">SİNYAL VETO EDİLDİ</h2>
                <p className="text-slate-300 font-mono text-lg mt-1">{plan.vetoReason || "Risk koşulları uygun değil."}</p>
                {plan.analysisSource === 'LOCAL_ALGO' && (
                    <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1 mt-2">
                        <Cpu size={10} /> Local Guard
                    </span>
                )}
            </div>
         </div>
      </div>
    );
  }

  let bgColor = 'bg-slate-800';
  let textColor = 'text-slate-200';
  let borderColor = 'border-slate-700';
  let Icon = Radar; 
  let activePulse = '';
  
  // Early Signal Visuals
  let isEarlySignal = false;
  let leanText = '';
  let pendingText = '';

  if (plan.action === SignalType.BUY) {
    bgColor = 'bg-emerald-950'; 
    textColor = 'text-emerald-450';
    borderColor = 'border-emerald-450';
    Icon = ArrowUpCircle;
  } else if (plan.action === SignalType.SELL) {
    bgColor = 'bg-rose-950';
    textColor = 'text-rose-450';
    borderColor = 'border-rose-450';
    Icon = ArrowDownCircle;
  } else if (plan.action === SignalType.WAIT) {
      // FORCE VISUAL IF LEAN EXISTS
      if (plan.lean && plan.lean !== 'NEUTRAL') {
          isEarlySignal = true;
          leanText = plan.lean === 'BULLISH' ? 'PUSUDA: LONG (CALL)' : 'PUSUDA: SHORT (PUT)';
          pendingText = plan.pendingCondition || "Giriş fırsatı kollanıyor...";
          
          if (plan.lean === 'BULLISH') {
              bgColor = 'bg-emerald-950/20';
              textColor = 'text-emerald-400';
              borderColor = 'border-emerald-500/40';
              activePulse = 'animate-pulse text-emerald-500';
              Icon = Crosshair; // Hunting
          } else {
              bgColor = 'bg-rose-950/20';
              textColor = 'text-rose-400';
              borderColor = 'border-rose-500/40';
              activePulse = 'animate-pulse text-rose-500';
              Icon = Crosshair; // Hunting
          }
      } else {
          bgColor = 'bg-slate-900';
          textColor = 'text-sky-400';
          borderColor = 'border-sky-900';
          Icon = Radar;
          activePulse = 'animate-pulse';
      }
  }

  const fmt = (val?: number) => {
      if (!val) return '---';
      const parts = val.toFixed(2).split('.');
      return (
          <span>
              {parts[0]}<span className="text-sm opacity-60">.{parts[1]}</span>
          </span>
      );
  };

  return (
    <div className={`relative w-full rounded-2xl p-6 border-2 ${borderColor} ${bgColor} shadow-2xl transition-all duration-500 overflow-hidden`}>
      {/* Background Pulse Effect */}
      <div className={`absolute -top-10 -right-10 w-40 h-40 rounded-full blur-[60px] opacity-20 ${plan.action === SignalType.BUY ? 'bg-emerald-500' : plan.action === SignalType.SELL ? 'bg-rose-500' : isEarlySignal ? (plan.lean === 'BULLISH' ? 'bg-emerald-500' : 'bg-rose-500') : 'bg-sky-500'}`}></div>

      <div className="flex justify-between items-start relative z-10">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
             <h2 className="text-slate-400 text-[10px] font-bold uppercase tracking-widest flex items-center gap-1">
                 <Zap size={10} className={isEarlySignal ? 'text-yellow-400' : 'text-slate-500'} />
                 AI STRATEGY ENGINE
             </h2>
             {plan.setupType !== 'NONE' && (
                 <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-300 border border-slate-700">{plan.setupType}</span>
             )}
             {/* Source Badge */}
             {plan.analysisSource === 'GEMINI_AI' ? (
                 <span className="text-[10px] bg-indigo-900/50 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-500/30 flex items-center gap-1">
                     <Brain size={10} /> BARON
                 </span>
             ) : (
                 <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700 flex items-center gap-1">
                     <Cpu size={10} /> LOCAL
                 </span>
             )}
          </div>
          
          {/* Main Signal Display */}
          <div className={`font-black tracking-tighter flex items-center gap-3 ${textColor}`}>
            {isEarlySignal ? (
                <div className="flex items-center gap-4">
                    <div className={`p-2 rounded-full border border-current bg-slate-950/30 ${activePulse}`}>
                        <Icon size={36} strokeWidth={2} />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-3xl leading-none opacity-100 drop-shadow-lg">{leanText}</span>
                        <div className="flex items-center gap-2 mt-1">
                             <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></span>
                             <span className="text-[11px] font-mono opacity-80 font-bold tracking-wide uppercase">
                                Tetik Bekleniyor
                             </span>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex items-center gap-3 text-5xl">
                    {plan.action === SignalType.WAIT ? 'TARANIYOR...' : plan.action}
                    <Icon size={48} strokeWidth={1.5} className={activePulse} />
                </div>
            )}
          </div>

          {/* Pending Trigger Condition (For Early Signal) */}
          {isEarlySignal && pendingText && (
             <div className="mt-4 flex items-center gap-3 bg-slate-900/60 w-fit px-4 py-2.5 rounded-lg border border-slate-700/50 shadow-inner backdrop-blur-sm">
                 <Clock size={16} className={plan.lean === 'BULLISH' ? 'text-emerald-400' : 'text-rose-400'} />
                 <div>
                     <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide leading-none mb-0.5">KRİTİK ŞART</div>
                     <div className="text-xs font-mono text-white font-medium">{pendingText}</div>
                 </div>
             </div>
          )}

          {/* Reasoning */}
          <p className="mt-4 text-sm text-slate-300 font-medium border-l-2 border-slate-600 pl-3 italic leading-relaxed max-w-md">
            "{plan.reasoning}"
          </p>
        </div>

        {/* Targets (Only show if trade is active OR early signal has hypothetical targets) */}
        <div className="text-right hidden sm:block pl-4 min-w-[120px]">
          <div className="text-[10px] text-slate-400 uppercase tracking-widest mb-1 flex items-center justify-end gap-1">
              <Crosshair size={10} /> Hedef (Target)
          </div>
          <div className="text-2xl font-mono font-bold text-white">{fmt(plan.target)}</div>
          
          <div className="text-[10px] text-slate-400 mt-3 mb-1 uppercase tracking-widest flex items-center justify-end gap-1">
              <AlertOctagon size={10} /> Stop Loss
          </div>
          <div className="text-2xl font-mono font-bold text-slate-300">{fmt(plan.stopLoss)}</div>
        </div>
      </div>
    </div>
  );
};
