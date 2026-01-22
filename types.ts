
export enum SignalType {
  BUY = 'AL (CALL)',
  SELL = 'SAT (PUT)',
  WAIT = 'BEKLE'
}

export enum MarketRegime {
  TREND_UP = 'TREND_UP',
  TREND_DOWN = 'TREND_DOWN',
  CHOP = 'CHOP', 
  EXPLOSIVE = 'EXPLOSIVE', 
  NORMAL = 'NORMAL',
  CALM = 'CALM',
  ELEVATED = 'ELEVATED',
  HIGH = 'HIGH',
  EXTREME = 'EXTREME'
}

export enum SessionPhase {
  PRE_MARKET = 'PRE',
  OPEN = 'OPEN (09:30-10:30)',
  MID_DAY = 'MID (10:30-14:00)',
  LATE = 'LATE (14:00-15:00)',
  POWER_HOUR = 'PWR (15:00-16:00)',
  CLOSED = 'CLOSED'
}

// --- CONFIGURATION INTERFACE ---
export interface SystemConfig {
  apiKey: string;         // EKLENDİ: Kullanıcı API Anahtarı
  useSimulation: boolean; 
  audioAlerts: boolean;   
  adx: {
    chopThreshold: number;   
    trendThreshold: number;  
    strongThreshold: number; 
  };
  consensus: {
    tierA: number;     
    tierB: number;     
    tierCPlus: number; 
  };
  aiBarrier: {
      upperScore: number; 
      lowerScore: number; 
  };
  vix: {
    calm: number;      
    normal: number;    
    elevated: number;  
    high: number;      
  };
  risk: {
    midDayCap: number;         
    midDayTrendCap: number;    
    maxDrawdownStop: number;   
  };
}

export interface ChartSettings {
    showVWAP: boolean;
    showEMA9: boolean;
    showEMA21: boolean;
    showBollinger: boolean;
    showORB: boolean; 
}

export interface SystemOverride {
    active: boolean;
    mode: 'AGGRESSIVE' | 'DEFENSIVE' | 'NORMAL';
    endTime: number; 
}

export interface DashboardLayout {
    showRegime: boolean;
    showInternals: boolean;
    showMomentum: boolean;
    showVolatility: boolean;
    showRisk: boolean;
    showTier: boolean;
    showRSI: boolean;
    showSmartVWAP: boolean;
}

export interface MarketContext {
    add?: number;       
    tick?: number;      
    gammaLevel?: number;
    flushMode?: boolean;
}

export interface BrainAnalysis {
    state: 'FOCUSED' | 'CAUTIOUS' | 'FATIGUED' | 'WAITING';
    intent: 'REAL_MOVE' | 'TRAP_LIKELY' | 'LOW_VOLUME_DRIFT' | 'UNKNOWN';
    timeFactor: {
        phase: string;
        multiplier: number; 
        message: string;
    };
    fatigue: {
        consecutiveLosses: number;
        isBurnout: boolean; 
    };
    psychology: {
        tip: string; 
        riskAdjustment: number; 
    };
}

export interface MarketData {
  price: number;
  change: number;
  timestamp: number;
  vix: number;
  volume: number;
  session: {
    phase: SessionPhase;
    isMarketOpen: boolean;
  };
  levels: {
    pdh: number; 
    pdl: number; 
    open: number; 
    gap: number; 
    orh: number | null; 
    orl: number | null; 
  };
  indicators: {
    rsi: number;
    macd: {
      value: number;
      signal: number;
      histogram: number;
    };
    adx: number; 
    trendStrength: 'WEAK' | 'MODERATE' | 'STRONG' | 'EXTREME';
    ema9: number;
    ema21: number;
    vwap: number;
    vwapSlope: number; 
    atr: number;
    bollinger: {
      upper: number;
      lower: number;
      width: number;
      percentB: number; 
      squeeze: boolean;
    };
    regime: MarketRegime;
    technicalConsensus: number; 
    consensusTier: 'A' | 'B' | 'C+' | 'C-'; 
    isAggressive: boolean; 
    decisionTrace: string; 
    dataQuality: 'VERIFIED' | 'STALE' | 'SIMULATION'; 
    vixTrend: 'RISING' | 'FALLING' | 'FLAT'; 
    patterns: string[]; 
    recentTrend: string; 
    trend5Day: 'BULLISH' | 'BEARISH' | 'FLAT'; 
    marketBreadth: {
        advanceDecline: number; 
        tick: number; 
        breadthRegime: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'DIVERGENCE';
        source: 'SYNTHETIC' | 'YAHOO_PROXY' | 'POLYGON_LIVE' | 'MANUAL' | 'SIMULATION';
        lastUpdated?: number; 
        rspDivergence: boolean; 
        tickReliability: 'HIGH' | 'LOW'; 
    };
    gamma: {
        pinLevel: number | null; 
        exposure: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
        source: 'ESTIMATED' | 'POLYGON_OI' | 'MANUAL';
    };
    flushDetected: boolean;
    flushScore: number; 
    lastCandleTimestamp: number;
    dataDelaySeconds: number;
  };
}

export interface ExecutionPlan {
    size: 'SCOUT (0.5x)' | 'FULL (1.0x)' | 'AGGRESSIVE (1.5x)';
    entryZone: string; 
    tp1: number; 
    tp2: number; 
    invalidationLevel: number; 
    timeStopMinutes: number; 
    killSwitchCondition: string; 
}

export interface TradePlan {
  action: SignalType;
  confidence: number; 
  setupType: 'BREAKOUT' | 'PULLBACK' | 'MEAN_REVERSION' | 'NONE' | 'EXIT_STRATEGY';
  entry: number;
  stopLoss: number;
  target: number;
  reasoning: string;
  veto: boolean; 
  vetoReason?: string;
  riskReward: number;
  execution?: ExecutionPlan;
  scenarios?: {
      bullCase: string; 
      bearCase: string; 
      pivotLevel: number; 
  };
  lean?: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; 
  pendingCondition?: string; 
  positionManagement?: {
    suggestion: 'HOLD' | 'TRIM' | 'CLOSE_NOW';
    urgency: 'LOW' | 'MEDIUM' | 'HIGH';
    dynamicStop: number;
    message: string;
  };
  analysisSource?: 'GEMINI_AI' | 'LOCAL_ALGO'; 
  brain?: BrainAnalysis;
}

export interface ActivePosition {
  id: string;
  type: 'CALL' | 'PUT';
  entryPrice: number;
  startTime: number;
  currentPnl: number;
  status: 'OPEN';
  highestPriceSeen: number; 
  lowestPriceSeen: number; 
  tp1Hit: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: number;
  attachments?: { mimeType: string; data: string; name?: string }[]; 
}

export interface ModuleStatus {
  id: string;
  name: string;
  value: string | number;
  status: 'bullish' | 'bearish' | 'neutral' | 'warning';
  weight: number;
}

export interface TradeRecord {
  id: string;
  timestamp: number;
  type: 'CALL' | 'PUT';
  entryPrice: number;
  exitPrice?: number;
  pnl?: number;
  status: 'OPEN' | 'CLOSED';
  mae?: number; 
  mfe?: number; 
  holdingDurationMinutes?: number;
  entryEfficiency?: number; 
  marketRegime?: MarketRegime; 
  lesson?: string; 
  aiReview?: string; 
}
