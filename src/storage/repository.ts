import {
  DEFAULT_SETTINGS,
  type BackupSnapshot,
  type PlanData,
} from '@/types/domain';

export interface PlanRepository {
  load(): Promise<PlanData | null>;
  save(data: PlanData): Promise<void>;
  clear(): Promise<void>;
}

export function serializeBackup(data: PlanData): string {
  const snapshot: BackupSnapshot = {
    schemaVersion: 1,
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

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件内容为空或结构不正确。');
  }

  const maybeSnapshot = parsed as Partial<BackupSnapshot>;
  const candidate =
    maybeSnapshot.schemaVersion === 1 && maybeSnapshot.data
      ? maybeSnapshot.data
      : (parsed as Partial<PlanData>);

  if (!candidate || !Array.isArray(candidate.tasks)) {
    throw new Error('备份文件缺少 tasks 数据列表。');
  }

  const dayPlans =
    candidate.dayPlans && typeof candidate.dayPlans === 'object'
      ? candidate.dayPlans
      : {};
  const reviews = Array.isArray(candidate.reviews) ? candidate.reviews : [];
  const routines = Array.isArray(candidate.routines) ? candidate.routines : [];
  const settings = {
    ...DEFAULT_SETTINGS,
    ...(candidate.settings && typeof candidate.settings === 'object'
      ? candidate.settings
      : {}),
  };

  return {
    tasks: candidate.tasks,
    dayPlans,
    reviews,
    routines,
    settings,
  };
}
