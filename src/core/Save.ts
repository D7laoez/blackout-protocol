import type { SaveData } from '../types';

const DB_NAME = 'blackout_protocol';
const STORE = 'saves';
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function validate(data: unknown): data is SaveData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<SaveData>;
  if (!(d.version === 1 && typeof d.night === 'number' && d.night >= 1 && d.player !== undefined && d.inventory !== undefined && d.memory !== undefined && Array.isArray(d.objectives))) {
    return false;
  }
  if (d.doorStates !== undefined && (typeof d.doorStates !== 'object' || d.doorStates === null)) return false;
  if (d.camerasBroken !== undefined && !Array.isArray(d.camerasBroken)) return false;
  if (d.collected !== undefined && (typeof d.collected !== 'object' || d.collected === null)) return false;
  return true;
}

export class SaveManager {
  private fallbackKey = 'blackout_protocol_save_v1';

  async save(data: SaveData): Promise<boolean> {
    data.timestamp = Date.now();
    try {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(data, 'story');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch {
      try {
        localStorage.setItem(this.fallbackKey, JSON.stringify(data));
        return true;
      } catch {
        return false;
      }
    }
  }

  async load(): Promise<SaveData | null> {
    try {
      const db = await openDB();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get('story');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (validate(raw)) return raw;
    } catch {
      /* fall through */
    }
    try {
      const raw = localStorage.getItem(this.fallbackKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (validate(parsed)) return parsed;
      }
    } catch {
      /* corrupt save ignored */
    }
    return null;
  }

  async has(): Promise<boolean> {
    const data = await this.load();
    return data !== null;
  }

  async clear(): Promise<void> {
    try {
      const db = await openDB();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete('story');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      /* ignore */
    }
    try {
      localStorage.removeItem(this.fallbackKey);
    } catch {
      /* ignore */
    }
  }
}

export const saves = new SaveManager();

export function getBestScore(challengeId: string): number {
  try {
    return Number(localStorage.getItem(`bp_best_${challengeId}`) ?? 0) || 0;
  } catch {
    return 0;
  }
}

export function setBestScore(challengeId: string, score: number): void {
  try {
    const prev = getBestScore(challengeId);
    if (score > prev) localStorage.setItem(`bp_best_${challengeId}`, String(Math.floor(score)));
  } catch {
    /* ignore */
  }
}
