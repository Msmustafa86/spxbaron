
import { SystemConfig } from '../types';

const SETTINGS_KEY = 'SPX_PRIME_CONFIG_V2'; // Version bumped to reset config

export const DEFAULT_CONFIG: SystemConfig = {
  apiKey: "", // Start with empty key
  useSimulation: false,
  audioAlerts: false, 
  adx: {
    chopThreshold: 16,     
    trendThreshold: 20,    
    strongThreshold: 32    
  },
  consensus: {
    tierA: 75,      
    tierB: 65,      
    tierCPlus: 55   
  },
  aiBarrier: {
      upperScore: 65, 
      lowerScore: 35  
  },
  vix: {
    calm: 14,
    normal: 18,     
    elevated: 24,   
    high: 30        
  },
  risk: {
    midDayCap: 70,
    midDayTrendCap: 80,
    maxDrawdownStop: 100
  }
};

export const loadSettings = (): SystemConfig => {
  try {
    const stored = localStorage.getItem(SETTINGS_KEY);
    if (!stored) return DEFAULT_CONFIG;
    const parsed = JSON.parse(stored);
    // Ensure apiKey exists in the loaded config
    return { ...DEFAULT_CONFIG, ...parsed, apiKey: parsed.apiKey || "" };
  } catch (e) {
    console.error("Failed to load settings", e);
    return DEFAULT_CONFIG;
  }
};

export const saveSettings = (config: SystemConfig): void => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(config));
  } catch (e) {
    console.error("Failed to save settings", e);
  }
};

export const resetSettings = (): SystemConfig => {
  saveSettings(DEFAULT_CONFIG);
  return DEFAULT_CONFIG;
};
