
import { SessionPhase, MarketRegime, SystemConfig } from '../types';

export const calculateSMA = (data: number[], period: number): number => {
  if (data.length < period) return data[data.length - 1];
  const slice = data.slice(-period);
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / period;
};

export const calculateEMA = (data: number[], period: number): number => {
  if (data.length < period) return data[data.length - 1];
  const k = 2 / (period + 1);
  let ema = data[0];
  for (let i = 1; i < data.length; i++) {
    ema = data[i] * k + ema * (1 - k);
  }
  return ema;
};

export const calculateEMASeries = (data: number[], period: number): number[] => {
    if (data.length === 0) return [];
    const k = 2 / (period + 1);
    let ema = data[0];
    const result = [ema];
    for (let i = 1; i < data.length; i++) {
        ema = data[i] * k + ema * (1 - k);
        result.push(ema);
    }
    return result;
};

// --- RTH ANCHORED VWAP ---
// Resets the calculation when the time crosses 09:30 ET
export const calculateVWAPSeries = (prices: number[], volumes: number[], timestamps: number[]): number[] => {
    let cumPV = 0;
    let cumVol = 0;
    const result: number[] = [];
    
    // NY Timezone conversion for Anchor detection
    const isNewSession = (prevTs: number, currTs: number) => {
        const prevDate = new Date(prevTs).toLocaleDateString('en-US', { timeZone: 'America/New_York' });
        const currDate = new Date(currTs).toLocaleDateString('en-US', { timeZone: 'America/New_York' });
        return prevDate !== currDate;
    };

    for (let i = 0; i < prices.length; i++) {
        if (i > 0 && isNewSession(timestamps[i-1], timestamps[i])) {
            cumPV = 0;
            cumVol = 0;
        }

        const p = prices[i];
        const v = volumes[i] || 0;
        cumPV += p * v;
        cumVol += v;
        result.push(cumVol === 0 ? p : cumPV / cumVol);
    }
    return result;
};

// --- OPENING RANGE BREAKOUT (ORB) CALCULATOR ---
export const calculateOpeningRange = (highs: number[], lows: number[], timestamps: number[]): { orh: number | null, orl: number | null } => {
    let orh = -Infinity;
    let orl = Infinity;
    let found = false;

    for (let i = 0; i < timestamps.length; i++) {
        // Convert to NY Time
        const date = new Date(timestamps[i]);
        const nyTime = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false });
        const [h, m] = nyTime.split(':').map(Number);
        const timeVal = h * 100 + m;

        // Check if candle is within 09:30 and 10:00 (ORB30)
        if (timeVal >= 930 && timeVal < 1000) {
            if (highs[i] > orh) orh = highs[i];
            if (lows[i] < orl) orl = lows[i];
            found = true;
        }
    }

    if (!found) return { orh: null, orl: null };
    return { orh, orl };
};

