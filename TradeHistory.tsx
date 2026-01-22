
import React, { useEffect, useState } from 'react';
import { getTrades } from '../services/db';
import { TradeRecord } from '../types';
import { Clock, TrendingUp, TrendingDown, Brain, BarChart2 } from 'lucide-react';

export const TradeHistory: React.FC = () => {
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTrades();
  }, []);

  const loadTrades = async () => {
    try {
      const data = await getTrades();
      setTrades(data);
    } catch (error) {
      console.error("Failed to load history", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-4 text-center text-slate-500 text-xs font-mono">Loading History...</div>;
  if (trades.length === 0) return <div className="p-8 text-center text-slate-600 text-sm">Henüz kayıtlı işlem yok patron.</div>;

  return (
    <div className="w-full space-y-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <h3 className="text-xs font-bold text-slate-500 uppercase px-1 mb-2">İşlem Defteri (Local DB)</h3>
      
      {trades.map((trade) => (
        <div key={trade.id} className="bg-slate-900/50 border border-slate-800 rounded-lg p-4 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
                <div className={`p-2 rounded-full ${trade.type === 'CALL' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                {trade.type === 'CALL' ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
                </div>
                <div>
                <div className="flex items-center gap-2">
                    <span className={`font-black tracking-tight ${trade.type === 'CALL' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {trade.type}
                    </span>
                    <span className="text-xs text-slate-500 font-mono bg-slate-800 px-1.5 py-0.5 rounded">
                    {trade.status}
                    </span>
                    {trade.holdingDurationMinutes ? (
                        <span className="text-[10px] text-slate-600 font-mono">
                            {trade.holdingDurationMinutes}m
                        </span>
                    ) : null}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-1">
                    <Clock size={10} />
                    {new Date(trade.timestamp).toLocaleString('tr-TR')}
                    {trade.marketRegime && <span className="text-slate-600 px-1">|</span>}
                    <span className="text-slate-400">{trade.marketRegime}</span>
                </div>
                </div>
            </div>

            <div className="text-right">
                <div className="text-xs text-slate-500 uppercase">PnL</div>
                <div className={`font-mono font-bold text-lg ${!trade.pnl ? 'text-slate-400' : trade.pnl > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {trade.pnl ? (trade.pnl > 0 ? `+${trade.pnl}` : trade.pnl) : '---'}
                </div>
            </div>
          </div>

          {/* ADVANCED STATS ROW */}
          {(trade.mfe !== undefined && trade.mae !== undefined) && (
              <div className="grid grid-cols-3 gap-2 py-2 border-t border-b border-slate-800/50 my-2">
                  <div className="text-center">
                      <div className="text-[9px] text-emerald-500/70 font-bold uppercase">MFE (Max Kar)</div>
                      <div className="text-xs font-mono text-emerald-400">+{trade.mfe}</div>
                  </div>
                  <div className="text-center border-l border-r border-slate-800">
                      <div className="text-[9px] text-indigo-400/70 font-bold uppercase">Kalite Puanı</div>
                      <div className="text-xs font-mono text-indigo-400 font-bold">{trade.entryEfficiency ? `${trade.entryEfficiency}/100` : 'N/A'}</div>
                  </div>
                  <div className="text-center">
                      <div className="text-[9px] text-rose-500/70 font-bold uppercase">MAE (Max Zarar)</div>
                      <div className="text-xs font-mono text-rose-400">-{trade.mae}</div>
                  </div>
              </div>
          )}
          
          {/* AI Lesson (Review) */}
          {trade.lesson && (
              <div className="mt-2 flex items-start gap-2">
                  <div className="mt-0.5"><Brain size={12} className="text-indigo-400" /></div>
                  <div className="flex-1">
                      <div className="text-[10px] text-indigo-400 uppercase font-bold mb-0.5">SİSTEMİN ÇIKARDIĞI DERS:</div>
                      <p className="text-xs text-slate-300 italic leading-relaxed">"{trade.lesson}"</p>
                  </div>
              </div>
          )}

        </div>
      ))}
    </div>
  );
};
