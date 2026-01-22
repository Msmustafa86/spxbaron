
import { BrainAnalysis, MarketData, TradeRecord, SessionPhase } from '../types';

// --- PSYCHOLOGY TIPS DATABASE ---
const TIPS = [
    "İşlem yapmamak da bir pozisyondur. Sabır en büyük edge'dir.",
    "Piyasa her zaman haklıdır. Egonu kapıda bırak.",
    "Kaybetmek oyunun parçası. Önemli olan, kayıpları küçük tutmak.",
    "FOMO, hesabını sıfırlamanın en hızlı yoludur.",
    "Büyük hareketleri yakalamak için küçük hareketleri feda et.",
    "Bir planın yoksa, başkasının planının parçasısındır.",
    "İntikam trade'i (Revenge Trade) sadece komisyoncuya kazandırır.",
    "Trend senin dostundur, ta ki dönene kadar.",
    "Bugün para kaybetmemek de kârdır.",
    "Ekran başından kalkmak bazen en iyi stratejidir."
];

// 1. TEMPORAL INTELLIGENCE (Zaman Algısı)
export const analyzeTimeFactor = (timestamp: number): BrainAnalysis['timeFactor'] => {
    // NY Time Logic
    const date = new Date(timestamp);
    const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false });
    const [h, m] = formatter.format(date).split(':').map(Number);
    const minutes = h * 60 + m; // Total minutes from midnight

    // 09:30 = 570 mins
    // 10:30 = 630 mins
    // 12:00 = 720 mins
    // 13:30 = 810 mins
    // 15:00 = 900 mins
    // 16:00 = 960 mins

    if (minutes < 570) return { phase: "PRE-MARKET", multiplier: 0.5, message: "Hacim düşük, dikkat." };
    if (minutes < 630) return { phase: "OPENING_RANGE", multiplier: 1.2, message: "Volatilite yüksek (ORB)." }; // High opportunity
    if (minutes < 720) return { phase: "AM_TREND", multiplier: 1.0, message: "Trend takibi için ideal." };
    if (minutes < 810) return { phase: "LUNCH_CHOP", multiplier: 0.7, message: "Öğle molası, testere riski." }; // Lower confidence
    if (minutes < 900) return { phase: "PM_SESSION", multiplier: 1.0, message: "Öğleden sonra trendi." };
    if (minutes < 960) return { phase: "POWER_HOUR", multiplier: 1.3, message: "Kapanış hareketleri (Sert)." }; // High opportunity
    return { phase: "AFTER_HOURS", multiplier: 0.5, message: "Piyasa kapalı." };
};

// 2. FATIGUE ENGINE (Yorgunluk Analizi)
export const checkFatigue = (trades: TradeRecord[]): BrainAnalysis['fatigue'] => {
    // Sort by new to old
    const recent = [...trades].sort((a, b) => b.timestamp - a.timestamp).slice(0, 3);
    
    if (recent.length === 0) return { consecutiveLosses: 0, isBurnout: false };

    let losses = 0;
    for (const t of recent) {
        if (t.pnl && t.pnl < 0) losses++;
        else break; // Streak broken
    }

    return {
        consecutiveLosses: losses,
        isBurnout: losses >= 2 // Stop if 2 losses in a row
    };
};

// 3. MARKET INTENT (Niyet Okuma / Tuzak Dedektörü)
export const analyzeIntent = (data: MarketData): BrainAnalysis['intent'] => {
    const priceChange = data.change; // % change
    const vixChange = data.indicators.vixTrend === 'RISING' ? 1 : data.indicators.vixTrend === 'FALLING' ? -1 : 0;
    const vol = data.volume;
    
    // Trap Detection: Price UP + VIX UP (Fear is rising with price? Weird.)
    if (priceChange > 0.2 && vixChange > 0) return 'TRAP_LIKELY';
    
    // Trap Detection: Price DOWN + VIX DOWN (Complacency?)
    if (priceChange < -0.2 && vixChange < 0) return 'TRAP_LIKELY';

    // Low Volume Drift
    // Note: In a real system we'd compare to average volume. 
    // Here we use a heuristic based on ADX (low trend strength)
    if (data.indicators.adx < 15) return 'LOW_VOLUME_DRIFT';

    return 'REAL_MOVE';
};

// MASTER BRAIN FUNCTION
export const runCognitiveAnalysis = (marketData: MarketData, tradeHistory: TradeRecord[]): BrainAnalysis => {
    const timeAnalysis = analyzeTimeFactor(marketData.timestamp);
    const fatigueAnalysis = checkFatigue(tradeHistory);
    const intentAnalysis = analyzeIntent(marketData);
    
    let state: BrainAnalysis['state'] = 'FOCUSED';
    let riskAdj = 1.0;

    // State Logic
    if (fatigueAnalysis.isBurnout) {
        state = 'FATIGUED';
        riskAdj = 0.0; // Stop Trading
    } else if (intentAnalysis === 'TRAP_LIKELY' || timeAnalysis.phase === 'LUNCH_CHOP') {
        state = 'CAUTIOUS';
        riskAdj = 0.5; // Half Size
    } else if (timeAnalysis.phase === 'PRE-MARKET' || timeAnalysis.phase === 'AFTER_HOURS') {
        state = 'WAITING';
        riskAdj = 0.0;
    }

    // "Silent Teacher" Selection
    // Pick a random tip, or specific one based on state
    let tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    if (state === 'FATIGUED') tip = "Arka arkaya kayıplar zihnini bulandırır. Mola ver.";
    if (state === 'CAUTIOUS') tip = "Şartlar mükemmel değilse, kenarda bekle.";

    return {
        state,
        intent: intentAnalysis,
        timeFactor: timeAnalysis,
        fatigue: fatigueAnalysis,
        psychology: {
            tip,
            riskAdjustment: riskAdj
        }
    };
};
