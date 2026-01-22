
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { MarketData, TradePlan, SignalType, ActivePosition, ChatMessage, SessionPhase, SystemConfig, MarketContext, TradeRecord, BrainAnalysis } from '../types';
import { getTrades, saveTrade } from './db';

// --- KRİTİK DÜZELTME ---
// Global 'const ai = ...' satırı KALDIRILDI.
// Artık 'getAiClient' fonksiyonu ile ihtiyaç anında oluşturulacak.
const MODEL_NAME = 'gemini-3-flash-preview';

// --- QUOTA TRACKING ---
let apiRequestCount = 0;
let lastRequestTimestamp = 0;

export const getApiUsageStats = () => {
    return {
        count: apiRequestCount,
        lastRequest: lastRequestTimestamp
    };
};

const incrementApiCount = () => {
    apiRequestCount++;
    lastRequestTimestamp = Date.now();
};

// --- DYNAMIC CLIENT GENERATOR ---
// Bu fonksiyon, anahtarın nereden geleceğine (Ayarlar mı, .env mi) o an karar verir.
const getAiClient = (userApiKey?: string) => {
    // 1. Ayarlardaki Anahtar (Öncelikli)
    // 2. .env Dosyasındaki Anahtar
    const key = userApiKey || process.env.API_KEY;
    
    if (!key || key.trim() === '') {
        throw new Error("API_KEY_MISSING");
    }
    return new GoogleGenAI({ apiKey: key.trim() });
};

// --- CIRCUIT BREAKER STATE ---
let rateLimitCooldownUntil = 0; 

export const TOOLS: FunctionDeclaration[] = [
    { 
        name: 'getMarketStatus', 
        description: 'Piyasa fiyatı, değişim oranı ve teknik puanı getirir.',
        parameters: { type: Type.OBJECT, properties: {} } 
    },
    {
        name: 'getTickerData',
        description: 'Herhangi bir hisse senedi veya varlık için anlık fiyat ve teknik veri çeker. (Örn: AAPL, NVDA, BTC-USD, GOLD)',
        parameters: {
            type: Type.OBJECT,
            properties: {
                symbol: { type: Type.STRING, description: "Sembol (Örn: AAPL, BTC-USD)" }
            },
            required: ['symbol']
        }
    },
    { 
        name: 'setChartSettings', 
        description: 'Grafik üzerindeki indikatörleri (VWAP, EMA, Bollinger) açıp kapatır.',
        parameters: { 
            type: Type.OBJECT, 
            properties: { 
                indicator: { type: Type.STRING, description: "Hangi indikatör? (VWAP, EMA9, EMA21, ALL_OFF)" }, 
                visible: { type: Type.BOOLEAN, description: "Görünsün mü?" } 
            },
            required: ['indicator', 'visible']
        } 
    },
    { 
        name: 'setSystemMode', 
        description: 'Sistemin risk modunu (Agresif/Normal) değiştirir.',
        parameters: { 
            type: Type.OBJECT, 
            properties: { 
                mode: { type: Type.STRING, description: "AGGRESSIVE, DEFENSIVE veya NORMAL" }, 
                durationMinutes: { type: Type.NUMBER, description: "Kaç dakika sürsün?" } 
            },
            required: ['mode', 'durationMinutes']
        } 
    },
    {
        name: 'updateDashboardLayout',
        description: 'Ekranda hangi bilgi kutucuklarının (modüllerin) görüneceğini ayarlar.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                modulesToShow: { 
                    type: Type.ARRAY, 
                    items: { type: Type.STRING },
                    description: "Gösterilecek modüller: 'ALL', 'REGIME', 'INTERNALS', 'MOMENTUM', 'VOLATILITY', 'RISK', 'TIER', 'RSI', 'VWAP'"
                }
            },
            required: ['modulesToShow']
        }
    },
    {
        name: 'updateMarketContext',
        description: 'Kullanıcının verdiği manuel verileri (ADD, TICK, Gamma vb.) sisteme işler.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                add: { type: Type.NUMBER, description: "Manuel Advance-Decline Line değeri" },
                tick: { type: Type.NUMBER, description: "Manuel NYSE TICK değeri" },
                gammaLevel: { type: Type.NUMBER, description: "Önemli Gamma seviyesi (Pin)" },
                flushDetected: { type: Type.BOOLEAN, description: "Kurumsal satış (Flush) var mı?" }
            }
        }
    }
];

