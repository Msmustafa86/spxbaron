
import { MarketData, SessionPhase, SystemConfig, MarketRegime, MarketContext } from '../types';
import { generateMarketSnapshot as generateSimulation } from './marketSimulator';
import { calculateRSI, calculateMACD, calculateBollinger, calculateADX, calculateConsensusScore, checkAggressionMode, detectCandlePatterns, analyzePriceStructure, calculateEMASeries, calculateVWAPSeries, calculateTrend5Day, calculatePivots, calculateFlushScore, determineRegime, calculateATR, analyzeBreadth, determineSessionPhase, calculateSlope, calculateOpeningRange } from './technicalAnalysis';

const YAHOO_DOMAINS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const PROXY_LIST = ['https://corsproxy.io/?', 'https://api.allorigins.win/raw?url='];
const SECTOR_SYMBOLS = ['XLF', 'XLK', 'XLE', 'XLV', 'XLI', 'XLY', 'XLP', 'XLU', 'XLRE', 'XLC', 'XLB', 'SPY', 'QQQ', 'IWM', 'DIA'];

let lastBreadthFetchTime = 0;
const BREADTH_CACHE_DURATION = 30 * 1000; 
const FETCH_TIMEOUT = 5000; 

// Cache for auxiliary data
let cachedBreadthData: { 
    vix: any; 
    tick: any; 
    add: number | null; 
    rsp: any; // Equal Weight S&P 500
    timestamp: number; 
} = { vix: null, tick: null, add: null, rsp: null, timestamp: 0 };

interface YahooChartResponse {
  chart: {
    result: Array<{
      meta: { regularMarketPrice: number; regularMarketChangePercent: number; previousClose: number; currency: string; symbol: string; };
      timestamp: number[];
      indicators: { quote: Array<{ open: number[]; high: number[]; low: number[]; close: number[]; volume: number[]; }>; };
    }>;
    error: any;
  };
}

const fetchWithTimeout = async (url: string, timeout: number = FETCH_TIMEOUT): Promise<Response> => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    try {
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(id);
        return response;
    } catch (e) { clearTimeout(id); throw e; }
};

// EXPORTED FOR AI USE
export const fetchYahooChart = async (symbol: string, range: '1d' | '5d' = '5d'): Promise<YahooChartResponse | null> => {
  const now = Date.now();
  const baseUrl = `https://${YAHOO_DOMAINS[0]}/v8/finance/chart`;
  const targetUrl = `${baseUrl}/${symbol}?interval=5m&range=${range}&includePrePost=false&useYfid=true&nocache=${now}`;
  try {
      const directRes = await fetchWithTimeout(targetUrl, 1500);
      if (directRes.ok) {
          const text = await directRes.text();
          const data = JSON.parse(text);
          if (data?.chart?.result) return data;
      }
  } catch(e) { }
  for (const proxyBase of PROXY_LIST) {
    try {
      const encodedUrl = encodeURIComponent(targetUrl);
      let fullUrl = proxyBase.includes('corsproxy.io') ? `${proxyBase}${targetUrl}` : `${proxyBase}${encodedUrl}`;
      if (!fullUrl.includes('_cb=')) fullUrl += (fullUrl.includes('?') ? '&' : '?') + `_cb=${now}`;
      const response = await fetchWithTimeout(fullUrl, FETCH_TIMEOUT);
      if (!response.ok) continue; 
      const text = await response.text();
      try {
          const data = JSON.parse(text);
          if (data?.chart?.result?.[0]?.meta) return data;
      } catch (e) { continue; }
    } catch (error) { continue; }
  }
  return null;
};

