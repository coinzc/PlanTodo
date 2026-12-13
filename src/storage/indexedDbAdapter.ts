import {
  CURRENT_SCHEMA_VERSION,
  MAX_LOCAL_SNAPSHOTS,
  type LocalSnapshotReason,
  type LocalSnapshotRecord,
  type PlanData,
} from '@/types/domain';
import { migrate, validatePlanData } from '@/storage/migrations';
import type { LoadResult, PlanRepository } from '@/storage/repository';
import { createId } from '@/utils/date';

const DB_NAME = 'plantodo_local_db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'plan_data_v1';
const META_KEY = 'plan_meta_v1';
const SNAPSHOTS_KEY = 'plan_snapshots_v1';
const LS_FALLBACK_KEY = 'plantodo_fallback_v1';
const LS_META_KEY = 'plantodo_meta_v1';
const LS_SNAPSHOTS_KEY = 'plantodo_snapshots_v1';

interface StoredMeta {
  schemaVersion: number;
  updatedAt: string;
}

function buildSnapshotRecord(
  data: PlanData,
  reason: LocalSnapshotReason,
  schemaVersion = CURRENT_SCHEMA_VERSION
): LocalSnapshotRecord {
  const cloned = structuredClone(data);
  return {
    id: createId('snap'),
    reason,
    schemaVersion,
    createdAt: new Date().toISOString(),
    taskCount: Array.isArray(cloned.tasks) ? cloned.tasks.length : 0,
    reviewCount: Array.isArray(cloned.reviews) ? cloned.reviews.length : 0,
    data: cloned,
  };
}

function trimSnapshots(list: LocalSnapshotRecord[]): LocalSnapshotRecord[] {
  return [...list]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_LOCAL_SNAPSHOTS);
}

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
    const result = await this.loadWithRecovery();
    return result.data;
  }

  async loadWithRecovery(): Promise<LoadResult> {
    const { rawData, storedMeta } = await this.readRawStateAndMeta();
    const snapshots = await this.listSnapshots();

    if (rawData === null || rawData === undefined) {
      return { data: null };
    }

    const fromVersion = storedMeta?.schemaVersion ?? 1;
    try {
      const migrated = migrate(rawData, fromVersion);
      if (fromVersion < CURRENT_SCHEMA_VERSION) {
        // Save pre-upgrade snapshot into ring buffer before writing v2 state
        await this.createSnapshot(migrated, 'migration', fromVersion);
        await this.save(migrated);
        return { data: migrated, migratedFrom: fromVersion };
      }
      return { data: migrated };
    } catch {
      // Primary data failed validation or parse — attempt automatic rollback from ring buffer
      for (const snap of snapshots) {
        if (validatePlanData(snap.data).ok) {
          const recovered = migrate(snap.data, snap.schemaVersion);
          await this.save(recovered);
          return {
            data: recovered,
            recoveredFromSnapshotAt: snap.createdAt,
          };
        }
      }
      return { data: null };
    }
  }

  async save(data: PlanData): Promise<void> {
    const meta: StoredMeta = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
        window.localStorage.setItem(LS_META_KEY, JSON.stringify(meta));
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
        store.put(meta, META_KEY);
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
        window.localStorage.removeItem(LS_META_KEY);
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
        store.delete(META_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore
    }
  }

  async listSnapshots(): Promise<LocalSnapshotRecord[]> {
    try {
      const db = await openDatabase();
      const list = await new Promise<LocalSnapshotRecord[] | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(SNAPSHOTS_KEY);
        req.onsuccess = () =>
          resolve(Array.isArray(req.result) ? (req.result as LocalSnapshotRecord[]) : null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (list) return trimSnapshots(list);
    } catch {
      // Fallback to localStorage
    }

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(LS_SNAPSHOTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return trimSnapshots(parsed as LocalSnapshotRecord[]);
          }
        }
      }
    } catch {
      // Ignore
    }
    return [];
  }

  async createSnapshot(
    data: PlanData,
    reason: LocalSnapshotReason,
    schemaVersion = CURRENT_SCHEMA_VERSION
  ): Promise<LocalSnapshotRecord> {
    const record = buildSnapshotRecord(data, reason, schemaVersion);
    const existing = await this.listSnapshots();
    const next = trimSnapshots([record, ...existing]);
    await this.writeSnapshots(next);
    return record;
  }

  async restoreSnapshot(snapshotId: string): Promise<PlanData | null> {
    const existing = await this.listSnapshots();
    const found = existing.find((s) => s.id === snapshotId);
    if (!found) return null;
    const migrated = migrate(found.data, found.schemaVersion);
    await this.save(migrated);
    return migrated;
  }

  private async writeSnapshots(snapshots: LocalSnapshotRecord[]): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LS_SNAPSHOTS_KEY, JSON.stringify(snapshots));
      }
    } catch {
      // Ignore quota errors
    }

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(snapshots, SNAPSHOTS_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore
    }
  }

  private async readRawStateAndMeta(): Promise<{
    rawData: unknown;
    storedMeta: StoredMeta | null;
  }> {
    try {
      const db = await openDatabase();
      const res = await new Promise<{ rawData: unknown; storedMeta: StoredMeta | null }>(
        (resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const dataReq = store.get(STATE_KEY);
          const metaReq = store.get(META_KEY);
          tx.oncomplete = () =>
            resolve({
              rawData: dataReq.result ?? null,
              storedMeta: (metaReq.result as StoredMeta | undefined) ?? null,
            });
          tx.onerror = () => reject(tx.error);
        }
      );
      db.close();
      if (res.rawData !== null && res.rawData !== undefined) {
        return res;
      }
    } catch {
      // Fallback to localStorage below
    }

    return this.loadRawFromLocalStorage();
  }

  private loadRawFromLocalStorage(): {
    rawData: unknown;
    storedMeta: StoredMeta | null;
  } {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return { rawData: null, storedMeta: null };
      }
      const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
      if (!raw) return { rawData: null, storedMeta: null };
      let storedMeta: StoredMeta | null = null;
      try {
        const metaRaw = window.localStorage.getItem(LS_META_KEY);
        if (metaRaw) storedMeta = JSON.parse(metaRaw) as StoredMeta;
      } catch {
        storedMeta = null;
      }
      try {
        return { rawData: JSON.parse(raw), storedMeta };
      } catch {
        // Return broken string so loadWithRecovery triggers snapshot recovery
        return { rawData: '__CORRUPTED_JSON__', storedMeta };
      }
    } catch {
      return { rawData: null, storedMeta: null };
    }
  }
}

