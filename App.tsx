
import React, { useState, useEffect, useRef } from 'react';
import { Settings, History, Activity, AlertTriangle, ShieldCheck, ChevronLeft, TrendingUp, TrendingDown, Wifi, WifiOff, Beaker, Flame, Sliders, Timer, Zap, Brain, Database, CheckCircle2, XCircle, Lock, Cpu, ThermometerSnowflake, Server, Volume2 } from 'lucide-react';
import { MarketData, TradePlan, SignalType, MarketRegime, ActivePosition, SessionPhase, SystemConfig, ChartSettings, SystemOverride, DashboardLayout, MarketContext, TradeRecord, BrainAnalysis } from './types';
import { getLatestMarketData } from './services/marketDataService';
import { analyzeMarketWithGemini, reviewTrade, getApiUsageStats } from './services/geminiService';
import { saveTrade, getTrades } from './services/db';
import { APP_NAME, SYSTEM_VERSION } from './constants';
import { loadSettings } from './services/settingsService';
import { runCognitiveAnalysis } from './services/tradingBrain';

// Components
import { SignalHero } from './components/SignalHero';
import { ModuleGrid } from './components/ModuleGrid';
import { PriceChart } from './components/PriceChart';
import { TradeHistory } from './components/TradeHistory';
import { ActivePositionMonitor } from './components/ActivePositionMonitor';
import { ChatInterface } from './components/ChatInterface';
import { SettingsPanel } from './components/SettingsPanel';
import { BrainMonitor } from './components/BrainMonitor';