// NEW: Public Helper for AI to fetch any symbol
export const lookupSymbol = async (symbol: string) => {
    try {
        const data = await fetchYahooChart(symbol, '1d');
        if (!data?.chart?.result?.[0]) return { error: "Symbol not found or API error." };
        
        const res = data.chart.result[0];
        const quotes = res.indicators.quote[0];
        const validCloses = quotes.close.filter((c: any) => c !== null);
        
        // Simple Calc
        const current = res.meta.regularMarketPrice;
        const prev = res.meta.previousClose;
        const changePct = res.meta.regularMarketChangePercent || ((current - prev)/prev * 100);
        
        const rsi = calculateRSI(validCloses);
        
        return {
            symbol: res.meta.symbol,
            price: current,
            changePercent: changePct.toFixed(2) + "%",
            rsi: rsi.toFixed(1),
            volume: quotes.volume.reduce((a:number,b:number)=>a+(b||0),0),
            trend: changePct > 0.5 ? 'BULLISH' : changePct < -0.5 ? 'BEARISH' : 'FLAT'
        };
    } catch (e) {
        return { error: "Failed to fetch data." };
    }
};

const fetchSectorBreadth = async (): Promise<number | null> => {
    const symbols = SECTOR_SYMBOLS.join(',');
    const targetUrl = `https://${YAHOO_DOMAINS[0]}/v7/finance/quote?symbols=${symbols}`;
    for (const proxyBase of PROXY_LIST) {
        try {
            const encodedUrl = encodeURIComponent(targetUrl);
            let fullUrl = proxyBase.includes('corsproxy.io') ? `${proxyBase}${targetUrl}` : `${proxyBase}${encodedUrl}`;
            fullUrl += (fullUrl.includes('?') ? '&' : '?') + `_cb=${Date.now()}`;
            const response = await fetchWithTimeout(fullUrl, FETCH_TIMEOUT);
            if (!response.ok) continue;
            const text = await response.text();
            let data;
            try { data = JSON.parse(text); } catch (e) { continue; }
            if (data?.quoteResponse?.result) return calculateSectorADD(data.quoteResponse.result);
        } catch (e) { continue; }
    }
    return null;
};

const calculateSectorADD = (results: any[]): number => {
    if (!results || results.length === 0) return 0;
    let totalWeightedChange = 0;
    results.forEach((item: any) => {
        const change = item.regularMarketChangePercent || 0;
        let weight = 1;
        if (['SPY', 'QQQ', 'XLF', 'XLK'].includes(item.symbol)) weight = 1.5;
        totalWeightedChange += (change * weight);
    });
    const averageChange = totalWeightedChange / results.length;
    let calculatedADD = Math.floor(averageChange * 1000);
    calculatedADD = Math.max(-2800, Math.min(2800, calculatedADD));
    const jitter = Math.floor(Math.random() * 7) * (Math.random() > 0.5 ? 1 : -1);
    return calculatedADD + jitter;
};