export class MemoryPlanRepository implements PlanRepository {
  private rawSnapshot: unknown = null;
  private storedVersion: number = CURRENT_SCHEMA_VERSION;
  private snapshots: LocalSnapshotRecord[] = [];

  /** Test helper to seed raw unmigrated or corrupted state */
  seedRawForTests(raw: unknown, schemaVersion = 1): void {
    this.rawSnapshot = raw === undefined ? null : structuredClone(raw);
    this.storedVersion = schemaVersion;
  }

  async load(): Promise<PlanData | null> {
    const res = await this.loadWithRecovery();
    return res.data;
  }

  async loadWithRecovery(): Promise<LoadResult> {
    if (this.rawSnapshot === null || this.rawSnapshot === undefined) {
      return { data: null };
    }
    const fromVersion = this.storedVersion;
    try {
      const migrated = migrate(this.rawSnapshot, fromVersion);
      if (fromVersion < CURRENT_SCHEMA_VERSION) {
        await this.createSnapshot(migrated, 'migration', fromVersion);
        await this.save(migrated);
        return { data: migrated, migratedFrom: fromVersion };
      }
      return { data: structuredClone(migrated) };
    } catch {
      for (const snap of this.snapshots) {
        if (validatePlanData(snap.data).ok) {
          const recovered = migrate(snap.data, snap.schemaVersion);
          await this.save(recovered);
          return {
            data: structuredClone(recovered),
            recoveredFromSnapshotAt: snap.createdAt,
          };
        }
      }
      return { data: null };
    }
  }

  async save(data: PlanData): Promise<void> {
    this.rawSnapshot = structuredClone(data);
    this.storedVersion = CURRENT_SCHEMA_VERSION;
  }

  async clear(): Promise<void> {
    this.rawSnapshot = null;
  }

  async listSnapshots(): Promise<LocalSnapshotRecord[]> {
    return structuredClone(this.snapshots);
  }

  async createSnapshot(
    data: PlanData,
    reason: LocalSnapshotReason,
    schemaVersion = CURRENT_SCHEMA_VERSION
  ): Promise<LocalSnapshotRecord> {
    const record = buildSnapshotRecord(data, reason, schemaVersion);
    this.snapshots = trimSnapshots([record, ...this.snapshots]);
    return structuredClone(record);
  }

  async restoreSnapshot(snapshotId: string): Promise<PlanData | null> {
    const found = this.snapshots.find((s) => s.id === snapshotId);
    if (!found) return null;
    const migrated = migrate(found.data, found.schemaVersion);
    await this.save(migrated);
    return structuredClone(migrated);
  }
}

export const defaultPlanRepository: PlanRepository = new IndexedDbPlanRepository();
