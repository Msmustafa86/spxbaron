
import { TradeRecord, ChatMessage } from '../types';

const DB_NAME = 'SPX_PRIME_DB';
const DB_VERSION = 2; // Upgraded version for Chat History
const STORE_TRADES = 'trades';
const STORE_CHAT = 'chat_history'; // New Store

export const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => reject('IndexedDB error');

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      
      // Trade Store
      if (!db.objectStoreNames.contains(STORE_TRADES)) {
        db.createObjectStore(STORE_TRADES, { keyPath: 'id' });
      }

      // Chat History Store (Long Term Memory)
      if (!db.objectStoreNames.contains(STORE_CHAT)) {
        db.createObjectStore(STORE_CHAT, { keyPath: 'id' });
      }
    };
  });
};

// --- TRADE OPERATIONS ---
export const saveTrade = async (trade: TradeRecord): Promise<void> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_TRADES], 'readwrite');
    const store = transaction.objectStore(STORE_TRADES);
    const request = store.put(trade);

    request.onsuccess = () => resolve();
    request.onerror = () => reject('Error saving trade');
  });
};

export const getTrades = async (): Promise<TradeRecord[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_TRADES], 'readonly');
    const store = transaction.objectStore(STORE_TRADES);
    const request = store.getAll();

    request.onsuccess = () => {
      const result = request.result as TradeRecord[];
      result.sort((a, b) => b.timestamp - a.timestamp);
      resolve(result);
    };
    request.onerror = () => reject('Error fetching trades');
  });
};

// --- CHAT MEMORY OPERATIONS ---
export const saveChatMessage = async (message: ChatMessage): Promise<void> => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CHAT], 'readwrite');
        const store = transaction.objectStore(STORE_CHAT);
        const request = store.put(message);
        request.onsuccess = () => resolve();
        request.onerror = () => reject('Error saving chat message');
    });
};

export const getChatHistory = async (): Promise<ChatMessage[]> => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CHAT], 'readonly');
        const store = transaction.objectStore(STORE_CHAT);
        const request = store.getAll();

        request.onsuccess = () => {
            const result = request.result as ChatMessage[];
            result.sort((a, b) => a.timestamp - b.timestamp); // Oldest first for context
            resolve(result);
        };
        request.onerror = () => reject('Error fetching chat history');
    });
};

export const deleteChatMessage = async (id: string): Promise<void> => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CHAT], 'readwrite');
        const store = transaction.objectStore(STORE_CHAT);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject('Error deleting chat message');
    });
};

export const clearChatHistory = async (): Promise<void> => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_CHAT], 'readwrite');
        const store = transaction.objectStore(STORE_CHAT);
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = () => reject('Error clearing chat history');
    });
};