// --- HELPER: GENERATE SMART LOCAL PLAN (COST: 0$) ---
const generateLocalFallbackPlan = (marketData: MarketData, reason: string): TradePlan => {
    const score = marketData.indicators.technicalConsensus;
    let lean: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
    let pendingCondition = "";

    if (score >= 55) {
        lean = 'BULLISH';
        pendingCondition = "Fırsat Olabilir: Puan > 55 (Scout).";
    } else if (score <= 45) { 
        lean = 'BEARISH';
        pendingCondition = "Fırsat Olabilir: Puan < 45 (Scout).";
    } else {
        pendingCondition = "Piyasa yatay (Chop). İşlem fırsatı yok.";
    }

    let action = SignalType.WAIT;
    
    // Basit mekanik tetikleyiciler (AI kapalıysa)
    if (score >= 75) action = SignalType.BUY; // Tier A
    if (score <= 25) action = SignalType.SELL; 

    return {
        action,
        confidence: score,
        setupType: 'NONE',
        entry: marketData.price,
        stopLoss: marketData.price * (action === SignalType.BUY ? 0.995 : 1.005),
        target: marketData.price * (action === SignalType.BUY ? 1.005 : 0.995),
        reasoning: `${reason}`,
        veto: false,
        riskReward: 1.5,
        lean,
        pendingCondition,
        analysisSource: 'LOCAL_ALGO'
    };
};

