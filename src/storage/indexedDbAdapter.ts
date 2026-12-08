import type { PlanData } from '@/types/domain';
import type { PlanRepository } from '@/storage/repository';

const DB_NAME = 'plantodo_local_db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'plan_data_v1';
const LS_FALLBACK_KEY = 'plantodo_fallback_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open error'));
  });
}

export class IndexedDbPlanRepository implements PlanRepository {
  async load(): Promise<PlanData | null> {
    try {
      const db = await openDatabase();
      const data = await new Promise<PlanData | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve((req.result as PlanData | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (data) return data;
    } catch {
      // Fallback to localStorage below
    }

    return this.loadFromLocalStorage();
  }

  async save(data: PlanData): Promise<void> {
    // Always mirror to localStorage as fast fallback when quota permits
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
      }
    } catch {
      // Ignore storage quota errors in fallback mirror
    }

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(data, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Fallback already persisted above
    }
  }

  async clear(): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(LS_FALLBACK_KEY);
      }
    } catch {
      // Ignore
    }

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore
    }
  }

  private loadFromLocalStorage(): PlanData | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as PlanData;
    } catch {
      return null;
    }
  }
}

export class MemoryPlanRepository implements PlanRepository {
  private snapshot: PlanData | null = null;

  async load(): Promise<PlanData | null> {
    return this.snapshot ? structuredClone(this.snapshot) : null;
  }

  async save(data: PlanData): Promise<void> {
    this.snapshot = structuredClone(data);
  }

  async clear(): Promise<void> {
    this.snapshot = null;
  }
}

export const defaultPlanRepository: PlanRepository = new IndexedDbPlanRepository();
