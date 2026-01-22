
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChatMessage, MarketData, ActivePosition, SystemConfig, ChartSettings, SystemOverride, DashboardLayout, MarketContext, BrainAnalysis } from '../types';
import { chatWithGemini, TOOLS } from '../services/geminiService';
import { saveChatMessage, getChatHistory, clearChatHistory, deleteChatMessage } from '../services/db';
import { lookupSymbol } from '../services/marketDataService';
import { Send, Bot, Mic, RefreshCw, Radio, Activity, Paperclip, X, FileText, Trash2, Database, Globe } from 'lucide-react';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";

interface Props {
  marketData: MarketData;
  activePosition: ActivePosition | null;
  config: SystemConfig;
  marketContext: MarketContext; 
  brainAnalysis: BrainAnalysis | null;
  history: MarketData[]; 
  onUpdateChartSettings: (settings: Partial<ChartSettings>) => void;
  onSystemOverride: (mode: SystemOverride['mode'], durationMinutes: number) => void;
  onUpdateLayout: (layout: Partial<DashboardLayout>) => void;
  onUpdateContext: (ctx: Partial<MarketContext>) => void; 
}

// --- AUDIO HELPERS ---
type RealtimeAudioMedia = { data: string; mimeType: string };

function encodePcm16Base64(data: Float32Array): RealtimeAudioMedia {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    int16[i] = s < 0 ? s * 32768 : s * 32767;
  }
  const u8 = new Uint8Array(int16.buffer);
  let bin = '';
  for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
  return { data: btoa(bin), mimeType: 'audio/pcm;rate=16000' };
}

function decodeAudioStr(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

// --- FILE HELPERS ---
interface Attachment {
    mimeType: string;
    data: string; // Base64
    name: string;
}

const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result as string;
            const base64 = result.split(',')[1];
            resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};

