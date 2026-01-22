
import React from 'react';
import { ModuleStatus, DashboardLayout, MarketContext } from '../types';
import { Activity, BarChart2, Shield, Zap, TrendingUp, Layers, Eye, BarChart, Magnet, AlertOctagon, RefreshCw } from 'lucide-react';

interface Props {
  data: any; // Using any for flexibility
  layout: DashboardLayout;
  marketContext: MarketContext; 
}

const ModuleCard: React.FC<{ 
    name: string; 
    icon: React.ReactNode; 
    value: string; 
    status: ModuleStatus['status']; 
    tag?: string; 
    tagColor?: string;
    valueClassName?: string;
    isStale?: boolean;
    isFresh?: boolean;
}> = ({ name, icon, value, status, tag, tagColor, valueClassName, isStale, isFresh }) => {
  const statusColors = {
    bullish: 'bg-emerald-450/10 border-emerald-450/30 text-emerald-450',
    bearish: 'bg-rose-450/10 border-rose-450/30 text-rose-450',
    neutral: 'bg-slate-700/30 border-slate-700 text-slate-400',
    warning: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-500'
  };
  
  // Override status color if stale
  let containerClass = statusColors[status];
  if (isStale) containerClass = 'bg-yellow-500/10 border-yellow-500/50 text-yellow-500';

  return (
    <div className={`flex flex-col p-3 rounded-lg border ${containerClass} animate-in fade-in zoom-in duration-300 relative overflow-hidden`}>
      {tag && (
          <div className={`absolute top-0 right-0 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded-bl ${tagColor || 'bg-slate-200 text-slate-900'}`}>
              {tag}
          </div>
      )}
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] uppercase font-bold tracking-wider opacity-70 flex items-center gap-1">
            {name}
            {isFresh && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>}
            {isStale && <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"></span>}
        </span>
        {icon}
      </div>
      <div className={`text-sm font-mono font-semibold truncate ${valueClassName || ''}`}>{value}</div>
      {isStale && <div className="absolute bottom-1 right-1 text-[8px] font-bold uppercase text-yellow-500">STALE</div>}
    </div>
  );
};

