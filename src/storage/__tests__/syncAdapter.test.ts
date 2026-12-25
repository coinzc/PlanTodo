import { describe, expect, it } from 'vitest';
import { createInitialPlanData } from '@/types/domain';
import { serializeBackup } from '@/storage/repository';
import {
  inspectBackupEnvelope,
  isRemoteBackupNewer,
  resolveWebDavBackupUrl,
} from '@/storage/syncAdapter';

describe('BYOS syncAdapter utilities', () => {
  it('inspects valid backup envelopes and rejects malformed JSON', () => {
    const data = createInitialPlanData();
    data.tasks.push({
      id: 't1',
      title: '跨端同步测试',
      bucket: 'inbox',
      plannedDate: null,
      tier: 'optional',
      estimatedMinutes: 30,
      actualMinutes: 0,
      status: 'todo',
      subtasks: [],
      postponedCount: 0,
      createdAt: '2026-12-25T08:00:00.000Z',
      completedAt: null,
    });
    const json = serializeBackup(data);
    const inspected = inspectBackupEnvelope(json);
    expect(inspected.taskCount).toBe(1);
    expect(inspected.reviewCount).toBe(0);
    expect(inspected.exportedAt).toBeTruthy();

    expect(() => inspectBackupEnvelope('not-json')).toThrow();
  });

  it('compares backup freshness with 2-second watermark tolerance', () => {
    expect(isRemoteBackupNewer('2026-12-25T10:00:05.000Z', '2026-12-25T10:00:00.000Z')).toBe(true);
    expect(isRemoteBackupNewer('2026-12-25T10:00:01.000Z', '2026-12-25T10:00:00.000Z')).toBe(false);
    expect(isRemoteBackupNewer('2026-12-25T09:59:00.000Z', '2026-12-25T10:00:00.000Z')).toBe(false);
    expect(isRemoteBackupNewer('2026-12-25T10:00:00.000Z', null)).toBe(true);
    expect(isRemoteBackupNewer(null, '2026-12-25T10:00:00.000Z')).toBe(false);
  });

  it('normalizes WebDAV directory URLs to plantodo-latest.json', () => {
    expect(resolveWebDavBackupUrl('https://dav.example.com/dav/PlanTodo/')).toBe(
      'https://dav.example.com/dav/PlanTodo/plantodo-latest.json'
    );
    expect(resolveWebDavBackupUrl('https://dav.example.com/dav/PlanTodo')).toBe(
      'https://dav.example.com/dav/PlanTodo/plantodo-latest.json'
    );
    expect(resolveWebDavBackupUrl('https://dav.example.com/dav/custom.json')).toBe(
      'https://dav.example.com/dav/custom.json'
    );
  });
});