export const calculateRSI = (data: number[], period: number = 14): number => {
  if (data.length < period + 1) return 50;
  let gains = 0, losses = 0;
  for (let i = data.length - period; i < data.length; i++) {
    const diff = data[i] - data[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
};

export const calculateMACD = (data: number[]) => {
  const fastPeriod = 12, slowPeriod = 26, signalPeriod = 9;
  if (data.length < slowPeriod + signalPeriod) return { value: 0, signal: 0, histogram: 0 };
  const macdLine: number[] = [];
  const startIdx = data.length - (signalPeriod * 2); 
  for (let i = startIdx; i < data.length; i++) {
      const sub = data.slice(0, i + 1);
      const f = calculateEMA(sub, fastPeriod);
      const s = calculateEMA(sub, slowPeriod);
      macdLine.push(f - s);
  }
  const currentMACD = macdLine[macdLine.length - 1];
  const currentSignal = calculateEMA(macdLine, signalPeriod);
  return { value: currentMACD, signal: currentSignal, histogram: currentMACD - currentSignal };
};

export const calculateBollinger = (data: number[], period: number = 20, multiplier: number = 2) => {
  const sma = calculateSMA(data, period);
  const slice = data.slice(-period);
  const squaredDiffs = slice.map(val => Math.pow(val - sma, 2));
  const variance = squaredDiffs.reduce((a, b) => a + b, 0) / period;
  const stdDev = Math.sqrt(variance);
  const upper = sma + (multiplier * stdDev);
  const lower = sma - (multiplier * stdDev);
  const currentPrice = data[data.length - 1];
  const bandwidth = (upper - lower) / sma;
  const percentB = (currentPrice - lower) / (upper - lower);
  return { upper, lower, width: bandwidth, percentB, squeeze: bandwidth < 0.0015 };
};

export const calculateATR = (highs: number[], lows: number[], closes: number[], period: number = 14): number => {
  if (highs.length < period + 1) return 10;
  const trs = [];
  for(let i = 1; i < highs.length; i++) {
     const hl = highs[i] - lows[i];
     const hc = Math.abs(highs[i] - closes[i-1]);
     const lc = Math.abs(lows[i] - closes[i-1]);
     trs.push(Math.max(hl, hc, lc));
  }
  if (trs.length < period) return trs.reduce((a,b) => a+b, 0) / trs.length;
  const recentTRs = trs.slice(-period);
  return recentTRs.reduce((a,b) => a+b, 0) / period;
};

export const calculateADX = (highs: number[], lows: number[], closes: number[], period: number = 14): number => {
  if (highs.length < period * 2) return 0; 
  const trs: number[] = [], plusDMs: number[] = [], minusDMs: number[] = [];
  for(let i = 1; i < highs.length; i++) {
      const tr = Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i-1]), Math.abs(lows[i] - closes[i-1]));
      const upMove = highs[i] - highs[i-1];
      const downMove = lows[i-1] - lows[i];
      let plusDM = 0, minusDM = 0;
      if (upMove > downMove && upMove > 0) plusDM = upMove;
      if (downMove > upMove && downMove > 0) minusDM = downMove;
      trs.push(tr);
      plusDMs.push(plusDM);
      minusDMs.push(minusDM);
  }
  const smooth = (data: number[], p: number): number[] => {
      const smoothed: number[] = [];
      let sum = 0;
      for(let i=0; i<p; i++) sum += data[i];
      smoothed.push(sum); 
      for(let i=p; i<data.length; i++) {
          const prev = smoothed[smoothed.length - 1];
          smoothed.push(prev - (prev / p) + data[i]);
      }
      return smoothed;
  };
  const smoothTR = smooth(trs, period);
  const smoothPlusDM = smooth(plusDMs, period);
  const smoothMinusDM = smooth(minusDMs, period);
  const dxList: number[] = [];
  for(let i=0; i<smoothTR.length; i++) {
      const trVal = smoothTR[i];
      if (trVal === 0) { dxList.push(0); continue; }
      const plusDI = (smoothPlusDM[i] / trVal) * 100;
      const minusDI = (smoothMinusDM[i] / trVal) * 100;
      const sumDI = plusDI + minusDI;
      dxList.push(sumDI === 0 ? 0 : (Math.abs(plusDI - minusDI) / sumDI) * 100);
  }
  if (dxList.length < period) return dxList[dxList.length - 1];
  let adx = dxList.slice(0, period).reduce((a,b) => a+b, 0) / period; 
  for(let i = period; i < dxList.length; i++) adx = ((adx * (period - 1)) + dxList[i]) / period;
  return adx;
};

export const calculateSlope = (data: number[], period: number = 5): number => {
    if (data.length <= period) return 0;
    const current = (data[data.length - 1] + data[data.length - 2]) / 2;
    const prevIdxA = data.length - period;
    const prevIdxB = data.length - period - 1;
    if (prevIdxB < 0) return 0;
    const prev = (data[prevIdxA] + data[prevIdxB]) / 2;
    return current - prev; 
};

