import { describe, expect, it } from 'vitest';
import type { DayReview, Task } from '@/types/domain';
import {
  computeReviewInsights,
  getDayBudgetSummary,
  getPacingStatus,
} from '@/utils/metrics';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Sample',
    bucket: 'planned',
    plannedDate: '2026-12-08',
    tier: 'core',
    estimatedMinutes: 60,
    actualMinutes: 0,
    status: 'todo',
    subtasks: [],
    postponedCount: 0,
    createdAt: '2026-12-08T00:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

describe('metrics utilities', () => {
  it('classifies budget status across normal, near_limit, and overloaded', () => {
    const normal = getDayBudgetSummary([makeTask({ estimatedMinutes: 180 })], 360);
    expect(normal.status).toBe('normal');
    expect(normal.usagePercent).toBe(50);

    const near = getDayBudgetSummary([makeTask({ estimatedMinutes: 315 })], 360);
    expect(near.status).toBe('near_limit');

    const over = getDayBudgetSummary(
      [
        makeTask({ id: '1', tier: 'core', estimatedMinutes: 240 }),
        makeTask({ id: '2', tier: 'optional', estimatedMinutes: 180 }),
      ],
      360
    );
    expect(over.status).toBe('overloaded');
    expect(over.remainingMinutes).toBe(-60);
  });

  it('detects daytime pacing lag, ahead, on_track, and completed states', () => {
    expect(getPacingStatus(50, 0, 0).level).toBe('empty');
    expect(getPacingStatus(60, 240, 240).level).toBe('completed');
    expect(getPacingStatus(60, 60, 300).level).toBe('lagging'); // 60% elapsed vs 20% done
    expect(getPacingStatus(30, 180, 300).level).toBe('ahead'); // 30% elapsed vs 60% done
    expect(getPacingStatus(50, 150, 300).level).toBe('on_track');
  });

  it('computes 7-day insights, estimation bias, and recommended realistic budget', () => {
    const reviews: DayReview[] = [
      {
        date: '2026-12-06',
        plannedMinutes: 420,
        completedMinutes: 240,
        plannedCount: 6,
        completedCount: 3,
        corePlannedCount: 3,
        coreCompletedCount: 2,
        reasons: ['overestimated', 'interrupted'],
        note: '',
        closedAt: '2026-12-06T21:00:00Z',
      },
      {
        date: '2026-12-07',
        plannedMinutes: 360,
        completedMinutes: 300,
        plannedCount: 5,
        completedCount: 4,
        corePlannedCount: 3,
        coreCompletedCount: 3,
        reasons: ['overestimated'],
        note: '',
        closedAt: '2026-12-07T21:00:00Z',
      },
    ];

    const insights = computeReviewInsights(reviews, 7, '2026-12-08');
    expect(insights.recordedDays).toBe(2);
    expect(insights.dailySeries).toHaveLength(7);
    expect(insights.avgPlannedMinutes).toBe(390);
    expect(insights.avgCompletedMinutes).toBe(270);
    expect(insights.estimationBiasPercent).toBeGreaterThan(30);
    expect(insights.recommendedBudgetMinutes).toBe(300); // round(270 * 1.1 / 30) * 30 = 300
    expect(insights.topReasons[0]).toEqual({ reason: 'overestimated', count: 2 });
  });
});
