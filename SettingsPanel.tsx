
import React, { useState } from 'react';
import { SystemConfig } from '../types';
import { saveSettings, resetSettings } from '../services/settingsService';
import { Save, RotateCcw, X, Sliders, MonitorPlay, Brain, Volume2, VolumeX, Key } from 'lucide-react';

interface Props {
  config: SystemConfig;
  onSave: (newConfig: SystemConfig) => void;
  onClose: () => void;
}

export const SettingsPanel: React.FC<Props> = ({ config, onSave, onClose }) => {
  const [localConfig, setLocalConfig] = useState<SystemConfig>(config);
  const [showKey, setShowKey] = useState(false);

  const handleChange = (section: Exclude<keyof SystemConfig, 'useSimulation' | 'audioAlerts' | 'apiKey'>, key: string, value: string) => {
    setLocalConfig(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: parseFloat(value) || 0
      }
    }));
  };

  const handleApiKeyChange = (val: string) => {
      setLocalConfig(prev => ({ ...prev, apiKey: val }));
  };

  const handleToggleSim = (checked: boolean) => {
      setLocalConfig(prev => ({ ...prev, useSimulation: checked }));
  };

  const handleToggleAudio = (checked: boolean) => {
      setLocalConfig(prev => ({ ...prev, audioAlerts: checked }));
  };

  const handleSave = () => {
    saveSettings(localConfig);
    onSave(localConfig);
    onClose();
  };

  const handleReset = () => {
    const defaults = resetSettings();
    setLocalConfig(defaults);
    onSave(defaults);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-850 rounded-t-2xl">
          <div className="flex items-center gap-2 text-emerald-400">
            <Sliders size={20} />
            <h2 className="font-bold text-lg tracking-wide">Sistem Ayarları</h2>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 no-scrollbar">
          
          {/* API KEY SECTION */}
          <div className="bg-indigo-900/20 p-4 rounded-lg border border-indigo-500/30">
              <div className="flex items-center gap-2 mb-2 text-indigo-400">
                  <Key size={16} />
                  <h3 className="text-sm font-bold uppercase tracking-widest">GEMINI API ANAHTARI</h3>
              </div>
              <div className="relative">
                  <input 
                      type={showKey ? "text" : "password"}
                      value={localConfig.apiKey}
                      onChange={(e) => handleApiKeyChange(e.target.value)}
                      className="w-full bg-slate-900 border border-indigo-500/30 rounded p-2 text-sm text-indigo-300 focus:border-indigo-400 outline-none font-mono"
                      placeholder="AIza..."
                  />
                  <button 
                      onClick={() => setShowKey(!showKey)}
                      className="absolute right-2 top-2 text-[10px] text-slate-500 hover:text-white uppercase font-bold"
                  >
                      {showKey ? "GİZLE" : "GÖSTER"}
                  </button>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
                  Anahtar sadece bu tarayıcıda (Local Storage) saklanır. .env dosyasına gerek yoktur.
              </p>
          </div>

          {/* Main Toggles Grid */}
          <div className="grid grid-cols-2 gap-4 mb-2">
             {/* Data Source Settings */}
            <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <MonitorPlay size={16} className={localConfig.useSimulation ? 'text-yellow-400' : 'text-slate-400'} />
                        <div>
                            <h3 className="text-xs font-bold text-slate-200">Simülasyon</h3>
                        </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input 
                            type="checkbox" 
                            className="sr-only peer" 
                            checked={localConfig.useSimulation}
                            onChange={(e) => handleToggleSim(e.target.checked)}
                        />
                        <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-yellow-600"></div>
                    </label>
                </div>
            </div>

            {/* Audio Alert Settings */}
            <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        {localConfig.audioAlerts ? <Volume2 size={16} className="text-emerald-400" /> : <VolumeX size={16} className="text-slate-400" />}
                        <div>
                            <h3 className="text-xs font-bold text-slate-200">Sesli Uyarı</h3>
                        </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input 
                            type="checkbox" 
                            className="sr-only peer" 
                            checked={localConfig.audioAlerts}
                            onChange={(e) => handleToggleAudio(e.target.checked)}
                        />
                        <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                </div>
            </div>
          </div>
          
          {localConfig.useSimulation && (
                 <div className="mb-4 text-[10px] text-yellow-500 bg-yellow-900/20 p-2 rounded border border-yellow-500/20">
                     DİKKAT: Simülasyon açık. Gerçek veri kesilirse sistem sanal veri üretir. Gerçek işlem yaparken KAPATIN.
                 </div>
           )}

          {/* AI Barrier (Smart Throttle) Settings */}
          <div className="space-y-3">
             <div className="flex items-center gap-2 border-b border-slate-800 pb-1">
                 <Brain size={14} className="text-indigo-400" />
                 <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">AI Tasarruf Bariyeri</h3>
             </div>
             <p className="text-[10px] text-slate-500 mb-2">
                 Baron (AI) sadece puan bu aralığın DIŞINA çıkarsa çağrılır. Arada kalırsa Yerel Algoritma çalışır.
             </p>
             <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="text-xs text-rose-400 block mb-1">Alt Limit</label>
                    <input 
                      type="number" 
                      value={localConfig.aiBarrier.lowerScore} 
                      onChange={(e) => handleChange('aiBarrier', 'lowerScore', e.target.value)}
                      className="w-full bg-slate-800 border border-rose-500/30 rounded p-2 text-sm text-rose-400 focus:border-rose-500 outline-none font-mono font-bold"
                    />
                 </div>
                 <div>
                    <label className="text-xs text-emerald-400 block mb-1">Üst Limit</label>
                    <input 
                      type="number" 
                      value={localConfig.aiBarrier.upperScore} 
                      onChange={(e) => handleChange('aiBarrier', 'upperScore', e.target.value)}
                      className="w-full bg-slate-800 border border-emerald-500/30 rounded p-2 text-sm text-emerald-400 focus:border-emerald-500 outline-none font-mono font-bold"
                    />
                 </div>
             </div>
          </div>

          {/* ADX Settings */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest border-b border-slate-800 pb-1">ADX & Rejim Eşikleri</h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Chop (Testere)</label>
                <input 
                  type="number" 
                  value={localConfig.adx.chopThreshold} 
                  onChange={(e) => handleChange('adx', 'chopThreshold', e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:border-emerald-500 outline-none font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Trend Başlangıç</label>
                <input 
                  type="number" 
                  value={localConfig.adx.trendThreshold} 
                  onChange={(e) => handleChange('adx', 'trendThreshold', e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:border-emerald-500 outline-none font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-emerald-400 block mb-1">Güçlü Trend</label>
                <input 
                  type="number" 
                  value={localConfig.adx.strongThreshold} 
                  onChange={(e) => handleChange('adx', 'strongThreshold', e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:border-emerald-500 outline-none font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 bg-slate-850 rounded-b-2xl flex justify-between">
          <button 
            onClick={handleReset}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-all text-sm font-bold"
          >
            <RotateCcw size={16} />
            Varsayılan
          </button>
          
          <button 
            onClick={handleSave}
            className="flex items-center gap-2 px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/50 transition-all text-sm font-bold"
          >
            <Save size={16} />
            Kaydet
          </button>
        </div>

      </div>
    </div>
  );
};