export const calculateTrend5Day = (closes: number[]): 'BULLISH' | 'BEARISH' | 'FLAT' => {
    if (closes.length < 50) return 'FLAT'; 
    const current = closes[closes.length - 1];
    const start = closes[0]; 
    const mid = closes[Math.floor(closes.length / 2)];
    if (current > mid && mid > start) return 'BULLISH';
    if (current < mid && mid < start) return 'BEARISH';
    const change = (current - start) / start;
    if (change > 0.01) return 'BULLISH';
    if (change < -0.01) return 'BEARISH';
    return 'FLAT';
};

export const calculatePivots = (high: number, low: number, close: number) => {
    const p = (high + low + close) / 3;
    const r1 = (2 * p) - low;
    const s1 = (2 * p) - high;
    const r2 = p + (high - low);
    const s2 = p - (high - low);
    return { p, r1, s1, r2, s2 };
};

export const detectCandlePatterns = (opens: number[], highs: number[], lows: number[], closes: number[]): string[] => {
    const len = closes.length;
    if (len < 3) return []; 
    const patterns: string[] = [];
    const O = opens[len - 1], H = highs[len - 1], L = lows[len - 1], C = closes[len - 1];
    const body = Math.abs(C - O);
    const range = H - L;
    const O_1 = opens[len - 2], C_1 = closes[len - 2];
    const isHammer = (Math.min(O,C) - L) > body * 2 && (H - Math.max(O,C)) < body * 0.5;
    const isShootingStar = (H - Math.max(O,C)) > body * 2 && (Math.min(O,C) - L) < body * 0.5;
    if (isHammer) patterns.push("Hammer (Reversal?)");
    if (isShootingStar) patterns.push("Shooting Star");
    if (body <= range * 0.1) patterns.push(C > O ? "Doji (Bullish Bias)" : "Doji (Bearish Bias)");
    const isBullishEngulfing = C_1 < opens[len - 2] && C > O && C > O_1 && O < C_1; 
    const isBearishEngulfing = C_1 > opens[len - 2] && C < O && C < O_1 && O > C_1; 
    if (isBullishEngulfing) patterns.push("Bullish Engulfing");
    if (isBearishEngulfing) patterns.push("Bearish Engulfing");
    return patterns;
};

export const analyzePriceStructure = (highs: number[], lows: number[]): string => {
    const len = highs.length;
    if (len < 4) return "Insufficient Data";
    const h0 = highs[len-1], h1 = highs[len-2], h2 = highs[len-3];
    const l0 = lows[len-1], l1 = lows[len-2], l2 = lows[len-3];
    if (h0 > h1 && h1 > h2 && l0 > l1) return "Strong Bullish Structure (HH/HL)";
    if (l0 < l1 && l1 < l2 && h0 < h1) return "Strong Bearish Structure (LL/LH)";
    return "Mixed / Range";
};

// --- ADVANCED BREADTH ANALYSIS (With Divergence) ---
export const analyzeBreadth = (priceChangePct: number, vixChangePct: number, rsi: number = 50, rspChangePct?: number): { advanceDecline: number, tick: number, breadthRegime: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'DIVERGENCE', rspDivergence: boolean } => {
    let estimatedADD = priceChangePct * 1200; 
    let estimatedTICK = priceChangePct * 500;
    
    // Adjust logic based on VIX
    if (vixChangePct < -0.02) estimatedADD += 300;
    if (vixChangePct > 0.02) estimatedADD -= 300;
    if (rsi > 60) estimatedADD += 150;
    if (rsi < 40) estimatedADD -= 150;
    
    // Clamp
    estimatedADD = Math.max(-2500, Math.min(2500, estimatedADD));
    estimatedTICK = Math.max(-1200, Math.min(1200, estimatedTICK));
    
    let regime: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'DIVERGENCE' = 'NEUTRAL';
    let divergenceDetected = false;

    // Check Divergence: Price Up but ADD Low, or SPY Up but RSP Down
    if (priceChangePct > 0.2 && estimatedADD < 200) regime = 'DIVERGENCE';
    else if (priceChangePct < -0.2 && estimatedADD > -200) regime = 'DIVERGENCE';
    else if (estimatedADD > 500) regime = 'BULLISH';
    else if (estimatedADD < -500) regime = 'BEARISH';

    // RSP vs SPY Divergence Check
    if (rspChangePct !== undefined) {
        if (priceChangePct > 0.1 && rspChangePct < -0.05) {
            regime = 'DIVERGENCE';
            divergenceDetected = true;
        } else if (priceChangePct < -0.1 && rspChangePct > 0.05) {
            regime = 'DIVERGENCE'; // Hidden strength
            divergenceDetected = true;
        }
    }

    return { 
        advanceDecline: Math.floor(estimatedADD), 
        tick: Math.floor(estimatedTICK), 
        breadthRegime: regime,
        rspDivergence: divergenceDetected
    };
};