const buildMarketDataFromIndex = (
    index: number, 
    price: number, 
    timestamp: number, 
    vix: number, 
    closes: number[], 
    highs: number[], 
    lows: number[], 
    volumes: number[], 
    opens: number[], 
    timestamps: number[],
    ema9s: number[], 
    ema21s: number[], 
    vwaps: number[], 
    config: SystemConfig, 
    trend5Day: 'BULLISH' | 'BEARISH' | 'FLAT', 
    pivots: { p: number, r1: number, s1: number, pdh: number, pdl: number }, 
    sectorADD: number | null, 
    yahooTick: number | null, 
    gammaData: { pin: number | null, source: 'ESTIMATED' | 'MANUAL' }, 
    prevClose: number, 
    vixChangePct: number, 
    breadthFreshness: 'FRESH' | 'CACHED', 
    isSpyFallback: boolean,
    rspChangePct: number | undefined,
    marketContext: MarketContext
): MarketData => {
    
    // --- STALE CHECK LOGIC ---
    const now = Date.now();
    const dataAgeSeconds = (now - timestamp * 1000) / 1000;
    const isStale = dataAgeSeconds > 300; // 5 minutes tolerance
    
    // Technicals
    const rsi = calculateRSI(closes.slice(0, index + 1));
    const macd = calculateMACD(closes.slice(0, index + 1));
    const bollinger = calculateBollinger(closes.slice(0, index + 1));
    const adx = calculateADX(highs.slice(0, index + 1), lows.slice(0, index + 1), closes.slice(0, index + 1));
    const atr = calculateATR(highs.slice(0, index + 1), lows.slice(0, index + 1), closes.slice(0, index + 1));
    const patterns = detectCandlePatterns(opens.slice(0, index + 1), highs.slice(0, index + 1), lows.slice(0, index + 1), closes.slice(0, index + 1));
    const recentTrend = analyzePriceStructure(highs.slice(0, index + 1), lows.slice(0, index + 1));
    const ema9 = ema9s[index], ema21 = ema21s[index], vwap = vwaps[index];
    const vwapSlope = calculateSlope(vwaps.slice(0, index + 1));
    
    // Regime
    const regime = determineRegime(adx, bollinger.width, ema9, ema21, price, config);
    
    // Tick Reliability Logic
    let tickReliability: 'HIGH' | 'LOW' = 'HIGH';
    if (yahooTick === 0 || yahooTick === null) tickReliability = 'LOW';

    const dailyChangePct = ((price - prevClose) / prevClose); 
    
    // Calculate Gap
    const gap = opens[0] - prevClose;

    // Calculate ORB (Opening Range Breakout)
    // Only pass timestamps up to current index
    const orb = calculateOpeningRange(highs.slice(0, index+1), lows.slice(0, index+1), timestamps.slice(0, index+1));

    // Breadth with RSP Divergence
    const syntheticBreadth = analyzeBreadth(dailyChangePct, vixChangePct, rsi, rspChangePct);
    
    // --- DATA FUSION ---
    let finalADD = marketContext.add ?? (sectorADD !== null ? sectorADD : syntheticBreadth.advanceDecline);
    let finalTick = marketContext.tick ?? ((yahooTick !== null && yahooTick !== 0) ? yahooTick : syntheticBreadth.tick);
    
    if (marketContext.tick !== undefined) tickReliability = 'HIGH';

    // Consensus
    const consensus = calculateConsensusScore(
        ema9, ema21, price, vwap, macd.histogram, rsi, config, vwapSlope, tickReliability,
        { add: finalADD, tick: finalTick }
    );
    
    const isAggressive = checkAggressionMode(consensus.tier, adx, regime, config);
    
    // --- SOURCE DETERMINATION FIX ---
    // If we are here, we have Price Data from Yahoo (or Fallback SPY).
    // Missing TICK/ADD should NOT mark the entire source as SIMULATION.
    let source: 'YAHOO_PROXY' | 'SIMULATION' | 'MANUAL' = 'YAHOO_PROXY';
    
    if (marketContext.add !== undefined || marketContext.tick !== undefined) source = 'MANUAL';
    else if (isSpyFallback) source = 'YAHOO_PROXY'; // Still real data, just mapped
    
    // Identify Breadth Source separately
    let breadthSource: 'YAHOO_PROXY' | 'SYNTHETIC' | 'MANUAL' = 'YAHOO_PROXY';
    if (marketContext.add !== undefined) breadthSource = 'MANUAL';
    else if (sectorADD === null && (yahooTick === null || yahooTick === 0)) breadthSource = 'SYNTHETIC';

    let breadthRegime = syntheticBreadth.breadthRegime;
    if (price > ema9 && finalADD < -500) breadthRegime = 'DIVERGENCE';
    
    const flushScore = calculateFlushScore(price, vwap, atr, rsi, finalTick, closes[index], opens[index], prevClose);
    const isFlush = flushScore > 60;
    const currentPhase = determineSessionPhase(timestamp * 1000);
    
    // --- QUALITY CHECK ---
    let dataQuality: 'VERIFIED' | 'STALE' | 'SIMULATION' = 'VERIFIED';
    
    // Only mark as SIMULATION if we are actually in the simulator (this function is skipped in simulator)
    // However, mark as STALE if data is old (Market Closed)
    if (isStale) dataQuality = 'STALE';

    return {
        price, change: 0, timestamp: timestamp * 1000, vix, volume: volumes[index],
        session: { phase: currentPhase, isMarketOpen: currentPhase !== SessionPhase.CLOSED },
        levels: { pdh: pivots.pdh, pdl: pivots.pdl, open: opens[0], gap, orh: orb.orh, orl: orb.orl }, 
        indicators: {
            rsi, macd: { value: macd.value, signal: macd.signal, histogram: macd.histogram },
            adx, trendStrength: adx > 25 ? 'STRONG' : 'WEAK', ema9, ema21, vwap, vwapSlope, atr,
            bollinger: { upper: bollinger.upper, lower: bollinger.lower, width: bollinger.width, percentB: bollinger.percentB, squeeze: bollinger.squeeze },
            regime: regime, 
            technicalConsensus: consensus.score, consensusTier: consensus.tier,
            isAggressive, decisionTrace: `[SCORING]: ${consensus.breakdown} | ADD=${finalADD} | Flush=${flushScore}`,
            dataQuality, 
            vixTrend: 'FLAT', patterns, recentTrend, trend5Day, 
            marketBreadth: { 
                advanceDecline: finalADD, 
                tick: finalTick, 
                breadthRegime, 
                source: breadthSource as any, 
                lastUpdated: cachedBreadthData.timestamp,
                rspDivergence: syntheticBreadth.rspDivergence,
                tickReliability
            },
            gamma: { pinLevel: gammaData.pin, exposure: 'NEUTRAL', source: gammaData.source as any },
            flushDetected: isFlush, flushScore,
            lastCandleTimestamp: timestamp * 1000,
            dataDelaySeconds: Math.floor(dataAgeSeconds)
        }
    };
}

