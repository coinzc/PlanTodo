import { describe, expect, it } from 'vitest';
import type { DayReview, Task } from '@/types/domain';
import {
  buildHeatmap,
  computeCoreStreaks,
  computePeriodReport,
  computeReviewInsights,
  getDayBudgetSummary,
  getEffectiveCompletedMinutes,
  getEstimationBias,
  getEstimationPoints,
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

  it('gives partial progress credit from actualMinutes and subtasks capped at 90%', () => {
    const tasks = [
      makeTask({ id: 'done', estimatedMinutes: 60, status: 'done' }),
      makeTask({
        id: 'inprog-focus',
        estimatedMinutes: 100,
        actualMinutes: 95, // Exceeds 90% cap -> capped at 90 until checked off
        status: 'todo',
      }),
      makeTask({
        id: 'inprog-sub',
        estimatedMinutes: 60,
        actualMinutes: 0,
        status: 'todo',
        subtasks: [
          { id: 's1', title: 'a', done: true },
          { id: 's2', title: 'b', done: false },
        ],
      }),
    ];

    expect(getEffectiveCompletedMinutes(tasks)).toBe(60 + 90 + 30);
    const summary = getDayBudgetSummary(tasks, 360);
    expect(summary.completedMinutes).toBe(60);
    expect(summary.effectiveCompletedMinutes).toBe(180);
  });

  it('computes real single-task effort accuracy bias when actualCompletedMinutes is logged', () => {
    const reviews: DayReview[] = [
      {
        date: '2026-12-07',
        plannedMinutes: 300,
        completedMinutes: 200,
        actualCompletedMinutes: 250,
        plannedCount: 4,
        completedCount: 3,
        corePlannedCount: 3,
        coreCompletedCount: 3,
        reasons: [],
        note: '',
        closedAt: '2026-12-07T21:00:00Z',
      },
    ];
    const insights = computeReviewInsights(reviews, 7, '2026-12-08');
    expect(insights.avgActualMinutes).toBe(250);
    expect(insights.effortAccuracyBiasPercent).toBe(25); // (250-200)/200 = +25%
  });

  it('computes getEstimationBias requiring >= 5 samples and clamping to [0.7, 2.0]', () => {
    const fourSamples = Array.from({ length: 4 }, (_, i) =>
      makeTask({
        id: `s-${i}`,
        plannedDate: '2026-12-10',
        status: 'done',
        estimatedMinutes: 30,
        actualMinutes: 60,
      })
    );
    expect(getEstimationBias(fourSamples, '2026-12-13').bias).toBe(1);
    expect(getEstimationBias(fourSamples, '2026-12-13').samples).toBe(4);

    const fiveSamples = [
      ...fourSamples,
      makeTask({
        id: 's-4',
        plannedDate: '2026-12-12',
        status: 'done',
        estimatedMinutes: 30,
        actualMinutes: 45,
      }),
    ];
    // sumActual = 285, sumEstimated = 150 -> 1.9
    expect(getEstimationBias(fiveSamples, '2026-12-13').bias).toBe(1.9);

    const extremeHigh = fiveSamples.map((t) => ({ ...t, actualMinutes: 120 }));
    expect(getEstimationBias(extremeHigh, '2026-12-13').bias).toBe(2.0);

    const extremeLow = fiveSamples.map((t) => ({ ...t, actualMinutes: 10 }));
    expect(getEstimationBias(extremeLow, '2026-12-13').bias).toBe(0.7);
  });

  it('resets consecutive core streak when an intermediate day is missed and computes period report & heatmap', () => {
    const mkRev = (date: string, coreDone: number, corePlan = 3): DayReview => ({
      date,
      plannedMinutes: 300,
      completedMinutes: 270,
      actualCompletedMinutes: 290,
      plannedCount: 4,
      completedCount: 4,
      corePlannedCount: corePlan,
      coreCompletedCount: coreDone,
      reasons: coreDone < corePlan ? ['interrupted'] : [],
      note: '',
      closedAt: `${date}T21:00:00Z`,
    });

    // 12-07..12-09 (3 days met), 12-10 MISSING, 12-11..12-12 (2 days met), anchor = 2026-12-13 (not closed yet)
    const reviews: DayReview[] = [
      mkRev('2026-12-07', 3),
      mkRev('2026-12-08', 3),
      mkRev('2026-12-09', 3),
      // 2026-12-10 skipped!
      mkRev('2026-12-11', 3),
      mkRev('2026-12-12', 3),
    ];

    const streaks = computeCoreStreaks(reviews, '2026-12-13');
    expect(streaks.currentStreakDays).toBe(2);
    expect(streaks.bestStreakDays).toBe(3);

    // If yesterday (12-12) also missed core, currentStreakDays resets to 0
    const brokenYesterday = [...reviews.slice(0, 4), mkRev('2026-12-12', 2)];
    expect(computeCoreStreaks(brokenYesterday, '2026-12-13').currentStreakDays).toBe(0);

    const tasks: Task[] = [
      makeTask({
        id: 'pt-1',
        plannedDate: '2026-12-12',
        status: 'done',
        estimatedMinutes: 60,
        actualMinutes: 75,
      }),
    ];
    const report = computePeriodReport(reviews, tasks, '7d', '2026-12-13');
    expect(report.recordedDays).toBe(5);
    expect(report.coreCompletionRate).toBe(100);
    expect(report.currentStreakDays).toBe(2);

    const heatmap = buildHeatmap(reviews, tasks, '2026-12-13', 26);
    expect(heatmap).toHaveLength(26 * 7);
    const dec12 = heatmap.find((c) => c.date === '2026-12-12');
    expect(dec12?.level).toBe(4);

    const points = getEstimationPoints(tasks, '7d', '2026-12-13');
    expect(points).toHaveLength(1);
    expect(points[0].ratio).toBe(1.25);
  });
});
