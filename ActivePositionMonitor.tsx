
import React, { useEffect } from 'react';
import { ActivePosition, TradePlan } from '../types';
import { TrendingUp, TrendingDown, XCircle, Clock, ShieldAlert, BadgeCheck, Siren, Target, Crosshair, Zap } from 'lucide-react';

interface Props {
  position: ActivePosition;
  currentPrice: number;
  onClose: () => void;
  tradePlan: TradePlan | null;
}

export const ActivePositionMonitor: React.FC<Props> = ({ position, currentPrice, onClose, tradePlan }) => {
  // PnL Logic
  const priceDiff = currentPrice - position.entryPrice;
  const isCall = position.type === 'CALL';
  const points = isCall ? priceDiff : -priceDiff;
  const percentChange = (points / position.entryPrice) * 100; 
  const estimatedOptionRoi = percentChange * 25; // 0DTE Gamma proxy

  const isProfit = points > 0;
  const colorClass = isProfit ? 'text-emerald-400' : 'text-rose-400';
  const bgClass = isProfit ? 'bg-emerald-950/50 border-emerald-500/50' : 'bg-rose-950/50 border-rose-500/50';

  // AI Advice
  const management = tradePlan?.positionManagement;
  const execution = tradePlan?.execution;
  const suggestion = management?.suggestion || 'HOLD';
  const urgency = management?.urgency || 'LOW';

  // Alert Effect
  useEffect(() => {
    if (suggestion === 'CLOSE_NOW' && urgency === 'HIGH') {
        if (!window.speechSynthesis.speaking) {
            const utterance = new SpeechSynthesisUtterance("Kill Switch Devrede. Pozisyonu Kapat.");
            utterance.lang = 'tr-TR';
            window.speechSynthesis.speak(utterance);
        }
    }
  }, [suggestion, urgency]);

  // Visuals
  let adviceBg = 'bg-slate-800';
  let adviceIcon = <Clock size={18} />;
  let adviceTitle = "MONITORING...";
  
  if (suggestion === 'HOLD') {
      adviceBg = 'bg-emerald-500/10 border-emerald-500/30';
      adviceIcon = <BadgeCheck size={18} className="text-emerald-400" />;
      adviceTitle = "GÜVENLİ (HOLD)";
  } else if (suggestion === 'TRIM') {
      adviceBg = 'bg-yellow-500/10 border-yellow-500/30';
      adviceIcon = <ShieldAlert size={18} className="text-yellow-500" />;
      adviceTitle = "RİSK ARTTI (TRIM)";
  } else if (suggestion === 'CLOSE_NOW') {
      adviceBg = 'bg-rose-500/20 border-rose-500';
      adviceIcon = <Siren size={18} className="text-rose-500 animate-pulse" />;
      adviceTitle = "ACİL ÇIKIŞ (EXIT)";
  }

  return (
    <div className={`w-full rounded-2xl border-2 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-300 ${bgClass}`}>
      
      {/* Kill Switch Overlay */}
      {suggestion === 'CLOSE_NOW' && (
         <div className="absolute top-0 left-0 w-full h-1 bg-rose-500 animate-pulse z-50"></div>
      )}

      {/* Main PnL Section */}
      <div className="relative z-10 p-5 pb-2">
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-xs font-bold uppercase tracking-widest px-2 py-1 rounded bg-slate-900/50 ${position.type === 'CALL' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {position.type} AÇIK
              </span>
              {execution?.size && (
                  <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">
                      {execution.size}
                  </span>
              )}
            </div>
            <div className={`text-5xl font-black tracking-tighter ${colorClass}`}>
              {points > 0 ? '+' : ''}{points.toFixed(2)}
            </div>
            <div className="text-sm font-mono text-slate-400 mt-1">
              Est. ROI: <span className={colorClass}>{estimatedOptionRoi > 0 ? '+' : ''}{estimatedOptionRoi.toFixed(0)}%</span>
            </div>
          </div>
          
          <div className="text-right space-y-2">
             <div className="bg-slate-900/40 p-2 rounded-lg border border-white/5">
                <div className="text-[10px] text-slate-500 uppercase flex items-center justify-end gap-1">
                    <Crosshair size={10} /> TP1 (Konservatif)
                </div>
                <div className="font-mono text-emerald-400 font-bold">{execution?.tp1?.toFixed(2) || '---'}</div>
             </div>
             <div className="bg-slate-900/40 p-2 rounded-lg border border-white/5">
                <div className="text-[10px] text-slate-500 uppercase flex items-center justify-end gap-1">
                    <Zap size={10} /> TP2 (Runner)
                </div>
                <div className="font-mono text-emerald-300 font-bold">{execution?.tp2?.toFixed(2) || '---'}</div>
             </div>
          </div>
        </div>
      </div>

      {/* Layer 7 Advice & Logic */}
      <div className="px-5 py-2">
         <div className={`rounded-xl border p-3 flex items-start gap-3 transition-colors ${adviceBg}`}>
             <div className="mt-1">{adviceIcon}</div>
             <div className="flex-1">
                 <div className="flex justify-between items-center mb-1">
                     <h4 className={`text-xs font-black uppercase tracking-widest ${suggestion === 'CLOSE_NOW' ? 'text-rose-400' : suggestion === 'TRIM' ? 'text-yellow-400' : 'text-emerald-400'}`}>
                         {adviceTitle}
                     </h4>
                     {management?.dynamicStop && (
                         <span className="text-[10px] font-mono text-slate-400 bg-slate-900/50 px-1.5 rounded">
                             Trail Stop: {management.dynamicStop.toFixed(2)}
                         </span>
                     )}
                 </div>
                 <p className="text-sm text-slate-300 font-medium leading-tight">
                     {management?.message || "Execution Manager analiz ediyor..."}
                 </p>
                 {execution?.killSwitchCondition && (
                    <div className="mt-2 text-[10px] text-rose-400/80 font-mono border-t border-rose-500/20 pt-1">
                        KILL SWITCH: {execution.killSwitchCondition}
                    </div>
                 )}
             </div>
         </div>
      </div>

      {/* Action Bar */}
      <div className="p-5 pt-2 flex gap-3 relative z-10">
        <button 
          onClick={onClose}
          className={`flex-1 font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95 ${suggestion === 'CLOSE_NOW' ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-900/50 animate-bounce' : 'bg-slate-100 hover:bg-white text-slate-900 shadow-white/10'}`}
        >
          <XCircle size={20} />
          POZİSYONU KAPAT
        </button>
      </div>
    </div>
  );
};