export const calculateFlushScore = (price: number, vwap: number, atr: number, rsi: number, tick: number | null, lastClose: number, lastOpen: number, prevClose: number): number => {
    let score = 0;
    if (price < vwap) score += 10;
    if (price < vwap - (atr * 0.5)) score += 10; 
    const candleBody = Math.abs(lastClose - lastOpen);
    const isRed = lastClose < lastOpen;
    if (isRed && candleBody > atr * 0.8) score += 10;
    if (isRed && candleBody > atr * 1.5) score += 10; 
    if (rsi < 35) score += 10;
    if (rsi < 25) score += 10;
    
    if (tick !== null) {
        // High confidence tick
        if (tick < -600) score += 10;
        if (tick < -1000) score += 10;
    } else {
        // Fallback: Momentum drop
        const dropPct = (lastClose - lastOpen) / lastOpen;
        if (dropPct < -0.002) score += 20; 
    }
    
    if (price < prevClose * 0.99) score += 10; 
    if (price < prevClose * 0.985) score += 10; 
    return Math.min(100, score);
};

export const calculateConsensusScore = (
    ema9: number, ema21: number, price: number, vwap: number, 
    macdHist: number, rsi: number, config: SystemConfig, 
    vwapSlope: number = 0, tickReliability: 'HIGH'|'LOW' = 'HIGH',
    marketInternals: { add?: number, tick?: number } = {} // New Parameter for Hard/Soft Checks
): { score: number, tier: 'A' | 'B' | 'C+' | 'C-', breakdown: string } => {
    let score = 0;
    const notes: string[] = [];
    
    // --- 1. HARD GATE: TREND STRUCTURE (Max 30pts) ---
    const isBullTrend = ema9 > ema21;
    const isBearTrend = ema9 < ema21;
    if (isBullTrend) {
        score += 20; // Base Trend Points
        if (price > ema9) { score += 10; notes.push("Bull Struct"); }
    } else if (isBearTrend) {
        score += 20;
        if (price < ema9) { score += 10; notes.push("Bear Struct"); }
    } else {
        notes.push("Choppy Trend");
    }

    // --- 2. HARD GATE: VWAP CONTEXT WITH BUFFER (Max 25pts) ---
    const vwapBuffer = 0.0005; // 0.05% buffer to avoid noise
    const vwapDist = (price - vwap) / vwap;
    let vwapScore = 0;

    if (isBullTrend && vwapDist > vwapBuffer) {
        vwapScore += 20;
        notes.push("VWAP Clear");
    } else if (isBearTrend && vwapDist < -vwapBuffer) {
        vwapScore += 20;
        notes.push("VWAP Clear");
    } else {
        notes.push("VWAP Conflict");
    }
    
    // Slope Bonus
    if (isBullTrend && vwapSlope > 0) vwapScore += 5;
    else if (isBearTrend && vwapSlope < 0) vwapScore += 5;
    
    score += vwapScore;

    // --- 3. SOFT CONFIRM: MOMENTUM (Max 15pts) ---
    let momScore = 0;
    if (isBullTrend && macdHist > 0) momScore += 15;
    else if (isBearTrend && macdHist < 0) momScore += 15;
    else if (Math.abs(macdHist) < 0.1) momScore += 5; // Flat momentum is better than opposing
    score += momScore;

    // --- 4. SOFT CONFIRM: RSI REGIME (Max 10pts) ---
    if (isBullTrend && rsi > 45 && rsi < 75) score += 10;
    else if (isBearTrend && rsi < 55 && rsi > 25) score += 10;
    
    // --- 5. SOFT CONFIRM: INTERNALS (Max 10pts) ---
    // More flexible thresholds: ADD +/- 800, TICK +/- 200
    const add = marketInternals.add || 0;
    const tick = marketInternals.tick || 0;
    
    if (tickReliability === 'HIGH') {
        if (isBullTrend && add > -200 && tick > -200) score += 10;
        else if (isBearTrend && add < 200 && tick < 200) score += 10;
    } else {
        // If data is bad, give partial points to not kill the trade, but mention it
        score += 5;
        notes.push("Internals Ignored");
    }

    // --- 6. BONUS: NARROW SPREAD PENALTY/REWARD (Max 10pts) ---
    const emaGap = Math.abs(ema9 - ema21) / ema21;
    if (emaGap > 0.0005) score += 10; else notes.push("Narrow/Squeeze");

    // Tier Calculation
    let tier: 'A' | 'B' | 'C+' | 'C-' = 'C-';
    if (score >= config.consensus.tierA) tier = 'A'; // 75
    else if (score >= config.consensus.tierB) tier = 'B'; // 65
    else if (score >= config.consensus.tierCPlus) tier = 'C+'; // 55 (Scout)
    
    return { score, tier, breakdown: notes.join(', ') };
};