const App: React.FC = () => {
  // State
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [dataSource, setDataSource] = useState<'LIVE' | 'SIMULATION' | 'ERROR'>('LIVE');
  const [history, setHistory] = useState<MarketData[]>([]);
  const [tradePlan, setTradePlan] = useState<TradePlan | null>(null);
  const [activePosition, setActivePosition] = useState<ActivePosition | null>(null);
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  
  // REFS for Quota Management & State Tracking
  const lastAnalysisTime = useRef<number>(0);
  const lastAnalyzedPrice = useRef<number>(0);
  const lastAnalyzedScore = useRef<number>(0); 
  const prevPlanRef = useRef<TradePlan | null>(null); 

  const [regime, setRegime] = useState<MarketRegime>(MarketRegime.NORMAL);
  const [showHistory, setShowHistory] = useState(false);
  
  // System Health State
  const [aiStatus, setAiStatus] = useState<'CHECKING' | 'ONLINE' | 'OFFLINE'>('CHECKING');
  const [dailyPnL, setDailyPnL] = useState(0);
  const [apiReqCount, setApiReqCount] = useState(0); 
  
  // Settings & Overrides State
  const [showSettings, setShowSettings] = useState(false);
  const [config, setConfig] = useState<SystemConfig>(loadSettings());
  const [chartSettings, setChartSettings] = useState<ChartSettings>({
      showVWAP: true,
      showEMA9: true,
      showEMA21: true,
      showBollinger: false,
      showORB: true
  });
  const [systemOverride, setSystemOverride] = useState<SystemOverride>({
      active: false,
      mode: 'NORMAL',
      endTime: 0
  });

  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayout>({
      showRegime: true,
      showInternals: true,
      showMomentum: true,
      showVolatility: true,
      showRisk: true,
      showTier: true,
      showRSI: true,
      showSmartVWAP: true
  });
  
  const [marketContext, setMarketContext] = useState<MarketContext>({});
  
  // NEW: BRAIN STATE
  const [brainAnalysis, setBrainAnalysis] = useState<BrainAnalysis | null>(null);
  const [recentTrades, setRecentTrades] = useState<TradeRecord[]>([]);

  // --- AUDIO ALERT SYSTEM ---
  const speak = (text: string) => {
      if (!config.audioAlerts) return;
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'tr-TR'; 
      utterance.rate = 1.0; 
      window.speechSynthesis.speak(utterance);
  };

  // MONITOR TRADE PLAN FOR VOICE ALERTS
  useEffect(() => {
      if (!tradePlan) return;
      const prev = prevPlanRef.current;
      const current = tradePlan;
      
      if (prev?.analysisSource === 'LOCAL_ALGO' && current.analysisSource === 'GEMINI_AI') {
          speak("Patron, Baron devreye girdi. Piyasa hareketleniyor, ekrana bak.");
      }
      else if (prev?.action === SignalType.WAIT && current.action !== SignalType.WAIT) {
          if (current.action === SignalType.BUY) speak("Dikkat. Long sinyali oluştu. Alım fırsatı.");
          if (current.action === SignalType.SELL) speak("Dikkat. Short sinyali oluştu. Satış fırsatı.");
      }
      else if (prev?.lean === 'NEUTRAL' && current.lean !== 'NEUTRAL' && current.lean !== undefined) {
           speak(current.lean === 'BULLISH' ? "Piyasa yukarı dönüyor." : "Piyasa aşağı dönüyor.");
      }
      prevPlanRef.current = current;
  }, [tradePlan, config.audioAlerts]);


  // AI Connection Check & Load Trades
  useEffect(() => {
     const checkAI = async () => {
         // Check Config Key OR Env Key (.env doluysa ONLINE olur)
         if (config.apiKey || process.env.API_KEY) {
             setAiStatus('ONLINE');
         } else {
             setAiStatus('OFFLINE');
         }
     };
     
     const initData = async () => {
         await checkAI();
         await calculateDailyPnL();
         const trades = await getTrades();
         setRecentTrades(trades);
     }
     
     initData();
  }, [config.apiKey]); // Re-check if key changes

  const calculateDailyPnL = async () => {
      try {
          const trades = await getTrades();
          const today = new Date().setHours(0,0,0,0);
          const todaysTrades = trades.filter(t => t.timestamp >= today);
          const total = todaysTrades.reduce((acc, t) => acc + (t.pnl || 0), 0);
          setDailyPnL(total);
          setRecentTrades(trades); 
      } catch (e) { console.error(e); }
  };

  // Data Fetch Loop
  useEffect(() => {
    const fetchData = async () => {
      setIsFetching(true);
      const needHistory = history.length === 0;
      
      try {
          const result = await getLatestMarketData(config, marketContext, needHistory);
          const snapshot = result.data;
          
          setDataSource(result.source);
          setMarketData(snapshot);
          
          const brainResult = runCognitiveAnalysis(snapshot, recentTrades);
          setBrainAnalysis(brainResult);

          const stats = getApiUsageStats();
          setApiReqCount(stats.count);

          if (activePosition) {
              const currentPrice = snapshot.price;
              setActivePosition(prev => {
                  if (!prev) return null;
                  return {
                      ...prev,
                      highestPriceSeen: Math.max(prev.highestPriceSeen, currentPrice),
                      lowestPriceSeen: Math.min(prev.lowestPriceSeen, currentPrice),
                      currentPnl: prev.type === 'CALL' ? (currentPrice - prev.entryPrice) : (prev.entryPrice - currentPrice)
                  };
              });
          }
          
          setHistory(prev => {
            if (result.history && result.history.length > 0 && prev.length === 0) {
                return result.history;
            }
            if (prev.length === 0) return [snapshot];
            const lastItem = prev[prev.length - 1];
            const newHistory = [...prev];
            if (lastItem.timestamp === snapshot.timestamp) {
                newHistory[newHistory.length - 1] = snapshot;
                return newHistory;
            }
            newHistory.push(snapshot);
            return newHistory.slice(-50); 
          });

          if (snapshot.vix < config.vix.calm) setRegime(MarketRegime.CALM);
          else if (snapshot.vix < config.vix.normal) setRegime(MarketRegime.NORMAL);
          else if (snapshot.vix < config.vix.elevated) setRegime(MarketRegime.ELEVATED);
          else if (snapshot.vix < config.vix.high) setRegime(MarketRegime.HIGH);
          else setRegime(MarketRegime.EXTREME);

      } catch (error: any) {
          if (error.message === 'LIVE_DATA_FAILED') {
              setDataSource('ERROR');
          }
      } finally {
          setIsFetching(false);
      }
    };

    fetchData(); 
    const timer = setInterval(fetchData, 5000); 
    return () => clearInterval(timer);
  }, [config, activePosition, marketContext, recentTrades]);

  // System Override Timer
  useEffect(() => {
     if (systemOverride.active) {
         const timer = setInterval(() => {
             if (Date.now() > systemOverride.endTime) {
                 setSystemOverride({ active: false, mode: 'NORMAL', endTime: 0 });
             }
         }, 1000);
         return () => clearInterval(timer);
     }
  }, [systemOverride]);

  // --- HYBRID ANALYSIS LOOP (QUOTA SAVER) ---
  useEffect(() => {
    if (!marketData || dataSource === 'ERROR') return;
    
    let interval = 60000; 
    const isLocalFallback = tradePlan?.analysisSource === 'LOCAL_ALGO';
    
    if (isLocalFallback) {
        interval = 90000; 
    } else {
        if (activePosition) {
            interval = 25000; 
        } else if (systemOverride.active && systemOverride.mode === 'AGGRESSIVE') {
            interval = 25000; 
        } else if (marketData.indicators.technicalConsensus >= config.consensus.tierA) {
            interval = 35000; 
        } else if (marketData.indicators.flushDetected) {
            interval = 20000;
        }
    }

    const now = Date.now();
    const timeElapsed = now - lastAnalysisTime.current;
    
    const priceDiff = Math.abs(marketData.price - lastAnalyzedPrice.current);
    const percentDiff = (priceDiff / lastAnalyzedPrice.current) * 100;
    const scoreDiff = Math.abs(marketData.indicators.technicalConsensus - lastAnalyzedScore.current);
    
    const isSignificantChange = percentDiff > 0.03 || scoreDiff >= 4; 
    const forceUpdate = timeElapsed > 120000; 
    
    const isBoringMarket = !isSignificantChange && !activePosition && !marketData.indicators.flushDetected && !systemOverride.active;
    
    const shouldAnalyze = !isAnalyzing && (
        (timeElapsed > interval && (!isBoringMarket || forceUpdate)) || 
        (activePosition && timeElapsed > interval) ||
        (marketData.indicators.flushDetected && timeElapsed > 20000)
    );

    if (shouldAnalyze) {
      setIsAnalyzing(true);
      
      const tierCThreshold = config.consensus.tierCPlus;
      const score = marketData.indicators.technicalConsensus;
      const isHighQuality = score >= tierCThreshold;
      const isOverride = systemOverride.active;
      const isFlush = marketData.indicators.flushDetected;
      
      const shouldUseAI = activePosition || isHighQuality || isOverride || isFlush;

      if (shouldUseAI) {
          let effectiveConfig = { ...config };
          if (systemOverride.active && systemOverride.mode === 'AGGRESSIVE') {
              effectiveConfig.risk.midDayCap = 95; 
              effectiveConfig.consensus.tierCPlus = 55;
          }
          
          analyzeMarketWithGemini(marketData, activePosition, effectiveConfig, marketContext, brainAnalysis || undefined).then(plan => {
            setTradePlan(plan);
            lastAnalysisTime.current = Date.now();
            lastAnalyzedPrice.current = marketData.price;
            lastAnalyzedScore.current = marketData.indicators.technicalConsensus;
            setIsAnalyzing(false);
          });
      } else {
          const localPlan: TradePlan = {
              action: SignalType.WAIT,
              confidence: score,
              setupType: 'NONE',
              entry: marketData.price,
              stopLoss: marketData.price,
              target: marketData.price,
              reasoning: `Sinyal puanı (${score}) düşük. Piyasa sakin, Baron dinleniyor.`,
              veto: false,
              riskReward: 0,
              lean: score > 50 ? 'BULLISH' : 'BEARISH',
              analysisSource: 'LOCAL_ALGO',
              brain: brainAnalysis || undefined
          };
          
          setTradePlan(localPlan);
          lastAnalysisTime.current = Date.now();
          setIsAnalyzing(false);
      }
    }
  }, [marketData, activePosition, config, systemOverride, marketContext, dataSource, tradePlan?.analysisSource, brainAnalysis]);

  const handleChartSettingUpdate = (settings: Partial<ChartSettings>) => setChartSettings(prev => ({ ...prev, ...settings }));
  const handleSystemOverride = (mode: SystemOverride['mode'], durationMinutes: number) => {
      setSystemOverride({ active: true, mode, endTime: Date.now() + (durationMinutes * 60 * 1000) });
  };
  const handleLayoutUpdate = (layout: Partial<DashboardLayout>) => setDashboardLayout(prev => ({ ...prev, ...layout }));
  const handleContextUpdate = (ctx: Partial<MarketContext>) => setMarketContext(prev => ({ ...prev, ...ctx }));

  const openPosition = (type: 'CALL' | 'PUT') => {
    if (!marketData || dataSource === 'ERROR') return;
    const newPos: ActivePosition = {
        id: crypto.randomUUID(),
        type,
        entryPrice: marketData.price,
        startTime: Date.now(),
        currentPnl: 0,
        status: 'OPEN',
        highestPriceSeen: marketData.price,
        lowestPriceSeen: marketData.price,
        tp1Hit: false
    };
    setActivePosition(newPos);
    saveTrade({ id: newPos.id, timestamp: newPos.startTime, type: newPos.type, entryPrice: newPos.entryPrice, status: 'OPEN' });
    speak(`Pozisyon açıldı. ${type === 'CALL' ? 'Call' : 'Put'}. Bol şans patron.`);
  };

  const closePosition = async () => {
    if (!activePosition || !marketData) return;
    const diff = marketData.price - activePosition.entryPrice;
    const pnl = activePosition.type === 'CALL' ? diff : -diff;
    let mfe = 0, mae = 0;
    if (activePosition.type === 'CALL') {
        mfe = activePosition.highestPriceSeen - activePosition.entryPrice;
        mae = activePosition.entryPrice - activePosition.lowestPriceSeen;
    } else {
        mfe = activePosition.entryPrice - activePosition.lowestPriceSeen;
        mae = activePosition.highestPriceSeen - activePosition.entryPrice;
    }
    const closedTrade = {
        id: activePosition.id,
        timestamp: activePosition.startTime,
        type: activePosition.type,
        entryPrice: activePosition.entryPrice,
        exitPrice: marketData.price,
        pnl: parseFloat(pnl.toFixed(2)),
        status: 'CLOSED' as const,
        mae: parseFloat(mae.toFixed(2)),
        mfe: parseFloat(mfe.toFixed(2)),
        holdingDurationMinutes: Math.floor((Date.now() - activePosition.startTime) / 60000),
        marketRegime: marketData.indicators.regime
    };
    await saveTrade(closedTrade);
    // Passing Config Key for AI Review
    reviewTrade(closedTrade, marketData, config.apiKey);
    calculateDailyPnL();
    setActivePosition(null);
    setTradePlan(null);
    speak(`Pozisyon kapatıldı. P N L: ${pnl.toFixed(2)} dolar.`);
  };

  if (!marketData) return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 gap-4">
          <div className="relative">
              <div className="w-16 h-16 border-4 border-slate-800 border-t-emerald-500 rounded-full animate-spin"></div>
          </div>
          <div className="font-mono text-sm tracking-wider">SİSTEM BAŞLATILIYOR...</div>
      </div>
  );

  const isDailyLossLimitHit = dailyPnL < -config.risk.maxDrawdownStop;
  const isStale = marketData.indicators.dataQuality === 'STALE';
  const isRspDivergence = marketData.indicators.marketBreadth.rspDivergence;
  const isQuotaCooldown = tradePlan?.analysisSource === 'LOCAL_ALGO' && (tradePlan.reasoning.includes('Kota') || tradePlan.reasoning.includes('Dinlenme'));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans pb-20 md:pb-0 relative">
      {showSettings && <SettingsPanel config={config} onSave={setConfig} onClose={() => setShowSettings(false)} />}
      
      {/* SYSTEM OVERRIDE / ALERT BAR */}
      <div className="flex flex-col">
        {/* NEW: OFFLINE API ALERT */}
        {aiStatus === 'OFFLINE' && (
            <div className="bg-rose-600 text-white text-[10px] font-bold text-center py-1 uppercase tracking-widest flex items-center justify-center gap-2 animate-pulse">
                <AlertTriangle size={12} /> API ANAHTARI EKSİK - YEREL MOD (LÜTFEN AYARLARDAN ANAHTAR GİRİN)
            </div>
        )}
        
        {isStale && (
            <div className="bg-yellow-600 text-slate-900 text-[10px] font-bold text-center py-1 uppercase tracking-widest flex items-center justify-center gap-2 animate-pulse">
                <AlertTriangle size={12} /> VERİ GECİKMESİ (STALE) - TİCARET DURDURULDU ({marketData.indicators.dataDelaySeconds}s)
            </div>
        )}
        {isQuotaCooldown && (
            <div className="bg-blue-900/50 text-blue-200 text-[10px] font-bold text-center py-1 uppercase tracking-widest flex items-center justify-center gap-2">
                <ThermometerSnowflake size={12} /> AI SOĞUMA MODU AKTİF (KOTA KORUMASI)
            </div>
        )}
        {isRspDivergence && (
            <div className="bg-orange-600/90 text-white text-[10px] font-bold text-center py-1 uppercase tracking-widest flex items-center justify-center gap-2">
                <Activity size={12} /> UYARI: RSP (EŞİT AĞIRLIKLI) DIVERGENCE TESPİT EDİLDİ
            </div>
        )}
        {systemOverride.active && (
            <div className={`text-[10px] font-bold text-center py-1 uppercase tracking-widest flex items-center justify-center gap-2 animate-pulse ${systemOverride.mode === 'AGGRESSIVE' ? 'bg-emerald-600/90 text-white' : 'bg-blue-600/90 text-white'}`}>
                <Zap size={12} /> SYSTEM OVERRIDE: {systemOverride.mode} ({Math.ceil((systemOverride.endTime - Date.now()) / 60000)}m left)
            </div>
        )}
      </div>

      <header className="sticky top-0 z-50 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-4 py-3 flex justify-between items-center shadow-lg">
        <div className="flex items-center gap-3">
          {showHistory && (
            <button onClick={() => setShowHistory(false)} className="p-1 -ml-2 text-slate-400 hover:text-white">
              <ChevronLeft size={20} />
            </button>
          )}
          <div>
            <h1 className="text-emerald-450 font-black tracking-tighter text-lg leading-none">{APP_NAME}</h1>
            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-1">
              <span>{SYSTEM_VERSION}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${isAnalyzing ? 'bg-yellow-400 animate-pulse' : 'bg-slate-700'}`}></span>
              <span className={dailyPnL > 0 ? 'text-emerald-400' : dailyPnL < 0 ? 'text-rose-400' : 'text-slate-400'}>PnL: {dailyPnL.toFixed(2)}</span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
            {config.audioAlerts && (
                <div className="hidden sm:flex items-center gap-1 bg-slate-800 px-2 py-1 rounded border border-slate-700 text-emerald-400">
                    <Volume2 size={10} />
                    <span className="text-[9px] font-bold">SES AÇIK</span>
                </div>
            )}
            <div className="hidden sm:flex items-center gap-1 bg-slate-800 px-2 py-1 rounded border border-slate-700">
                <Server size={10} className="text-indigo-400" />
                <span className="text-[10px] font-mono text-indigo-300">API: {apiReqCount}</span>
            </div>
            <div className={`px-2 py-1 rounded flex items-center gap-1 text-[10px] font-bold transition-all duration-300 border ${dataSource === 'LIVE' ? 'bg-emerald-900/30 text-emerald-400 border-emerald-500/20' : 'bg-rose-900/30 text-rose-500 border-rose-500/20'}`}>
                {dataSource === 'LIVE' ? <Wifi size={12} /> : <WifiOff size={12} />}
                {dataSource}
            </div>
          <button onClick={() => setShowSettings(true)} className="p-2 rounded-full bg-slate-800 text-slate-400 border border-slate-700"><Settings size={18} /></button>
          <button onClick={() => setShowHistory(!showHistory)} className="p-2 rounded-full bg-slate-800 text-slate-400 border border-slate-700"><History size={18} /></button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-4">
        {showHistory ? <TradeHistory /> : (
          <>
            <div className={`flex justify-between items-end px-2 ${dataSource === 'ERROR' || isStale ? 'opacity-50 grayscale' : ''}`}>
                <div>
                    <span className="text-4xl font-mono font-medium text-white tracking-tight">{marketData.price.toFixed(2)}</span>
                    <span className={`ml-3 text-sm font-bold ${marketData.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{marketData.change >= 0 ? '+' : ''}{marketData.change}%</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                    {(marketData.indicators.isAggressive || (systemOverride.active && systemOverride.mode === 'AGGRESSIVE')) && (
                        <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-emerald-500 animate-pulse bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-900"><Flame size={10} /> Aggression Mode</div>
                    )}
                    <div className="flex items-center gap-1 text-xs font-mono text-slate-400"><ShieldCheck size={12} /> <span>CONSENSUS: <span className={marketData.indicators.technicalConsensus > config.consensus.tierB ? 'text-emerald-400 font-bold' : 'text-slate-400'}>{marketData.indicators.technicalConsensus}/100</span></span></div>
                </div>
            </div>

            {/* NEW: BRAIN MONITOR */}
            {brainAnalysis && <BrainMonitor brain={brainAnalysis} />}

            {activePosition ? (
                <ActivePositionMonitor position={activePosition} currentPrice={marketData.price} onClose={closePosition} tradePlan={tradePlan} />
            ) : (
                <div className="space-y-4">
                    {tradePlan && dataSource !== 'ERROR' && <SignalHero plan={tradePlan} />}
                    <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => openPosition('CALL')} disabled={isDailyLossLimitHit || dataSource === 'ERROR' || isStale} className="bg-emerald-900/40 border border-emerald-500/30 hover:bg-emerald-800/50 text-emerald-400 py-4 rounded-xl font-black text-lg flex flex-col items-center justify-center transition-all active:scale-95 disabled:opacity-50"><TrendingUp size={24} /> CALL AÇ</button>
                        <button onClick={() => openPosition('PUT')} disabled={isDailyLossLimitHit || dataSource === 'ERROR' || isStale} className="bg-rose-900/40 border border-rose-500/30 hover:bg-rose-800/50 text-rose-400 py-4 rounded-xl font-black text-lg flex flex-col items-center justify-center transition-all active:scale-95 disabled:opacity-50"><TrendingDown size={24} /> PUT AÇ</button>
                    </div>
                </div>
            )}

            <div className={`pt-2 ${dataSource === 'ERROR' || isStale ? 'opacity-50 grayscale' : ''}`}>
                <ModuleGrid data={marketData} layout={dashboardLayout} marketContext={marketContext} />
            </div>

            <PriceChart data={history} plan={tradePlan} settings={chartSettings} />

            <ChatInterface 
                marketData={marketData} activePosition={activePosition} config={config} marketContext={marketContext}
                brainAnalysis={brainAnalysis} 
                history={history} 
                onUpdateChartSettings={handleChartSettingUpdate} onSystemOverride={handleSystemOverride}
                onUpdateLayout={handleLayoutUpdate} onUpdateContext={handleContextUpdate}
            />
          </>
        )}
      </main>
    </div>
  );
};

export default App;