export const ModuleGrid: React.FC<Props> = ({ data, layout, marketContext }) => {
  const ind = data?.indicators || {};
  const bollinger = ind.bollinger || { percentB: 0.5, width: 0.1, squeeze: false };
  const macd = ind.macd || { histogram: 0 };
  const breadth = ind.marketBreadth || { breadthRegime: 'NEUTRAL', advanceDecline: 0, tick: 0, source: 'SIMULATION', lastUpdated: 0 };
  const gamma = ind.gamma || { pinLevel: null, source: 'ESTIMATED' };
  const flushScore = ind.flushScore || 0;
  
  const regimeStatus = ind.regime === 'TREND_UP' ? 'bullish' : ind.regime === 'TREND_DOWN' ? 'bearish' : 'warning';
  
  let bbStatus: ModuleStatus['status'] = 'neutral';
  let bbText = 'INSIDE';
  if (bollinger.percentB > 1) { bbStatus = 'warning'; bbText = 'UPPER BREAK'; }
  else if (bollinger.percentB < 0) { bbStatus = 'warning'; bbText = 'LOWER BREAK'; }
  else if (bollinger.squeeze) { bbStatus = 'warning'; bbText = 'SQUEEZE'; }
  
  // Breadth Logic
  let breadthStatus: ModuleStatus['status'] = 'neutral';
  let addValue = breadth.advanceDecline;
  let addTag = breadth.source === 'YAHOO_PROXY' ? 'SECTOR-PROXY' : 'ALGO-EST';
  let tagColor = breadth.source === 'YAHOO_PROXY' ? 'bg-blue-600 text-white' : undefined;

  // Stale check (older than 60s)
  const isBreadthStale = (Date.now() - (breadth.lastUpdated || 0)) > 60000 && breadth.source === 'YAHOO_PROXY';
  const isFresh = !isBreadthStale && breadth.source === 'YAHOO_PROXY';

  // Manual Override
  if (marketContext.add !== undefined) {
      addValue = marketContext.add;
      addTag = "MANUAL"; 
      tagColor = 'bg-slate-200 text-slate-900';
  }

  // Determine Overall Status based on threshold
  if (addValue > 500) breadthStatus = 'bullish';
  else if (addValue < -500) breadthStatus = 'bearish';

  // Determine Value Color explicitly
  const addValueColor = addValue > 0 ? 'text-emerald-400' : addValue < 0 ? 'text-rose-400' : 'text-slate-200';

  // Gamma Logic
  let gammaVal = "NONE";
  let gammaTag = "";
  let gammaTagColor = undefined;

  if (marketContext.gammaLevel) {
      gammaVal = marketContext.gammaLevel.toString();
      gammaTag = "MANUAL";
  } else if (gamma.pinLevel) {
      gammaVal = gamma.pinLevel.toString();
      if (gamma.source === 'POLYGON_OI') {
          gammaTag = "OI-PIN";
          gammaTagColor = "bg-purple-600 text-white";
      } else {
          gammaTag = "ESTIMATED";
          gammaTagColor = "bg-slate-600 text-white";
      }
  }

  const safeVix = (data?.vix ?? 15).toFixed(2);
  const safeRsi = (ind.rsi ?? 50);

  // --- SMART RSI LOGIC ---
  let rsiStatus: ModuleStatus['status'] = 'neutral';
  let rsiText = safeRsi.toFixed(0);
  
  const isTrendingUp = ind.regime === 'TREND_UP' || (ind.adx > 25 && ind.ema9 > ind.ema21);
  const isTrendingDown = ind.regime === 'TREND_DOWN' || (ind.adx > 25 && ind.ema9 < ind.ema21);

  if (safeRsi > 70) {
      if (isTrendingUp) {
          rsiStatus = 'bullish'; // Strong Momentum
          rsiText += ' (POWER)';
      } else {
          rsiStatus = 'bearish'; // Overbought in Chop
          rsiText += ' (O/B)';
      }
  } else if (safeRsi < 30) {
      if (isTrendingDown) {
          rsiStatus = 'bearish'; // Strong Down Momentum
          rsiText += ' (DUMP)';
      } else {
          rsiStatus = 'bullish'; // Oversold in Chop
          rsiText += ' (O/S)';
      }
  }

  // --- SMART MOMENTUM DISPLAY ---
  // Fixes the "Consensus 90 but Momentum Bearish" visual bug
  let momStatus: ModuleStatus['status'] = 'neutral';
  let momText = 'FLAT';
  
  if (macd.histogram > 0) {
      momStatus = 'bullish';
      momText = 'BULLISH';
  } else if (macd.histogram < 0) {
      // If we are in a strong UP trend/High Score but momentum dips, it's cooling/pullback
      if (ind.technicalConsensus >= 75 || ind.regime === 'TREND_UP' || ind.isAggressive) {
          momStatus = 'warning';
          momText = 'COOLING'; // Pullback opportunity
      } else {
          momStatus = 'bearish';
          momText = 'BEARISH';
      }
  }

  // --- VWAP LOGIC ---
  const price = data?.price ?? 0;
  const vwap = ind.vwap ?? 0;
  const isAboveVwap = price >= vwap;
  
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 w-full">
      {layout.showRegime && (
        <ModuleCard 
            name="Market Regime" 
            icon={<Layers size={14} />} 
            value={ind.regime || 'UNKNOWN'} 
            status={regimeStatus} 
        />
      )}
      
      {layout.showInternals && (
        <ModuleCard 
            name={`ADD (${addTag})`} 
            icon={<BarChart size={14} />} 
            value={`${addValue > 0 ? '+' : ''}${addValue}`} 
            status={breadthStatus} 
            tag={breadth.tick ? `T: ${breadth.tick}` : undefined}
            tagColor={tagColor}
            valueClassName={addValueColor}
            isStale={isBreadthStale}
            isFresh={isFresh}
        />
      )}

      {(gammaVal !== "NONE") && (
        <ModuleCard 
            name="Gamma Magnet" 
            icon={<Magnet size={14} />} 
            value={gammaVal} 
            status={'warning'} 
            tag={gammaTag}
            tagColor={gammaTagColor}
        />
      )}

      <ModuleCard 
          name="Flush Risk" 
          icon={<AlertOctagon size={14} />} 
          value={`SCORE: ${flushScore}`} 
          status={flushScore > 60 ? 'bearish' : flushScore > 30 ? 'warning' : 'neutral'} 
          tag={flushScore > 60 ? "DANGER" : "SAFE"}
          tagColor={flushScore > 60 ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}
      />

      {layout.showMomentum && (
        <ModuleCard 
            name="Momentum (MACD)" 
            icon={<Zap size={14} />} 
            value={momText} 
            status={momStatus} 
        />
      )}

      {layout.showVolatility && (
        <ModuleCard 
            name="Volatility Struct" 
            icon={<Eye size={14} />} 
            value={bbText} 
            status={bbStatus} 
        />
      )}

      {layout.showRisk && (
        <ModuleCard 
            name="Risk / VIX" 
            icon={<Shield size={14} />} 
            value={safeVix} 
            status={(data?.vix ?? 15) > 20 ? 'warning' : 'neutral'} 
        />
      )}

      {layout.showTier && (
        <ModuleCard 
            name="Tier / Quality" 
            icon={<BarChart2 size={14} />} 
            value={`TIER ${ind.consensusTier || 'C-'}`} 
            status={ind.consensusTier === 'A' ? 'bullish' : ind.consensusTier === 'C-' ? 'neutral' : 'warning'} 
        />
      )}

      {layout.showRSI && (
        <ModuleCard 
            name="RSI (14)" 
            icon={<Activity size={14} />} 
            value={rsiText} 
            status={rsiStatus} 
        />
      )}

      {layout.showSmartVWAP && (
        <ModuleCard 
            name="Smart VWAP" 
            icon={<TrendingUp size={14} />} 
            value={isAboveVwap ? 'PRICE > VWAP' : 'PRICE < VWAP'} 
            status={isAboveVwap ? 'bullish' : 'bearish'} 
        />
      )}
    </div>
  );
};
