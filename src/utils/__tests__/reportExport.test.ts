import { describe, expect, it } from 'vitest';
import type { DayReview, Task } from '@/types/domain';
import { computePeriodReport } from '@/utils/metrics';
import { buildMarkdownPeriodReport } from '@/utils/reportExport';

describe('buildMarkdownPeriodReport', () => {
  it('generates structured Markdown with KPIs, core accomplishments, notes, and reasons', () => {
    const anchor = '2026-12-25';
    const reviews: DayReview[] = [
      {
        date: '2026-12-24',
        plannedMinutes: 300,
        completedMinutes: 270,
        actualCompletedMinutes: 285,
        plannedCount: 4,
        completedCount: 4,
        corePlannedCount: 2,
        coreCompletedCount: 2,
        reasons: ['interrupted'],
        note: '上午深度专注非常顺畅，下午开了个短会。',
        closedAt: '2026-12-24T21:00:00.000Z',
      },
    ];
    const tasks: Task[] = [
      {
        id: 't-core',
        title: '完成 v0.6 核心方案评审',
        bucket: 'planned',
        plannedDate: '2026-12-24',
        tier: 'core',
        estimatedMinutes: 90,
        actualMinutes: 100,
        status: 'done',
        notes: '敲定了 Schema v3 兼容策略',
        subtasks: [],
        postponedCount: 0,
        createdAt: '2026-12-24T08:00:00.000Z',
        completedAt: '2026-12-24T11:30:00.000Z',
      },
      {
        id: 't-opt',
        title: '整理桌面快捷方式',
        bucket: 'planned',
        plannedDate: '2026-12-24',
        tier: 'optional',
        estimatedMinutes: 30,
        actualMinutes: 25,
        status: 'done',
        subtasks: [],
        postponedCount: 0,
        createdAt: '2026-12-24T08:00:00.000Z',
        completedAt: '2026-12-24T16:00:00.000Z',
      },
    ];

    const report = computePeriodReport(reviews, tasks, '7d', anchor);
    const md = buildMarkdownPeriodReport(report, tasks, reviews);

    expect(md).toContain('# PlanTodo 复盘小结 · 近 7 天');
    expect(md).toContain('**计划完成率**：90%');
    expect(md).toContain('**核心达成率**：100%');
    expect(md).toContain('完成 v0.6 核心方案评审');
    expect(md).toContain('敲定了 Schema v3 兼容策略');
    expect(md).toContain('另完成 1 项备选任务：整理桌面快捷方式');
    expect(md).toContain('上午深度专注非常顺畅');
    expect(md).toContain('临时被打断：1 次');
  });
});