export const checkAggressionMode = (consensusTier: string, adx: number, regime: MarketRegime, config: SystemConfig): boolean => {
    const isTrending = regime === MarketRegime.TREND_UP || regime === MarketRegime.TREND_DOWN;
    // Lowered aggressive threshold slightly to align with new ADX settings
    return consensusTier === 'A' && adx >= config.adx.trendThreshold && isTrending;
};

export const determineSessionPhase = (timestamp: number): SessionPhase => {
  const dayStr = new Date(timestamp).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short' });
  if (dayStr === 'Sat' || dayStr === 'Sun') return SessionPhase.CLOSED;
  const nyTimeStr = new Date(timestamp).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false });
  const [h, m] = nyTimeStr.split(':').map(Number);
  const time = h * 100 + m;
  if (time < 930) return SessionPhase.PRE_MARKET;
  if (time >= 930 && time < 1030) return SessionPhase.OPEN;
  if (time >= 1030 && time < 1400) return SessionPhase.MID_DAY;
  if (time >= 1400 && time < 1500) return SessionPhase.LATE;
  if (time >= 1500 && time < 1600) return SessionPhase.POWER_HOUR;
  return SessionPhase.CLOSED;
};

export const determineRegime = (adx: number, bollingerBandwidth: number, ema9: number, ema21: number, price: number, config: SystemConfig): MarketRegime => {
  // Enhanced Regime Detection
  if (bollingerBandwidth < 0.0015) return MarketRegime.CHOP; // Extreme Squeeze = Chop until breakout

  const { chopThreshold, trendThreshold } = config.adx;
  const isEmaAligned = (ema9 > ema21 && price > ema9) || (ema9 < ema21 && price < ema9);
  
  if (adx < chopThreshold) return MarketRegime.CHOP;
  
  // Mixed Signals
  if (adx >= chopThreshold && !isEmaAligned) return MarketRegime.CHOP;
  
  if (ema9 > ema21 && price > ema9) return MarketRegime.TREND_UP;
  if (ema9 < ema21 && price < ema9) return MarketRegime.TREND_DOWN;
  
  return MarketRegime.CHOP; 
};