const generateIntradayNarrative = (history: MarketData[], currentPrice: number): string => {
    if (!history || history.length === 0) return "Henüz gün içi veri yok.";

    let high = -Infinity;
    let low = Infinity;
    let highTime = "";
    let lowTime = "";
    const open = history[0].price;

    history.forEach(d => {
        if (d.price > high) {
            high = d.price;
            highTime = new Date(d.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
        }
        if (d.price < low) {
            low = d.price;
            lowTime = new Date(d.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
        }
    });

    const isNearHigh = currentPrice > high * 0.999;
    const isNearLow = currentPrice < low * 1.001;
    
    const midPoint = Math.floor(history.length / 2);
    const midPrice = history[midPoint]?.price || open;
    let trendDesc = "Yatay";
    if (currentPrice > midPrice && midPrice > open) trendDesc = "İstikrarlı Yükseliş";
    else if (currentPrice < midPrice && midPrice < open) trendDesc = "İstikrarlı Düşüş";
    else if (currentPrice > open && currentPrice < high) trendDesc = "Zirveden Dönüş (Pullback)";
    else if (currentPrice < open && currentPrice > low) trendDesc = "Dipten Dönüş (Bounce)";

    return `
    GÜN İÇİ HİKAYE (HISTORY):
    - Açılış: ${open}
    - Günün Zirvesi (HOD): ${high} (Saat: ${highTime})
    - Günün Dibi (LOD): ${low} (Saat: ${lowTime})
    - Mevcut Konum: ${isNearHigh ? 'ZİRVE ZORLANIYOR' : isNearLow ? 'DİP ZORLANIYOR' : 'ARA BÖLGEDE (Range)'}
    - Fiyat Yapısı: ${trendDesc}
    `;
};

// --- MAIN MARKET ANALYSIS ---
export const analyzeMarketWithGemini = async (
    marketData: MarketData, 
    activePosition: ActivePosition | null, 
    config: SystemConfig, 
    marketContext?: MarketContext,
    brainAnalysis?: BrainAnalysis
): Promise<TradePlan> => {
  const safeDefaultPlan = generateLocalFallbackPlan(marketData, "Analiz başlatılıyor...");

  // 1. DATA HEALTH CHECK
  if ((marketData.indicators.dataQuality as string) === 'STALE') {
      return { ...safeDefaultPlan, reasoning: `VERİ GECİKMESİ (${marketData.indicators.dataDelaySeconds} sn). PİYASA KAPALI OLABİLİR.`, veto: true };
  }

  // 2. CIRCUIT BREAKER CHECK (QUOTA COOL-DOWN)
  const remainingCooldown = rateLimitCooldownUntil - Date.now();
  if (remainingCooldown > 0) {
      const secondsLeft = Math.ceil(remainingCooldown / 1000);
      return generateLocalFallbackPlan(marketData, `Baron dinleniyor (Kota Doldu: ${secondsLeft}s).`);
  }

  // 3. SMART FILTER: Tasarruf Modu
  const score = marketData.indicators.technicalConsensus;
  const isFlush = marketData.indicators.flushDetected;
  
  const upperBarrier = config.aiBarrier?.upperScore ?? 65;
  const lowerBarrier = config.aiBarrier?.lowerScore ?? 35;

  const isBoringMarket = !activePosition && score > lowerBarrier && score < upperBarrier && !isFlush;
  
  if (isBoringMarket) {
      return generateLocalFallbackPlan(marketData, `Piyasa Nötr (${lowerBarrier}-${upperBarrier} Arası). Baron rahatsız edilmedi.`);
  }

  // --- INITIALIZE AI SAFELY (DYNAMIC) ---
  let ai: GoogleGenAI;
  try {
      // Dinamik Client Oluşturma
      ai = getAiClient(config.apiKey);
  } catch (e) {
      // Eğer anahtar yoksa çökme, yerel moda geç
      return { ...safeDefaultPlan, reasoning: "API Anahtarı bulunamadı. Lütfen Ayarlar panelinden giriniz veya .env dosyasını kontrol ediniz." };
  }

  const ind = marketData.indicators;
  
  const dataQualityNote = ind.dataQuality === 'SIMULATION' ? '(SIMÜLASYON)' : (ind.dataQuality === 'STALE' ? '(VERİ GECİKMELİ/KAPALI)' : '(CANLI)');
  let internals = `ADD:${ind.marketBreadth.advanceDecline} TICK:${ind.marketBreadth.tick}`;
  if (marketContext?.add) internals = `MANUEL_ADD:${marketContext.add}`;

  let breadthWarning = "";
  if (ind.marketBreadth.rspDivergence) {
      breadthWarning = "RSP DIVERGENCE (Riskli).";
  }
  
  let momentum = ind.macd.histogram > 0 ? "MACD:Bull" : "MACD:Bear";
  let posInfo = activePosition ? `POZ:${activePosition.type} PnL:${(marketData.price - activePosition.entryPrice).toFixed(1)}` : "NAKİT";

  let brainContext = "";
  if (brainAnalysis) {
      brainContext = `
        BİLİŞSEL DURUM (BRAIN):
        - Mental Durum: ${brainAnalysis.state}
        - Niyet Analizi: ${brainAnalysis.intent} (Trap?)
        - Zaman Fazı: ${brainAnalysis.timeFactor.phase} (${brainAnalysis.timeFactor.message})
        - Risk Çarpanı: ${brainAnalysis.psychology.riskAdjustment}
      `;
      
      if (brainAnalysis.state === 'FATIGUED') {
          return { 
              ...safeDefaultPlan, 
              veto: true, 
              vetoReason: "YORGUNLUK: Son işlemler başarısız. Baron koruma moduna geçti.", 
              brain: brainAnalysis 
          };
      }
  }

  const prompt = `
    GÖREV: SPX Trader (Baron). ${dataQualityNote}
    DURUM: ${posInfo}. Fiyat=${marketData.price}, Puan=${ind.technicalConsensus}.
    TEKNiK: ${momentum}. ${internals}. VWAP=${ind.vwap}.
    ORB (Açılış Aralığı): Yüksek=${marketData.levels.orh ?? 'Oluşuyor'}, Düşük=${marketData.levels.orl ?? 'Oluşuyor'}.
    GAP: ${marketData.levels.gap.toFixed(2)} puan.
    ${brainContext}
    
    UYARI: ${breadthWarning}
    
    KURALLAR:
    1. BRAIN CHECK: Eğer 'Bilişsel Durum' CAUTIOUS ise, sadece MÜKEMMEL (Tier A) setup varsa gir. Değilse WAIT ver.
    2. TRAP CHECK: Eğer 'Niyet Analizi' TRAP_LIKELY ise, fiyata aldanma, ters yöne işlem düşünme, sadece BEKLE.
    3. TIME CHECK: ${brainAnalysis?.timeFactor.phase === 'LUNCH_CHOP' ? "Şu an ÖĞLE SAATİ (CHOP). Breakout'lara güvenme. Reversal veya Range trade düşün." : "Zamanlama uygun."}
    
    ÇIKTI (JSON):
    {
      "action": "AL (CALL)" | "SAT (PUT)" | "BEKLE" | "CLOSE",
      "confidence": 0-100,
      "entry": number, "stopLoss": number, "target": number,
      "reasoning": "kısa net cümle",
      "lean": "BULLISH" | "BEARISH" | "NEUTRAL",
      "pendingCondition": "kısa tetik (scout için)",
      "positionManagement": { "suggestion": "HOLD"|"CLOSE_NOW", "message": "..." }
    }
  `;

  try {
    incrementApiCount(); 
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 300, 
        temperature: 0.2, 
      }
    });

    const text = response.text;
    if (!text) return safeDefaultPlan;

    const result = JSON.parse(text.trim().replace(/```json\n?|```/g, ''));
    return { ...safeDefaultPlan, ...result, analysisSource: 'GEMINI_AI', brain: brainAnalysis };

  } catch (error: any) {
    const errString = String(error) + (typeof error === 'object' ? JSON.stringify(error) : '');
    
    if (
        errString.includes('429') || 
        errString.includes('Quota') || 
        errString.includes('RESOURCE_EXHAUSTED')
    ) {
        rateLimitCooldownUntil = Date.now() + 120000; 
        return generateLocalFallbackPlan(marketData, "Baron mola verdi (Kota Limiti).");
    }

    if (errString.includes('API_KEY')) {
         return { ...safeDefaultPlan, reasoning: "API Anahtarı geçersiz." };
    }

    return generateLocalFallbackPlan(marketData, "Bağlantı sorunu.");
  }
};

