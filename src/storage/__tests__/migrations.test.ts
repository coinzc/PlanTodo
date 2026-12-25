import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, DEFAULT_SETTINGS } from '@/types/domain';
import { MemoryPlanRepository } from '@/storage/indexedDbAdapter';
import { detectSchemaVersion, migrate, validatePlanData } from '@/storage/migrations';
import { parseBackup, serializeBackup } from '@/storage/repository';

const sampleV1Payload = {
  tasks: [
    {
      id: 't1',
      title: '撰写架构升级设计文档',
      bucket: 'planned',
      plannedDate: '2026-12-13',
      tier: 'core',
      estimatedMinutes: 60,
      actualMinutes: 45,
      status: 'done',
      subtasks: [{ id: 's1', title: '列提纲', done: true }],
      postponedCount: 1,
      createdAt: '2026-12-13T01:00:00.000Z',
      completedAt: '2026-12-13T02:00:00.000Z',
    },
    {
      id: 't2',
      title: '收集箱想法',
      bucket: 'inbox',
      plannedDate: null,
      tier: 'optional',
      estimatedMinutes: 30,
      actualMinutes: 0,
      status: 'todo',
      subtasks: [],
      postponedCount: 0,
      createdAt: '2026-12-13T01:00:00.000Z',
      completedAt: null,
    },
  ],
  dayPlans: {
    '2026-12-13': {
      date: '2026-12-13',
      budgetMinutes: 360,
      activeTaskId: null,
      closedOut: false,
    },
  },
  reviews: [],
  routines: [],
  settings: {
    defaultBudgetMinutes: 360,
    dayStartHour: 9,
    dayEndHour: 21,
    checkinTimes: ['13:00', '17:00'],
    shutdownReminderTime: '21:00',
    notificationsEnabled: false,
    theme: 'dark',
  },
};

describe('schema v1 -> v2 migrations & local snapshot recovery', () => {
  it('migrates v1 data to v2 idempotently and fills new defaults', () => {
    const once = migrate(sampleV1Payload, 1);
    expect(once.tasks[0].scheduledStart).toBeNull();
    expect(once.tasks[0].actualSource).toBe('timer'); // actualMinutes > 0 inferred as timer
    expect(once.tasks[0].splitFromId).toBeNull();
    expect(once.tasks[1].actualSource).toBeNull();
    expect(once.settings.askActualOnComplete).toBe(true);
    expect(once.settings.useEstimationBias).toBe(true);
    expect(once.settings.theme).toBe('dark');

    const twice = migrate(once, CURRENT_SCHEMA_VERSION);
    expect(twice).toEqual(once);
  });

  it('parses both v1 and v2 backup JSON envelopes and rejects corrupted JSON', () => {
    const v1Envelope = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-10T00:00:00.000Z',
      data: sampleV1Payload,
    });
    const parsedFromV1 = parseBackup(v1Envelope);
    expect(parsedFromV1.tasks).toHaveLength(2);
    expect(parsedFromV1.settings.askActualOnComplete).toBe(DEFAULT_SETTINGS.askActualOnComplete);

    const v3Json = serializeBackup(parsedFromV1);
    expect(detectSchemaVersion(JSON.parse(v3Json))).toBe(CURRENT_SCHEMA_VERSION);
    const parsedFromV3 = parseBackup(v3Json);
    expect(parsedFromV3).toEqual(parsedFromV1);

    expect(() => parseBackup('{not valid json')).toThrow(/JSON 格式无效/);
    expect(() => parseBackup(JSON.stringify({ tasks: 'corrupted' }))).toThrow(/数据校验失败/);
  });

  it('migrates v2 routines to v3 and sanitizes daysOfWeek and defaultScheduledStart', () => {
    const v2WithRoutines = {
      schemaVersion: 2,
      exportedAt: '2026-12-24T00:00:00.000Z',
      data: {
        ...sampleV1Payload,
        routines: [
          {
            id: 'r_workday',
            title: '晨间站会',
            estimatedMinutes: 30,
            defaultTier: 'optional',
            daysOfWeek: [5, 1, 2, 3, 4, 99, -2],
            defaultScheduledStart: '09:30',
            createdAt: '2026-12-20T00:00:00.000Z',
          },
          {
            id: 'r_invalid_slot',
            title: '夜间阅读',
            estimatedMinutes: 30,
            defaultTier: 'optional',
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
            defaultScheduledStart: '25:99',
            createdAt: '2026-12-20T00:00:00.000Z',
          },
        ],
      },
    };

    const migrated = migrate(v2WithRoutines, 2);
    expect(migrated.routines).toHaveLength(2);
    expect(migrated.routines[0].daysOfWeek).toEqual([1, 2, 3, 4, 5]);
    expect(migrated.routines[0].defaultScheduledStart).toBe('09:30');
    // All 7 days normalizes to undefined ("every day"), invalid HH:mm is stripped
    expect(migrated.routines[1].daysOfWeek).toBeUndefined();
    expect(migrated.routines[1].defaultScheduledStart).toBeUndefined();

    // Idempotent on re-migration
    expect(migrate(migrated, CURRENT_SCHEMA_VERSION)).toEqual(migrated);
  });

  it('creates migration snapshot on v1 upgrade, caps ring buffer at 5, and recovers from corruption', async () => {
    const repo = new MemoryPlanRepository();
    repo.seedRawForTests(sampleV1Payload, 1);

    const upgradeLoad = await repo.loadWithRecovery();
    expect(upgradeLoad.migratedFrom).toBe(1);
    expect(upgradeLoad.data?.tasks).toHaveLength(2);

    const afterUpgradeSnaps = await repo.listSnapshots();
    expect(afterUpgradeSnaps).toHaveLength(1);
    expect(afterUpgradeSnaps[0].reason).toBe('migration');

    // Push 6 more snapshots to verify ring buffer limit = 5
    for (let i = 0; i < 6; i++) {
      await repo.createSnapshot(upgradeLoad.data!, 'manual');
    }
    const capped = await repo.listSnapshots();
    expect(capped).toHaveLength(5);

    // Corrupt primary storage and verify automatic rollback
    repo.seedRawForTests({ tasks: 'corrupted_payload' }, 2);
    expect(validatePlanData({ tasks: 'corrupted_payload' }).ok).toBe(false);

    const recovered = await repo.loadWithRecovery();
    expect(recovered.recoveredFromSnapshotAt).toBeTruthy();
    expect(recovered.data?.tasks).toHaveLength(2);
    expect(recovered.data?.tasks[0].title).toBe('撰写架构升级设计文档');
  });
});