export const ChatInterface: React.FC<Props> = ({ marketData, activePosition, config, marketContext, brainAnalysis, history, onUpdateChartSettings, onSystemOverride, onUpdateLayout, onUpdateContext }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [memoryStatus, setMemoryStatus] = useState<'LOADING' | 'READY'>('LOADING');
  
  // LIVE API STATE
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isLiveConnecting, setIsLiveConnecting] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);

  // REFS
  const scrollRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef({ marketData, activePosition, config, marketContext, brainAnalysis, history });
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // LIVE API REFS
  const liveSessionRef = useRef<any>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  // --- INITIALIZATION ---
  useEffect(() => {
      const initMemory = async () => {
          try {
              const history = await getChatHistory();
              if (history.length > 0) {
                  setMessages(history);
              } else {
                  const welcomeMsg: ChatMessage = { 
                      id: 'init', 
                      sender: 'ai', 
                      text: 'Patron, hafıza modülüm aktif. Konuştuklarımızı ve bana öğrettiğin dosyaları unutmuyorum.', 
                      timestamp: Date.now() 
                  };
                  setMessages([welcomeMsg]);
                  saveChatMessage(welcomeMsg);
              }
          } catch (e) {
              console.error("Memory Load Error", e);
          } finally {
              setMemoryStatus('READY');
          }
      };
      initMemory();
  }, []);

  useEffect(() => {
    dataRef.current = { marketData, activePosition, config, marketContext, brainAnalysis, history };
  }, [marketData, activePosition, config, marketContext, brainAnalysis, history]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, attachments]); 

  useEffect(() => {
    return () => {
      disconnectLive();
    };
  }, []);

  const handleClearMemory = async () => {
      if (confirm("Baron'un hafızasını tamamen silmek istiyor musun Patron?")) {
          await clearChatHistory();
          const resetMsg: ChatMessage = {
              id: Date.now().toString(),
              sender: 'ai',
              text: 'Hafıza formatlandı Patron. Temiz bir sayfa açtık.',
              timestamp: Date.now()
          };
          setMessages([resetMsg]);
          await saveChatMessage(resetMsg);
      }
  };

  const handleDeleteMessage = async (id: string) => {
      if (confirm("Bu mesajı silmek istiyor musun?")) {
          await deleteChatMessage(id);
          setMessages(prev => prev.filter(m => m.id !== id));
      }
  };

  // --- TOOL EXECUTION LOGIC ---
  const handleToolCalls = async (toolCalls: any[]): Promise<any[]> => {
      const responses = [];
      const calls = toolCalls || [];
      for (const fc of calls) {
          if (fc.name === 'getMarketStatus') {
                const d = dataRef.current;
                const result = {
                    price: d.marketData.price,
                    change: d.marketData.change,
                    vix: d.marketData.vix,
                    tier: d.marketData.indicators.consensusTier,
                    dataQuality: d.marketData.indicators.dataQuality
                };
                responses.push({ id: fc.id, name: fc.name, response: { result } });
        
          } else if (fc.name === 'getTickerData') {
                const symbol = fc.args['symbol'] as string;
                const tickerData = await lookupSymbol(symbol);
                responses.push({ id: fc.id, name: fc.name, response: { result: tickerData } });
          
          } else if (fc.name === 'setChartSettings') {
                const indicator = fc.args['indicator'] as string;
                const visible = fc.args['visible'] as boolean;
                if (indicator === 'ALL_OFF') {
                    onUpdateChartSettings({ showVWAP: false, showEMA9: false, showEMA21: false });
                } else {
                    const key = indicator === 'VWAP' ? 'showVWAP' : indicator === 'EMA9' ? 'showEMA9' : 'showEMA21';
                    onUpdateChartSettings({ [key]: visible });
                }
                responses.push({ id: fc.id, name: fc.name, response: { result: "Chart updated successfully." } });
        
          } else if (fc.name === 'setSystemMode') {
                const mode = fc.args['mode'] as any;
                const duration = fc.args['durationMinutes'] as number;
                onSystemOverride(mode, duration);
                responses.push({ id: fc.id, name: fc.name, response: { result: `System mode set to ${mode} for ${duration} minutes.` } });
        
          } else if (fc.name === 'updateDashboardLayout') {
            const modules = fc.args['modulesToShow'] as string[];
            if (modules.includes('ALL')) {
                onUpdateLayout({
                    showRegime: true, showInternals: true, showMomentum: true, 
                    showVolatility: true, showRisk: true, showTier: true, 
                    showRSI: true, showSmartVWAP: true
                });
            } else {
                const newLayout: Partial<DashboardLayout> = {
                    showRegime: modules.includes('REGIME'),
                    showInternals: modules.includes('INTERNALS'),
                    showMomentum: modules.includes('MOMENTUM'),
                    showVolatility: modules.includes('VOLATILITY'),
                    showRisk: modules.includes('RISK'),
                    showTier: modules.includes('TIER'),
                    showRSI: modules.includes('RSI'),
                    showSmartVWAP: modules.includes('VWAP'),
                };
                onUpdateLayout(newLayout);
            }
            responses.push({ id: fc.id, name: fc.name, response: { result: `Dashboard layout reorganized.` } });
        
          } else if (fc.name === 'updateMarketContext') {
            const add = fc.args['add'] as number | undefined;
            const tick = fc.args['tick'] as number | undefined;
            const gammaLevel = fc.args['gammaLevel'] as number | undefined;
            const flushDetected = fc.args['flushDetected'] as boolean | undefined;

            const update: Partial<MarketContext> = {};
            if (add !== undefined) update.add = add;
            if (tick !== undefined) update.tick = tick;
            if (gammaLevel !== undefined) update.gammaLevel = gammaLevel;
            if (flushDetected !== undefined) update.flushMode = flushDetected;

            onUpdateContext(update);
            responses.push({ id: fc.id, name: fc.name, response: { result: `Market Context Updated.` } });
        }
      }
      return responses;
  };

  // --- LIVE API CONNECTION ---
  const connectLive = async () => {
    // 1. Ayarlardan gelen anahtara bak
    // 2. Yoksa .env anahtarina bak
    const apiKey = config.apiKey || process.env.API_KEY;

    if (!apiKey) {
       alert("API Anahtarı bulunamadı! Lütfen Ayarlar panelinden anahtarını gir.");
       return;
    }
    
    setIsLiveConnecting(true);
    
    try {
      const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      
      if (!inputContextRef.current) inputContextRef.current = new AudioContextClass({ sampleRate: 16000 });
      if (!outputContextRef.current) outputContextRef.current = new AudioContextClass({ sampleRate: 24000 });
      
      if (inputContextRef.current.state === 'suspended') await inputContextRef.current.resume();
      if (outputContextRef.current.state === 'suspended') await outputContextRef.current.resume();

      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } 
      });
      streamRef.current = stream;

      let resolveSession: (s: any) => void = () => {};
      const sessionDeferred = new Promise<any>((resolve) => {
          resolveSession = resolve;
      });

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            console.log("Live Session Opened");
            setIsLiveConnected(true);
            setIsLiveConnecting(false);
            
            if (!inputContextRef.current) return;
            const ctx = inputContextRef.current;
            const source = ctx.createMediaStreamSource(stream);
            const processor = ctx.createScriptProcessor(4096, 1, 1);
            
            processor.onaudioprocess = (e) => {
               const inputData = e.inputBuffer.getChannelData(0);
               const media = encodePcm16Base64(inputData);
               let sum = 0;
               for(let i=0; i<inputData.length; i+=50) sum += Math.abs(inputData[i]);
               setVolumeLevel(sum / (inputData.length/50) * 100);
               sessionDeferred.then(session => session.sendRealtimeInput({ media: media }));
            };
            
            source.connect(processor);
            processor.connect(ctx.destination);
            
            inputSourceRef.current = source;
            processorRef.current = processor;
            sessionDeferred.then(session => session.sendRealtimeInput([{ text: "Bağlantı kuruldu." }]));
          },
          onmessage: async (msg: LiveServerMessage) => {
            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData && outputContextRef.current) {
               const ctx = outputContextRef.current;
               const rawBytes = decodeAudioStr(audioData);
               const buffer = await decodeAudioData(rawBytes, ctx, 24000);
               
               const source = ctx.createBufferSource();
               source.buffer = buffer;
               source.connect(ctx.destination);
               
               const now = ctx.currentTime;
               const startTime = Math.max(now, nextStartTimeRef.current);
               source.start(startTime);
               nextStartTimeRef.current = startTime + buffer.duration;
               
               source.onended = () => { audioSourcesRef.current.delete(source); };
               audioSourcesRef.current.add(source);
            }

            if (msg.serverContent?.turnComplete && msg.serverContent?.inputTranscription) {
                 const text = msg.serverContent.inputTranscription.text;
                 if (text) {
                     setMessages(prev => [...prev, { id: Date.now().toString(), sender: 'user', text: "(Sesli) " + text, timestamp: Date.now() }]);
                 }
            }
            if (msg.serverContent?.turnComplete && msg.serverContent?.outputTranscription) {
                 const text = msg.serverContent.outputTranscription.text;
                 if (text) {
                     setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), sender: 'ai', text: "(Sesli) " + text, timestamp: Date.now() }]);
                 }
            }

            if (msg.toolCall) {
                const responses = await handleToolCalls(msg.toolCall.functionCalls || []);
                sessionDeferred.then(session => session.sendToolResponse({ functionResponses: responses }));
            }
          },
          onclose: () => { setIsLiveConnected(false); },
          onerror: (err) => { console.error("Live API Error", err); setIsLiveConnected(false); setIsLiveConnecting(false); }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
          tools: [{ functionDeclarations: TOOLS }, { googleSearch: {} }],
          inputAudioTranscription: {}, outputAudioTranscription: {}
        }
      });
      
      const session = await sessionPromise;
      resolveSession(session);
      liveSessionRef.current = session;

    } catch (e) {
      console.error("Connection Failed", e);
      alert("Bağlantı hatası: Mikrofon izni verildiğinden emin olun.");
      setIsLiveConnecting(false);
      setIsLiveConnected(false);
    }
  };

  const disconnectLive = () => {
     if (liveSessionRef.current) liveSessionRef.current = null;
     if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
     if (inputContextRef.current) { inputContextRef.current.close(); inputContextRef.current = null; }
     if (outputContextRef.current) { outputContextRef.current.close(); outputContextRef.current = null; }
     setIsLiveConnected(false);
     setIsLiveConnecting(false);
     setVolumeLevel(0);
  };

  const toggleLiveMode = () => {
      if (isLiveConnected || isLiveConnecting) disconnectLive(); else connectLive();
  };

  // --- FILE UPLOAD HANDLER ---
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          const filesArray = Array.from(e.target.files);
          const newAttachments: Attachment[] = [];
          
          for (const file of filesArray) {
              if (file.size > 5 * 1024 * 1024) { alert(`Dosya çok büyük: ${file.name}. Max 5MB.`); continue; }
              try {
                  const base64 = await readFileAsBase64(file);
                  newAttachments.push({ mimeType: file.type, data: base64, name: file.name });
              } catch (err) { console.error("File Read Error", err); }
          }
          setAttachments(prev => [...prev, ...newAttachments]);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
      setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // --- TEXT CHAT HANDLER ---
  const handleSendText = useCallback(async (forcedInput?: string) => {
    const textToSend = forcedInput || input;
    if (!textToSend.trim() && attachments.length === 0) return;

    const currentData = dataRef.current;
    const fileNote = attachments.length > 0 ? ` [${attachments.length} Dosya]` : '';
    const currentAttachments = [...attachments];

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend + fileNote,
      timestamp: Date.now(),
      attachments: currentAttachments 
    };

    setMessages(prev => [...prev, userMsg]);
    saveChatMessage(userMsg);

    if (!forcedInput) setInput('');
    setAttachments([]);
    setIsTyping(true);

    try {
      const response = await chatWithGemini(
          textToSend || (currentAttachments.length > 0 ? "Dosyayı incele." : ""), 
          messages, 
          currentData.marketData, 
          currentData.activePosition, 
          currentData.config,
          currentData.marketContext,
          currentAttachments,
          currentData.brainAnalysis || undefined, 
          currentData.history 
      );
      
      const aiMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: response.text,
        timestamp: Date.now()
      };
      
      setMessages(prev => [...prev, aiMsg]);
      saveChatMessage(aiMsg);

      if (response.toolCalls && response.toolCalls.length > 0) {
          await handleToolCalls(response.toolCalls); 
      }

    } catch (error) {
      console.error(error);
    } finally {
      setIsTyping(false);
    }
  }, [input, messages, attachments]); 

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSendText();
  };

  const triggerFileUpload = () => { fileInputRef.current?.click(); };
  const handleNewsScan = () => { handleSendText("Piyasadaki son gelişmeleri, makro ekonomik haberleri ve SPX'i etkileyen manşetleri tara. Özetle."); };

  return (
    <div className="flex flex-col h-[450px] w-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden mt-4 shadow-xl relative">
      {isLiveConnected && (
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-500 via-emerald-500 to-rose-500 animate-pulse z-30"></div>
      )}
      <div className="bg-slate-800 p-3 border-b border-slate-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg transition-colors ${isLiveConnected ? 'bg-rose-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.6)]' : 'bg-emerald-500/10 text-emerald-400'}`}>
                {isLiveConnected ? <Activity size={16} className="animate-pulse" /> : <Bot size={16} />}
            </div>
            <div>
                <span className="text-sm font-bold text-slate-200 block leading-none">Baron (Baş Stratejist)</span>
                <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        {isLiveConnected ? 'CANLI SES (Online)' : 'YAZILI İLETİŞİM'}
                        {isLiveConnecting && <RefreshCw size={8} className="animate-spin"/>}
                    </span>
                    {memoryStatus === 'READY' && (
                        <span className="text-[9px] text-indigo-400 bg-indigo-900/30 px-1 rounded flex items-center gap-1 border border-indigo-500/20">
                            <Database size={8} /> Hafıza Aktif
                        </span>
                    )}
                </div>
            </div>
        </div>
        
        <div className="flex items-center gap-2">
             <button
                onClick={handleClearMemory}
                className="p-1.5 rounded-lg bg-slate-700/50 hover:bg-rose-900/50 text-slate-400 hover:text-rose-400 transition-colors border border-transparent hover:border-rose-500/30"
                title="Tüm Hafızayı Temizle (Reset)"
             >
                 <Trash2 size={14} />
             </button>

             <button 
                onClick={toggleLiveMode}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-bold border transition-all ${
                    isLiveConnected 
                    ? 'bg-rose-600 text-white border-rose-500 shadow-lg shadow-rose-900/40 animate-pulse' 
                    : isLiveConnecting 
                        ? 'bg-yellow-600 text-white border-yellow-500'
                        : 'bg-slate-700 text-slate-300 border-slate-600 hover:bg-slate-600'
                }`}
             >
                {isLiveConnected ? <Radio size={12} className="animate-ping" /> : <Mic size={12} />}
                {isLiveConnected ? 'BAĞLANTIYI KES' : isLiveConnecting ? 'BAĞLANILIYOR...' : 'CANLI SOHBET'}
             </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth relative">
        {isLiveConnected && (
             <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none">
                 <div className="w-32 h-32 bg-emerald-500 rounded-full blur-3xl animate-pulse" style={{ transform: `scale(${1 + volumeLevel/50})` }}></div>
             </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex group ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`relative max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm flex flex-col gap-2 ${
              msg.sender === 'user' 
                ? 'bg-emerald-600 text-white rounded-br-none' 
                : 'bg-slate-800 text-slate-300 rounded-bl-none border border-slate-700'
            }`}>
              <div>{msg.text}</div>

              {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex gap-2 mt-2 pt-2 border-t border-white/20 overflow-x-auto">
                      {msg.attachments.map((att: any, idx: number) => (
                          <div key={idx} className="w-12 h-12 rounded bg-black/20 flex-shrink-0 flex items-center justify-center overflow-hidden border border-white/10">
                              {att.mimeType.startsWith('image/') ? (
                                  <img src={`data:${att.mimeType};base64,${att.data}`} className="w-full h-full object-cover" />
                              ) : (
                                  <FileText size={20} className="opacity-70" />
                              )}
                          </div>
                      ))}
                  </div>
              )}

              <button 
                  onClick={() => handleDeleteMessage(msg.id)}
                  className={`absolute -top-2 ${msg.sender === 'user' ? '-left-2' : '-right-2'} p-1 rounded-full bg-slate-700 text-slate-400 hover:text-rose-400 hover:bg-slate-900 shadow-md opacity-0 group-hover:opacity-100 transition-opacity`}
                  title="Bu mesajı sil"
              >
                  <X size={10} />
              </button>
            </div>
          </div>
        ))}
        {isTyping && (
          <div className="flex justify-start">
            <div className="bg-slate-800 rounded-2xl px-4 py-3 border border-slate-700 flex gap-1">
              <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce"></span>
              <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce delay-75"></span>
              <span className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce delay-150"></span>
            </div>
          </div>
        )}
      </div>

      {attachments.length > 0 && (
          <div className="px-3 py-2 bg-slate-900 border-t border-slate-800 flex gap-2 overflow-x-auto">
              {attachments.map((att, idx) => (
                  <div key={idx} className="relative group shrink-0">
                      <div className="w-16 h-16 rounded bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden">
                          {att.mimeType.startsWith('image/') ? (
                              <img src={`data:${att.mimeType};base64,${att.data}`} alt="preview" className="w-full h-full object-cover" />
                          ) : (
                              <FileText className="text-slate-400" size={24} />
                          )}
                      </div>
                      <button onClick={() => removeAttachment(idx)} className="absolute -top-1 -right-1 bg-rose-500 rounded-full p-0.5 text-white shadow-md hover:bg-rose-400">
                          <X size={10} />
                      </button>
                  </div>
              ))}
          </div>
      )}

      <div className={`p-3 bg-slate-800/50 border-t border-slate-700 ${isLiveConnected ? 'opacity-50 pointer-events-none grayscale' : ''}`}>
        <div className="flex items-center gap-2 bg-slate-900 rounded-xl px-2 border border-slate-700 focus-within:border-emerald-500/50 transition-colors">
          <button onClick={handleNewsScan} disabled={isLiveConnected} className="p-2 text-indigo-400 hover:text-white transition-colors disabled:opacity-50" title="Dünya Haberlerini Tara">
             <Globe size={18} />
          </button>
          
          <button onClick={triggerFileUpload} disabled={isLiveConnected} className="p-2 text-slate-400 hover:text-white transition-colors disabled:opacity-50" title="Dosya Yükle">
             <Paperclip size={18} />
          </button>
          <input type="file" ref={fileInputRef} className="hidden" accept="image/*,application/pdf" onChange={handleFileSelect} multiple />
          <input 
            type="text" 
            className="flex-1 bg-transparent py-3 px-2 text-sm text-white focus:outline-none placeholder:text-slate-600"
            placeholder={isLiveConnected ? "Sesli görüşme aktif..." : attachments.length > 0 ? "Dosya hakkında yorum ekle..." : "Mesaj yaz..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLiveConnected}
          />
          <button 
             onClick={() => handleSendText()} 
             disabled={isLiveConnected || (!input.trim() && attachments.length === 0)}
             className="p-2 bg-emerald-500 rounded-lg text-slate-900 hover:bg-emerald-400 transition-colors shadow-lg shadow-emerald-900/20 disabled:opacity-50 disabled:bg-slate-700 disabled:text-slate-500 disabled:shadow-none"
          >
            <Send size={16} />
          </button>
        </div>
        {isLiveConnected && (
            <div className="text-[10px] text-center text-rose-400 mt-1 font-bold animate-pulse">
                SESLİ MOD AKTİF - DİNLİYORUM...
            </div>
        )}
      </div>
    </div>
  );
};