// --- CHAT INTERFACE ---
export interface ChatResponse { text: string; toolCalls: any[]; }

export const chatWithGemini = async (
    message: string, 
    history: ChatMessage[], 
    marketData: MarketData, 
    activePosition: ActivePosition | null, 
    config: SystemConfig, 
    marketContext?: MarketContext,
    attachments?: { mimeType: string; data: string }[],
    brainAnalysis?: BrainAnalysis,
    marketHistory?: MarketData[]
): Promise<ChatResponse> => {
  
  let ai: GoogleGenAI;
  try {
      ai = getAiClient(config.apiKey);
  } catch (e) {
      return { text: "Patron, API Anahtarın eksik. Lütfen Ayarlar panelinden anahtarını gir veya .env dosyasını kontrol et.", toolCalls: [] };
  }
  
  if (Date.now() < rateLimitCooldownUntil) {
      const remaining = Math.ceil((rateLimitCooldownUntil - Date.now()) / 1000);
      return { text: `Patron, kota dolduğu için ${remaining} saniye sessiz kalmam lazım.`, toolCalls: [] };
  }

  const ind = marketData.indicators;
  const intradayStory = marketHistory ? generateIntradayNarrative(marketHistory, marketData.price) : "Geçmiş veri yok.";
  
  const brainContext = brainAnalysis ? `
    [BİLİŞSEL & PSİKOLOJİK DURUM]:
    - Piyasa Niyeti (Trap Detector): ${brainAnalysis.intent} ${brainAnalysis.intent === 'TRAP_LIKELY' ? '(!!! TUZAK İHTİMALİ !!!)' : ''}
    - Zaman Fazı: ${brainAnalysis.timeFactor.phase} (${brainAnalysis.timeFactor.message})
    - Mental Durum: ${brainAnalysis.state}
  ` : '';

  const promptText = `
    SEN: Baron (Trader & Baş Stratejist & Kahin).
    KULLANICI SORUSU: "${message}"
    
    MEVCUT PİYASA X-RAY:
    - Fiyat: ${marketData.price} (Değişim: %${marketData.change})
    - 5 Günlük Trend: ${ind.trend5Day}
    - Teknik Puan (Score): ${ind.technicalConsensus}/100
    - Internals: ADD ${ind.marketBreadth.advanceDecline}, TICK ${ind.marketBreadth.tick}
    - ORB (Açılış Bandı): Yüksek=${marketData.levels.orh ?? 'N/A'}, Düşük=${marketData.levels.orl ?? 'N/A'}
    - GAP: ${marketData.levels.gap.toFixed(2)} (Dün Kapanışa Göre Fark)
    
    ${intradayStory}

    ${brainContext}

    GÖREV:
    Kullanıcı senden "Gelecek Tahmini", "Saat X'te ne olur?" veya "Beklentin ne?" isterse:
    1. Sadece şu anki fiyata bakma. Yukarıdaki 'GÜN İÇİ HİKAYE' ve '5 Günlük Trend' verilerini kullan.
    2. Örn: "Sabah 5870 denendi (HOD) ama kırılmadı. Şu an düşüş trendindeyiz ve TICK zayıf. 9:30 açılışında 5850 desteğine bir sarkma (flush) bekliyorum." gibi detaylı, hikayeli analiz yap.
    3. Geçmişte (bugün içinde) denenen seviyeleri (HOD/LOD) referans ver. "Sabahki dibi tekrar test edebiliriz" de.
    4. "Google Search" ile makro haberleri de işin içine kat.

    ÖNEMLİ CEVAP KURALLARI:
    1. ASLA "Step 1", "Thinking Process" veya iç düşüncelerini yazıya dökme.
    2. Doğrudan patronla (kullanıcıyla) konuşur gibi, samimi ve net yanıt ver.
    3. Cevabın yarıda kesilmemesi için gereksiz teknik detayları atla, sonuca odaklan.
    
    BAĞLAM: "Google Search" aracın var. Haber/Makro sorulursa mutlaka kullan.
    ${attachments && attachments.length > 0 ? "NOT: Patron bir DOSYA/GÖRSEL gönderdi. Bunu da analize kat." : ""}
  `;
  
  const parts: any[] = [{ text: promptText }];
  if (attachments) {
      attachments.forEach(att => {
          parts.push({ inlineData: { mimeType: att.mimeType, data: att.data } });
      });
  }

  try {
    incrementApiCount(); 
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: { 
          tools: [ { functionDeclarations: TOOLS }, { googleSearch: {} } ], 
          maxOutputTokens: 2048 
      } 
    });
    
    let replyText = response.text || "Anlaşıldı.";
    if (response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
        replyText += "\n\n(Kaynaklar: Haber taraması yapıldı)";
    }

    return { text: replyText, toolCalls: response.functionCalls || [] };
  } catch (e: any) {
    if (String(e).includes('429')) rateLimitCooldownUntil = Date.now() + 120000;
    return { text: "Bağlantı hatası veya Kota sorunu.", toolCalls: [] };
  }
};

export const reviewTrade = async (trade: TradeRecord, marketData: MarketData, apiKey?: string) => {
  let ai: GoogleGenAI;
  try {
      ai = getAiClient(apiKey);
  } catch (e) { return; }

  if (Date.now() < rateLimitCooldownUntil) return;

  const prompt = `GÖREV: İşlem Analizi. İŞLEM: ${trade.type}, PNL: ${trade.pnl}. ÇIKTI JSON: { "lesson": "kısa ders", "aiReview": "kısa analiz" }`;

  try {
    incrementApiCount();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: { responseMimeType: "application/json", maxOutputTokens: 200 }
    });
    const result = JSON.parse(response.text?.trim().replace(/```json\n?|```/g, '') || '{}');
    await saveTrade({ ...trade, ...result });
  } catch (error: any) { }
};
