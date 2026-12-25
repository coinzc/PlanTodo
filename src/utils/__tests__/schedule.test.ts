import { describe, expect, it } from 'vitest';
import type { Task } from '@/types/domain';
import {
  formatProjectedClock,
  projectDay,
  snapMinutesToGrid,
} from '@/utils/schedule';

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    bucket: 'planned',
    plannedDate: '2026-12-13',
    tier: 'optional',
    estimatedMinutes: 60,
    actualMinutes: 0,
    status: 'todo',
    subtasks: [],
    postponedCount: 0,
    sortOrder: 0,
    scheduledStart: null,
    actualSource: null,
    splitFromId: null,
    createdAt: '2026-12-13T00:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

describe('projectDay lightweight timeline projection', () => {
  const dayStart = 9 * 60; // 09:00
  const dayEnd = 21 * 60; // 21:00

  it('fills gaps around scheduled blocks with core tasks prioritized', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'opt-1',
        title: '备选阅读',
        tier: 'optional',
        estimatedMinutes: 30,
        sortOrder: 0,
      }),
      makeTask({
        id: 'meeting',
        title: '评审会议',
        tier: 'core',
        estimatedMinutes: 60,
        scheduledStart: '10:30', // 630..690
        sortOrder: 1,
      }),
      makeTask({
        id: 'core-deep',
        title: '核心架构稿',
        tier: 'core',
        estimatedMinutes: 120,
        sortOrder: 2,
      }),
    ];

    // Now is 09:30 (570). Gap before 10:30 is only 60m:
    // - core-deep (120m) doesn't fit in 09:30..10:30, so it is placed at 11:30..13:30 (690..810)
    // - opt-1 (30m) neatly fills the earlier free 09:30..10:00 gap!
    const res = projectDay(tasks, 9 * 60 + 30, dayStart, dayEnd, 1);
    const byId = Object.fromEntries(res.blocks.map((b) => [b.taskId, b]));

    expect(byId.meeting.kind).toBe('scheduled');
    expect(byId.meeting.start).toBe(630);
    expect(byId.meeting.end).toBe(690);

    expect(byId['core-deep'].kind).toBe('projected');
    expect(byId['core-deep'].start).toBe(690);
    expect(byId['core-deep'].end).toBe(810);

    expect(byId['opt-1'].kind).toBe('projected');
    expect(byId['opt-1'].start).toBe(570);
    expect(byId['opt-1'].end).toBe(600);

    expect(res.projectedFinish).toBe(810); // 13:30
    expect(res.overflowMinutes).toBe(0);
  });

  it('applies estimation bias, deducts logged actualMinutes, and flags overflow past dayEnd', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'late-work',
        title: '长任务冲刺',
        tier: 'core',
        estimatedMinutes: 120,
        actualMinutes: 20,
      }),
    ];

    // Now = 19:30 (1170), bias = 1.5 -> adjusted = 180m, minus 20m actual = 160m -> finish 22:10 (1330)
    const res = projectDay(tasks, 19 * 60 + 30, dayStart, dayEnd, 1.5);
    expect(res.blocks[0].durationMinutes).toBe(160);
    expect(res.blocks[0].overflow).toBe(true);
    expect(res.projectedFinish).toBe(1330);
    expect(res.overflowMinutes).toBe(70); // 1h 10m past 21:00
    expect(formatProjectedClock(res.projectedFinish!)).toBe('22:10');
  });

  it('returns null projectedFinish when all tasks are done and snaps 15m grid accurately', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'done-1',
        title: '早会',
        status: 'done',
        scheduledStart: '09:30',
        estimatedMinutes: 30,
      }),
    ];
    const res = projectDay(tasks, 11 * 60, dayStart, dayEnd, 1);
    expect(res.projectedFinish).toBeNull();
    expect(res.blocks).toHaveLength(1);
    expect(res.blocks[0].kind).toBe('done');

    expect(snapMinutesToGrid(14 * 60 + 7)).toBe(14 * 60);
    expect(snapMinutesToGrid(14 * 60 + 8)).toBe(14 * 60 + 15);
  });

  it('renders calendar events as event blocks, routes focus tasks around them, and excludes events from remaining focus work', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'evt-meeting',
        title: '产品全员周会',
        kind: 'event',
        scheduledStart: '10:00', // 600..690
        estimatedMinutes: 90,
      }),
      makeTask({
        id: 'focus-1',
        title: '深度编码',
        tier: 'core',
        estimatedMinutes: 60,
      }),
    ];

    // Now is 09:30 (570). Gap before 10:00 meeting is only 30m, so 60m focus-1 must route around meeting to 11:30..12:30 (690..750)
    const res = projectDay(tasks, 9 * 60 + 30, dayStart, dayEnd, 1);
    const byId = Object.fromEntries(res.blocks.map((b) => [b.taskId, b]));
    expect(byId['evt-meeting'].kind).toBe('event');
    expect(byId['focus-1'].start).toBe(690);
    expect(byId['focus-1'].end).toBe(750);
    expect(res.eventMinutes).toBe(90);
    expect(res.remainingMinutes).toBe(60);

    // If only calendar event remains (focus task done), projectedFinish is null
    const onlyEvent = projectDay([tasks[0]], 9 * 60 + 30, dayStart, dayEnd, 1);
    expect(onlyEvent.projectedFinish).toBeNull();
    expect(onlyEvent.eventMinutes).toBe(90);
  });
});