export const getLatestMarketData = async (config: SystemConfig, marketContext: MarketContext, needHistory: boolean = false): Promise<{ data: MarketData; source: 'LIVE' | 'SIMULATION'; history?: MarketData[] }> => {
  if (config.useSimulation) {
      const simResult = generateSimulation(config, needHistory);
      return { source: 'SIMULATION', data: simResult.data, history: simResult.history };
  }
  try {
    const now = Date.now();
    const shouldFetchBreadth = (now - lastBreadthFetchTime) > BREADTH_CACHE_DURATION || lastBreadthFetchTime === 0;
    
    // Fetch Main Data
    let spxData = await fetchYahooChart('^GSPC', '5d');
    if (!spxData?.chart?.result?.[0]) spxData = await fetchYahooChart('^GSPC', '1d');
    
    // Fallback logic
    let isSpyFallback = false;
    let spyRatio = 10; 
    if (!spxData?.chart?.result?.[0]) {
         const spyData = await fetchYahooChart('SPY', '1d');
         if (spyData?.chart?.result?.[0]) { spxData = spyData; isSpyFallback = true; spyRatio = 10; }
    }
    
    // Breadth Fetch (Now includes RSP for Divergence Check)
    const breadthPromise = shouldFetchBreadth ? Promise.all([
        fetchYahooChart('^VIX', '1d'), 
        fetchYahooChart('^TICK', '1d'), 
        fetchSectorBreadth(),
        fetchYahooChart('RSP', '1d') // RSP Fetch Added
    ]) : Promise.resolve(null);
    
    const [breadthResults] = await Promise.all([breadthPromise]);
    
    if (breadthResults) {
        cachedBreadthData = { 
            vix: breadthResults[0], 
            tick: breadthResults[1], 
            add: breadthResults[2], 
            rsp: breadthResults[3],
            timestamp: now 
        };
        lastBreadthFetchTime = now;
    }
    
    if (!spxData?.chart?.result?.[0]) throw new Error("Invalid Yahoo Data Structure (SPX)");
    
    const spxResult = spxData.chart.result[0];
    let vixResult = cachedBreadthData.vix?.chart?.result?.[0];
    if (!vixResult) vixResult = { meta: { regularMarketPrice: 20.0, previousClose: 20.0, currency: 'USD', symbol: '^VIX' }, timestamp: [Date.now() / 1000], indicators: { quote: [{ close: [20], high: [20], low: [20], open: [20], volume: [0] }] } } as any;
    
    let currentPrice = spxResult.meta.regularMarketPrice;
    let previousClose = spxResult.meta.previousClose;
    if (isSpyFallback) { currentPrice *= spyRatio; previousClose *= spyRatio; }
    
    // RSP Calculation for Divergence
    let rspChangePct = undefined;
    if (cachedBreadthData.rsp?.chart?.result?.[0]?.meta) {
        const rspMeta = cachedBreadthData.rsp.chart.result[0].meta;
        rspChangePct = (rspMeta.regularMarketPrice - rspMeta.previousClose) / rspMeta.previousClose;
    }

    const quote = spxResult.indicators.quote[0];
    const timestamps = spxResult.timestamp;
    const validIndices = quote.close.map((val, idx) => (val !== null && val !== undefined ? idx : -1)).filter(idx => idx !== -1);
    if (validIndices.length < 5) throw new Error("Not enough valid data points");
    
    const mapVal = (v: number) => isSpyFallback ? v * spyRatio : v;
    const closes = validIndices.map(i => mapVal(quote.close[i]));
    const highs = validIndices.map(i => mapVal(quote.high[i]));
    const lows = validIndices.map(i => mapVal(quote.low[i]));
    const volumes = validIndices.map(i => quote.volume[i]);
    const opens = validIndices.map(i => mapVal(quote.open[i]));
    const validTimestamps = validIndices.map(i => timestamps[i] * 1000);
    
    const ema9s = calculateEMASeries(closes, 9);
    const ema21s = calculateEMASeries(closes, 21);
    // Updated VWAP with RTH Anchor Logic
    const vwaps = calculateVWAPSeries(closes, volumes, validTimestamps);
    
    const trend5Day = calculateTrend5Day(closes);
    const pdh = Math.max(...highs); 
    const pdl = Math.min(...lows);
    const pdc = closes[closes.length - 1]; 
    const pivotCalc = calculatePivots(pdh, pdl, pdc);
    const pivotData = { ...pivotCalc, pdh, pdl };
    
    const lastIndex = validIndices.length - 1;
    const currentVix = vixResult.meta.regularMarketPrice || 20;
    const prevVix = vixResult.meta.previousClose || 20;
    const vixChangePct = (currentVix - prevVix) / prevVix;
    const changePercent = ((currentPrice - previousClose) / previousClose) * 100;
    
    let yahooTick = 0;
    if (cachedBreadthData.tick?.chart?.result?.[0]?.meta?.regularMarketPrice) yahooTick = cachedBreadthData.tick.chart.result[0].meta.regularMarketPrice;
    
    const sectorADD = cachedBreadthData.add;
    const magnetLevel = Math.round(currentPrice / 25) * 25;
    const breadthFreshness = shouldFetchBreadth ? 'FRESH' : 'CACHED';
    
    const currentData = buildMarketDataFromIndex(
        lastIndex, currentPrice, timestamps[validIndices[lastIndex]], currentVix,
        closes, highs, lows, volumes, opens, validTimestamps, ema9s, ema21s, vwaps, config, trend5Day, pivotData, 
        sectorADD, yahooTick, { pin: magnetLevel, source: 'ESTIMATED' }, previousClose, vixChangePct,
        breadthFreshness, isSpyFallback, rspChangePct,
        marketContext // Pass context to builder
    );
    
    currentData.change = parseFloat(changePercent.toFixed(2));
    currentData.levels.open = opens[0]; 
    
    let history: MarketData[] = [];
    if (needHistory) {
        const start = Math.max(0, validIndices.length - 78);
        for(let i = start; i < validIndices.length; i++) {
             const histMagnet = Math.round(closes[i] / 25) * 25;
             // Context not applied to history to preserve raw data view
             history.push(buildMarketDataFromIndex(i, closes[i], timestamps[validIndices[i]], currentVix, closes, highs, lows, volumes, opens, validTimestamps, ema9s, ema21s, vwaps, config, trend5Day, pivotData, sectorADD, yahooTick, { pin: histMagnet, source: 'ESTIMATED' }, previousClose, 0, 'CACHED', isSpyFallback, rspChangePct, {}));
        }
    }
    
    return { source: 'LIVE', data: currentData, history };
  } catch (error) {
    console.error("Fetch Error:", error);
    throw new Error("LIVE_DATA_FAILED");
  }
};
