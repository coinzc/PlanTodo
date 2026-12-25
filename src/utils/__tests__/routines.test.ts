import { describe, expect, it } from 'vitest';
import type { RoutineTemplate, Task } from '@/types/domain';
import {
  doesRoutineMatchDate,
  formatRoutineCadence,
  getPendingMatchingRoutines,
  sanitizeDaysOfWeek,
} from '@/utils/routines';

describe('smart weekday routines utilities', () => {
  it('sanitizes daysOfWeek and treats empty or all-7 as everyday (undefined)', () => {
    expect(sanitizeDaysOfWeek(undefined)).toBeUndefined();
    expect(sanitizeDaysOfWeek([])).toBeUndefined();
    expect(sanitizeDaysOfWeek([0, 1, 2, 3, 4, 5, 6])).toBeUndefined();
    expect(sanitizeDaysOfWeek([5, 1, 3, 1, 9, -1, 2.5])).toEqual([1, 3, 5]);
  });

  it('formats weekday cadences cleanly in Chinese', () => {
    expect(formatRoutineCadence(undefined)).toBe('每天');
    expect(formatRoutineCadence([1, 2, 3, 4, 5])).toBe('工作日');
    expect(formatRoutineCadence([0, 6])).toBe('周末');
    expect(formatRoutineCadence([0, 1, 3])).toBe('周一·三·日');
  });

  it('matches routines by local calendar day-of-week and skips already-injected tasks', () => {
    // 2026-12-21 is Monday (1), 2026-12-26 is Saturday (6)
    const monday = '2026-12-21';
    const saturday = '2026-12-26';

    const routines: RoutineTemplate[] = [
      {
        id: 'r1',
        title: '晨间收发邮件',
        estimatedMinutes: 30,
        defaultTier: 'optional',
        daysOfWeek: [1, 2, 3, 4, 5],
        defaultScheduledStart: '09:30',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'r2',
        title: '深度阅读 30 分钟',
        estimatedMinutes: 30,
        defaultTier: 'optional',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'r3',
        title: '周末整理书房',
        estimatedMinutes: 45,
        defaultTier: 'optional',
        daysOfWeek: [0, 6],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    expect(doesRoutineMatchDate(routines[0], monday)).toBe(true);
    expect(doesRoutineMatchDate(routines[0], saturday)).toBe(false);
    expect(doesRoutineMatchDate(routines[1], saturday)).toBe(true);
    expect(doesRoutineMatchDate(routines[2], saturday)).toBe(true);

    const existingTasks: Task[] = [
      {
        id: 't1',
        title: '晨间收发邮件',
        bucket: 'planned',
        plannedDate: monday,
        tier: 'optional',
        estimatedMinutes: 30,
        actualMinutes: 0,
        status: 'todo',
        subtasks: [],
        postponedCount: 0,
        createdAt: '2026-12-21T00:00:00.000Z',
        completedAt: null,
      },
    ];

    const pendingMonday = getPendingMatchingRoutines(routines, existingTasks, monday);
    expect(pendingMonday.map((r) => r.id)).toEqual(['r2']);

    const pendingSaturday = getPendingMatchingRoutines(routines, existingTasks, saturday);
    expect(pendingSaturday.map((r) => r.id)).toEqual(['r2', 'r3']);
  });
});
