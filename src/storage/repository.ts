import {
  CURRENT_SCHEMA_VERSION,
  type BackupSnapshot,
  type LocalSnapshotReason,
  type LocalSnapshotRecord,
  type PlanData,
} from '@/types/domain';
import { detectSchemaVersion, migrate } from '@/storage/migrations';

export interface LoadResult {
  data: PlanData | null;
  migratedFrom?: number;
  recoveredFromSnapshotAt?: string;
}

export interface PlanRepository {
  load(): Promise<PlanData | null>;
  loadWithRecovery?(): Promise<LoadResult>;
  save(data: PlanData): Promise<void>;
  clear(): Promise<void>;
  listSnapshots?(): Promise<LocalSnapshotRecord[]>;
  createSnapshot?(
    data: PlanData,
    reason: LocalSnapshotReason,
    schemaVersion?: number
  ): Promise<LocalSnapshotRecord>;
  restoreSnapshot?(snapshotId: string): Promise<PlanData | null>;
}

export function serializeBackup(data: PlanData): string {
  const snapshot: BackupSnapshot = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(snapshot, null, 2);
}

export function parseBackup(rawJson: string): PlanData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('JSON 格式无效，无法解析备份文件。');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('备份文件内容为空或结构不正确。');
  }

  const version = detectSchemaVersion(parsed);
  return migrate(parsed, version);
}
