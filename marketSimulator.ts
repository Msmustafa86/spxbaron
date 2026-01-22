import { MarketData, SessionPhase, MarketRegime, SystemConfig } from '../types';
import { checkAggressionMode, analyzeBreadth, calculateEMASeries, calculateVWAPSeries } from './technicalAnalysis';
import { DEFAULT_CONFIG } from './settingsService';

const INITIAL_PRICE = 5870.50;
const OPENING_PRICE = 5845.00; 
let currentPrice = INITIAL_PRICE;
let currentVix = 16.50;
let timeStep = 0;
let priceHistory: number[] = [];
let volumeHistory: number[] = [];
let timestampHistory: number[] = [];

export const generateMarketSnapshot = (config: SystemConfig = DEFAULT_CONFIG, generateHistory: boolean = false): { data: MarketData, history?: MarketData[] } => {
  if (generateHistory && priceHistory.length === 0) {
      const history: MarketData[] = [];
      let tempPrice = INITIAL_PRICE - (Math.random() * 20);
      let tempVix = 16.50;
      
      // Initialize histories
      priceHistory = [];
      volumeHistory = [];
      timestampHistory = [];

      for(let i=0; i<50; i++) {
          const vol = (tempVix / 100 / Math.sqrt(252 * 390)) * 2.5;
          tempPrice += (Math.random() - 0.45) * vol * tempPrice;
          priceHistory.push(tempPrice);
          volumeHistory.push(Math.floor(Math.random() * 100000) + 500000);
          timestampHistory.push(Date.now() - ((50 - i) * 5000));
      }
      currentPrice = tempPrice; 
      const ema9s = calculateEMASeries(priceHistory, 9);
      const ema21s = calculateEMASeries(priceHistory, 21);
      const vwaps = calculateVWAPSeries(priceHistory, volumeHistory, timestampHistory);
      for(let i=0; i<50; i++) {
          const now = timestampHistory[i];
          history.push({
              price: priceHistory[i],
              change: 0,
              timestamp: now,
              vix: tempVix,
              volume: volumeHistory[i],
              session: { phase: SessionPhase.MID_DAY, isMarketOpen: true },
              levels: { pdh: 0, pdl: 0, open: 0, gap: 0, orh: null, orl: null },
              indicators: {
                  rsi: 50,
                  macd: { value:0, signal:0, histogram:0 },
                  adx: 20,
                  trendStrength: 'WEAK',
                  ema9: ema9s[i],
                  ema21: ema21s[i],
                  vwap: vwaps[i],
                  vwapSlope: 0,
                  atr: 0,
                  bollinger: { upper:0, lower:0, width:0, percentB:0, squeeze:false },
                  regime: MarketRegime.NORMAL,
                  technicalConsensus: 50,
                  consensusTier: 'C-',
                  isAggressive: false,
                  decisionTrace: '',
                  dataQuality: 'SIMULATION',
                  vixTrend: 'FLAT',
                  patterns: [],
                  recentTrend: '',
                  trend5Day: 'BULLISH', 
                  marketBreadth: { advanceDecline: 0, tick: 0, breadthRegime: 'NEUTRAL', source: 'SIMULATION', rspDivergence: false, tickReliability: 'HIGH' },
                  gamma: { pinLevel: null, exposure: 'NEUTRAL', source: 'ESTIMATED' },
                  flushDetected: false,
                  flushScore: 0,
                  lastCandleTimestamp: now,
                  dataDelaySeconds: 0
              }
          });
      }
      return { data: history[history.length-1], history };
  }
  timeStep++;
  const now = Date.now();
  const volatility = (currentVix / 100 / Math.sqrt(252 * 390)) * 2.5; 
  const tickChange = (Math.random() - 0.45) * volatility * currentPrice; 
  currentPrice += tickChange;
  
  priceHistory.push(currentPrice);
  const currentVol = Math.floor(Math.random() * 100000) + 500000;
  volumeHistory.push(currentVol);
  timestampHistory.push(now);

  if (priceHistory.length > 200) { 
      priceHistory.shift(); 
      volumeHistory.shift(); 
      timestampHistory.shift(); 
  }

  const dailyChangePercent = ((currentPrice - OPENING_PRICE) / OPENING_PRICE) * 100;
  
  // FIX: Properly calculate VIX Change Pct
  const prevVix = currentVix;
  const vixChange = (Math.random() - 0.5) * 0.5;
  currentVix += vixChange;
  const vixChangePct = prevVix === 0 ? 0 : (currentVix - prevVix) / prevVix;

  const rsi = 50 + 30 * Math.sin(timeStep * 0.1) + (Math.random() * 10 - 5);
  const adx = 20 + Math.abs(Math.sin(timeStep * 0.05) * 20); 
  let trendStrength: 'WEAK' | 'MODERATE' | 'STRONG' | 'EXTREME' = 'WEAK';
  if (adx > config.adx.strongThreshold) trendStrength = 'EXTREME';
  else if (adx > config.adx.trendThreshold) trendStrength = 'STRONG';
  else if (adx > 15) trendStrength = 'MODERATE';
  const ema9s = calculateEMASeries(priceHistory, 9);
  const ema21s = calculateEMASeries(priceHistory, 21);
  const vwaps = calculateVWAPSeries(priceHistory, volumeHistory, timestampHistory);
  const ema9 = ema9s[ema9s.length - 1];
  const ema21 = ema21s[ema21s.length - 1];
  const vwap = vwaps[vwaps.length - 1];
  const vwapSlope = parseFloat(((Math.random() - 0.5) * 0.2).toFixed(4));
  const macdHist = (Math.sin(timeStep * 0.05) - Math.sin(timeStep * 0.05 - 0.5)) * 2;
  const bollingerWidth = 0.004;
  
  let regime = MarketRegime.NORMAL;
  if (bollingerWidth < 0.0015) regime = MarketRegime.EXPLOSIVE;
  else if (adx < config.adx.chopThreshold) regime = MarketRegime.CHOP;
  else if (ema9 > ema21 && currentPrice > ema9) regime = MarketRegime.TREND_UP;
  else if (ema9 < ema21 && currentPrice < ema9) regime = MarketRegime.TREND_DOWN;
  
  let consensus = 50;
  if (regime === MarketRegime.TREND_UP) consensus += 30;
  if (regime === MarketRegime.TREND_DOWN) consensus -= 30;
  consensus = Math.max(0, Math.min(100, consensus + (Math.random() * 20 - 10)));
  let tier: 'A' | 'B' | 'C+' | 'C-' = 'C-';
  if (consensus >= config.consensus.tierA) tier = 'A';
  else if (consensus >= config.consensus.tierB) tier = 'B';
  else if (consensus >= config.consensus.tierCPlus) tier = 'C+';
  const isAggressive = checkAggressionMode(tier, adx, regime, config);
  const mockPatterns = Math.random() > 0.8 ? ["Morning Star (Strong Buy)"] : [];
  
  // Pass RSI to analyzeBreadth
  const breadth = analyzeBreadth(dailyChangePercent, vixChangePct, rsi);

  return {
    data: {
      price: parseFloat(currentPrice.toFixed(2)),
      change: parseFloat(dailyChangePercent.toFixed(2)),
      timestamp: now,
      vix: parseFloat(currentVix.toFixed(2)),
      volume: currentVol,
      session: { phase: SessionPhase.MID_DAY, isMarketOpen: true },
      levels: { pdh: INITIAL_PRICE * 1.01, pdl: INITIAL_PRICE * 0.99, open: OPENING_PRICE, gap: 0, orh: null, orl: null },
      indicators: {
        rsi: parseFloat(rsi.toFixed(1)),
        macd: { value: Math.sin(timeStep * 0.05) * 2, signal: Math.sin(timeStep * 0.05 - 0.5) * 2, histogram: parseFloat(macdHist.toFixed(2)) },
        adx: parseFloat(adx.toFixed(2)),
        trendStrength: trendStrength,
        ema9: parseFloat(ema9.toFixed(2)),
        ema21: parseFloat(ema21.toFixed(2)),
        vwap: parseFloat(vwap.toFixed(2)),
        vwapSlope: vwapSlope,
        atr: 12.5 + (currentVix / 2),
        bollinger: { upper: currentPrice * 1.002, lower: currentPrice * 0.998, width: bollingerWidth, percentB: 0.5, squeeze: false },
        regime: regime,
        technicalConsensus: Math.floor(consensus),
        consensusTier: tier,
        isAggressive: isAggressive,
        decisionTrace: `[SIM_MODE] -> [TIER:${tier}]`,
        dataQuality: 'SIMULATION',
        vixTrend: 'FLAT',
        patterns: mockPatterns,
        recentTrend: "Strong Bullish Structure (HH/HL)",
        trend5Day: 'BULLISH',
        marketBreadth: { ...breadth, source: 'SIMULATION', tickReliability: 'HIGH' },
        gamma: { pinLevel: null, exposure: 'NEUTRAL', source: 'ESTIMATED' },
        flushDetected: false,
        flushScore: 0,
        lastCandleTimestamp: now,
        dataDelaySeconds: 0
      }
    }
  };
};