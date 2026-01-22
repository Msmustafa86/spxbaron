
import React from 'react';
import { ResponsiveContainer, ComposedChart, Area, Line, YAxis, XAxis, Tooltip, ReferenceLine } from 'recharts';
import { MarketData, TradePlan, SignalType, ChartSettings } from '../types';

interface Props {
  data: MarketData[];
  plan: TradePlan | null;
  settings: ChartSettings;
}

export const PriceChart: React.FC<Props> = ({ data, plan, settings }) => {
  if (!data || data.length === 0) {
    return (
      <div className="h-64 w-full flex items-center justify-center text-slate-600 border border-slate-800 rounded-lg bg-slate-900/50">
        Veri Bekleniyor...
      </div>
    );
  }

  // Flatten data for Recharts
  const chartData = data.map(d => ({
    timestamp: d.timestamp,
    price: d.price,
    vwap: d.indicators?.vwap || d.price,
    ema9: d.indicators?.ema9 || d.price,
    ema21: d.indicators?.ema21 || d.price,
    timeLabel: new Date(d.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  }));

  const currentPrice = chartData[chartData.length - 1].price;
  const currentData = data[data.length - 1]; // Latest snapshot for ORB levels

  // Calculate Domain logic (Smart Scaling)
  let minVal = Math.min(...chartData.map(d => d.price));
  let maxVal = Math.max(...chartData.map(d => d.price));

  // Only include Target/Stop in scale if they are REASONABLE (e.g. within 2% of price)
  if (plan && plan.action !== SignalType.WAIT) {
      const isTargetReasonable = plan.target && Math.abs(plan.target - currentPrice) / currentPrice < 0.02;
      const isStopReasonable = plan.stopLoss && Math.abs(plan.stopLoss - currentPrice) / currentPrice < 0.02;

      if (isTargetReasonable) {
          minVal = Math.min(minVal, plan.target);
          maxVal = Math.max(maxVal, plan.target);
      }
      if (isStopReasonable) {
          minVal = Math.min(minVal, plan.stopLoss);
          maxVal = Math.max(maxVal, plan.stopLoss);
      }
  }
  
  // Add padding
  const padding = (maxVal - minVal) * 0.15;
  const domainMin = minVal - padding;
  const domainMax = maxVal + padding;

  return (
    <div className="w-full h-80 bg-slate-900/50 rounded-xl border border-slate-800 overflow-hidden mt-4 p-2 relative shadow-inner" style={{ width: '100%', height: '320px' }}>
      
      {/* Legend Overlay (Improved) */}
      <div className="absolute top-3 right-16 z-10 flex gap-3 text-[10px] font-mono pointer-events-none bg-slate-900/80 px-2 py-1 rounded-full border border-slate-800/50">
         <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span>Price</div>
         {settings.showVWAP && <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-500"></span>VWAP</div>}
         {settings.showEMA9 && <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400"></span>EMA9</div>}
         {settings.showEMA21 && <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400"></span>EMA21</div>}
         {/* ORB Indicator in Legend */}
         {currentData.levels.orh && <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-indigo-400"></span>ORB</div>}
      </div>

      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData}>
          <defs>
            <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
              <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <XAxis 
            dataKey="timeLabel" 
            minTickGap={30}
            tick={{fontSize: 10, fill: '#475569'}}
            axisLine={false}
            tickLine={false}
          />
          <YAxis 
            domain={[domainMin, domainMax]} 
            orientation="right" 
            tick={{fontSize: 10, fill: '#64748b'}}
            axisLine={false}
            tickLine={false}
            width={45}
            tickFormatter={(val) => val.toFixed(1)}
          />
          <Tooltip 
            contentStyle={{backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', fontSize: '12px', borderRadius: '8px'}}
            itemStyle={{padding: 0}}
            labelStyle={{color: '#94a3b8', marginBottom: '5px'}}
            formatter={(value: number, name: string) => [value.toFixed(2), name.toUpperCase()]}
          />
          
          {/* Institutional Levels - Conditionally Rendered */}
          {settings.showVWAP && <Line type="monotone" dataKey="vwap" stroke="#8b5cf6" strokeWidth={2} dot={false} strokeOpacity={0.7} />}
          {settings.showEMA21 && <Line type="monotone" dataKey="ema21" stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeOpacity={0.6} />}
          {settings.showEMA9 && <Line type="monotone" dataKey="ema9" stroke="#0ea5e9" strokeWidth={1.5} dot={false} strokeOpacity={0.8} />}

          {/* Opening Range Levels (ORB) */}
          {currentData.levels.orh && (
              <ReferenceLine y={currentData.levels.orh} stroke="#818cf8" strokeDasharray="3 3" strokeOpacity={0.6} label={{ value: 'ORH', position: 'right', fill: '#818cf8', fontSize: 9 }} />
          )}
          {currentData.levels.orl && (
              <ReferenceLine y={currentData.levels.orl} stroke="#818cf8" strokeDasharray="3 3" strokeOpacity={0.6} label={{ value: 'ORL', position: 'right', fill: '#818cf8', fontSize: 9 }} />
          )}

          {/* Price Action */}
          <Area 
            type="monotone" 
            dataKey="price" 
            stroke="#10b981" 
            strokeWidth={2}
            fillOpacity={1} 
            fill="url(#colorPrice)" 
            isAnimationActive={false}
          />

          {/* Active Trade Plan Visualizer */}
          {plan && plan.action !== SignalType.WAIT && (
              <>
                <ReferenceLine y={plan.target} stroke="#34d399" strokeDasharray="5 5" label={{ value: 'TARGET', position: 'right', fill: '#34d399', fontSize: 10 }} />
                <ReferenceLine y={plan.stopLoss} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: 'STOP', position: 'right', fill: '#f43f5e', fontSize: 10 }} />
                <ReferenceLine y={plan.entry} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.5} label={{ value: 'ENTRY', position: 'insideLeft', fill: '#94a3b8', fontSize: 10 }} />
              </>
          )}

        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
