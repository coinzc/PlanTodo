import type { DayReview, Task, TaskTier, UnfinishedReason } from '@/types/domain';
import { addDays, getLocalDateKey, parseLocalDateKey } from '@/utils/date';

export type BudgetStatus = 'normal' | 'near_limit' | 'overloaded';

export interface BudgetSummary {
  coreMinutes: number;
  optionalMinutes: number;
  totalMinutes: number;
  eventMinutes: number;
  eventCount: number;
  completedMinutes: number;
  effectiveCompletedMinutes: number; // Includes partial credit from focus time & subtasks
  budgetMinutes: number;
  remainingMinutes: number; // negative when overloaded
  usagePercent: number;
  coreCount: number;
  totalCount: number;
  completedCount: number;
  status: BudgetStatus;
}

/**
 * Computes effective progress minutes for a day:
 * - Completed tasks count 100% of their estimatedMinutes
 * - In-progress tasks earn partial credit (capped at 90% of estimatedMinutes so 100% requires checking off)
 *   based on max(logged actualMinutes, completed subtask proportion * estimatedMinutes).
 */
export function getEffectiveCompletedMinutes(dayTasks: Task[]): number {
  let total = 0;
  for (const task of dayTasks) {
    if (task.status === 'dropped') continue;
    if (task.status === 'done') {
      total += task.estimatedMinutes;
      continue;
    }
    const subRatio =
      task.subtasks.length > 0
        ? task.subtasks.filter((s) => s.done).length / task.subtasks.length
        : 0;
    const subtaskMinutes = Math.round(subRatio * task.estimatedMinutes);
    const partial = Math.max(task.actualMinutes, subtaskMinutes);
    if (partial > 0) {
      total += Math.min(Math.round(task.estimatedMinutes * 0.9), partial);
    }
  }
  return total;
}

export function getDayBudgetSummary(
  dayTasks: Task[],
  budgetMinutes: number
): BudgetSummary {
  const activeTasks = dayTasks.filter((t) => t.status !== 'dropped');
  const eventTasks = activeTasks.filter((t) => t.kind === 'event');
  const focusTasks = activeTasks.filter((t) => t.kind !== 'event');
  const coreTasks = focusTasks.filter((t) => t.tier === 'core');
  const optionalTasks = focusTasks.filter((t) => t.tier === 'optional');

  const coreMinutes = coreTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const optionalMinutes = optionalTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const totalMinutes = coreMinutes + optionalMinutes;
  const eventMinutes = eventTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const completedTasks = focusTasks.filter((t) => t.status === 'done');
  const completedMinutes = completedTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const effectiveCompletedMinutes = getEffectiveCompletedMinutes(focusTasks);

  const safeBudget = Math.max(30, budgetMinutes);
  const usagePercent = Math.round((totalMinutes / safeBudget) * 100);
  const remainingMinutes = safeBudget - totalMinutes;

  let status: BudgetStatus = 'normal';
  if (totalMinutes > safeBudget) {
    status = 'overloaded';
  } else if (usagePercent >= 85) {
    status = 'near_limit';
  }

  return {
    coreMinutes,
    optionalMinutes,
    totalMinutes,
    eventMinutes,
    eventCount: eventTasks.length,
    completedMinutes,
    effectiveCompletedMinutes,
    budgetMinutes: safeBudget,
    remainingMinutes,
    usagePercent,
    coreCount: coreTasks.length,
    totalCount: focusTasks.length,
    completedCount: completedTasks.length,
    status,
  };
}

export type PacingLevel = 'empty' | 'ahead' | 'on_track' | 'lagging' | 'completed';

export interface PacingStatus {
  elapsedPercent: number;
  completionPercent: number;
  lagPercent: number; // positive when time elapsed > completion
  level: PacingLevel;
  message: string;
}

export function getPacingStatus(
  elapsedPercent: number,
  completedMinutes: number,
  plannedMinutes: number
): PacingStatus {
  if (plannedMinutes <= 0) {
    return {
      elapsedPercent,
      completionPercent: 0,
      lagPercent: 0,
      level: 'empty',
      message: '今天还没有排入计划，先挑 1–3 件核心事开始吧。',
    };
  }

  const completionPercent = Math.min(
    100,
    Math.round((completedMinutes / plannedMinutes) * 100)
  );

  if (completionPercent >= 100) {
    return {
      elapsedPercent,
      completionPercent: 100,
      lagPercent: 0,
      level: 'completed',
      message: '今日计划已全部推进完成，可以提前放松或规划明天。',
    };
  }

  const lagPercent = elapsedPercent - completionPercent;

  if (lagPercent >= 25) {
    return {
      elapsedPercent,
      completionPercent,
      lagPercent,
      level: 'lagging',
      message: `白天已过 ${elapsedPercent}%，计划推进 ${completionPercent}% — 节奏明显落后，建议立即聚焦核心任务或果断精简备选项。`,
    };
  }

  if (lagPercent >= 15) {
    return {
      elapsedPercent,
      completionPercent,
      lagPercent,
      level: 'lagging',
      message: `白天已过 ${elapsedPercent}%，计划推进 ${completionPercent}% — 稍微落后于时间，开启下一项专注就能追上。`,
    };
  }

  if (completionPercent > elapsedPercent + 10) {
    return {
      elapsedPercent,
      completionPercent,
      lagPercent,
      level: 'ahead',
      message: `计划推进 ${completionPercent}%，领先于时间节奏（${elapsedPercent}%），保持这个步调。`,
    };
  }

  return {
    elapsedPercent,
    completionPercent,
    lagPercent,
    level: 'on_track',
    message: `白天已过 ${elapsedPercent}%，计划推进 ${completionPercent}% — 进度与时间基本同步。`,
  };
}

export interface ReviewInsights {
  daysWindow: number;
  recordedDays: number;
  averageCompletionRate: number; // 0..100
  averageCoreRate: number; // 0..100
  avgPlannedMinutes: number;
  avgCompletedMinutes: number;
  avgActualMinutes: number | null; // Average logged focus minutes on completed tasks
  estimationBiasPercent: number; // e.g. +35 means planned 35% more than finished
  effortAccuracyBiasPercent: number | null; // e.g. +18 means actual logged effort was 18% longer than estimated
  recommendedBudgetMinutes: number | null;
  topReasons: Array<{ reason: UnfinishedReason; count: number }>;
  dailySeries: Array<{
    date: string;
    completionRate: number | null;
    plannedMinutes: number;
    completedMinutes: number;
  }>;
}

export function computeReviewInsights(
  reviews: DayReview[],
  daysWindow: 7 | 30,
  todayKey: string = getLocalDateKey()
): ReviewInsights {
  const reviewMap = new Map(reviews.map((r) => [r.date, r]));
  const dailySeries: ReviewInsights['dailySeries'] = [];

  for (let i = daysWindow - 1; i >= 0; i--) {
    const date = addDays(todayKey, -i);
    const rev = reviewMap.get(date);
    if (rev && rev.plannedMinutes > 0) {
      dailySeries.push({
        date,
        completionRate: Math.min(
          100,
          Math.round((rev.completedMinutes / rev.plannedMinutes) * 100)
        ),
        plannedMinutes: rev.plannedMinutes,
        completedMinutes: rev.completedMinutes,
      });
    } else if (rev) {
      dailySeries.push({
        date,
        completionRate: 0,
        plannedMinutes: 0,
        completedMinutes: 0,
      });
    } else {
      dailySeries.push({
        date,
        completionRate: null,
        plannedMinutes: 0,
        completedMinutes: 0,
      });
    }
  }

  const startKey = addDays(todayKey, -(daysWindow - 1));
  const inWindow = reviews.filter((r) => r.date >= startKey && r.date <= todayKey);
  const recordedDays = inWindow.length;

  if (recordedDays === 0) {
    return {
      daysWindow,
      recordedDays: 0,
      averageCompletionRate: 0,
      averageCoreRate: 0,
      avgPlannedMinutes: 0,
      avgCompletedMinutes: 0,
      avgActualMinutes: null,
      estimationBiasPercent: 0,
      effortAccuracyBiasPercent: null,
      recommendedBudgetMinutes: null,
      topReasons: [],
      dailySeries,
    };
  }

  const totalPlanned = inWindow.reduce((sum, r) => sum + r.plannedMinutes, 0);
  const totalCompleted = inWindow.reduce((sum, r) => sum + r.completedMinutes, 0);
  const totalCorePlanned = inWindow.reduce((sum, r) => sum + r.corePlannedCount, 0);
  const totalCoreCompleted = inWindow.reduce((sum, r) => sum + r.coreCompletedCount, 0);

  const avgPlannedMinutes = Math.round(totalPlanned / recordedDays);
  const avgCompletedMinutes = Math.round(totalCompleted / recordedDays);

  const averageCompletionRate =
    totalPlanned > 0 ? Math.min(100, Math.round((totalCompleted / totalPlanned) * 100)) : 0;
  const averageCoreRate =
    totalCorePlanned > 0
      ? Math.min(100, Math.round((totalCoreCompleted / totalCorePlanned) * 100))
      : 0;

  // How much more time was planned than actually finished
  const estimationBiasPercent =
    avgCompletedMinutes > 0
      ? Math.round(((avgPlannedMinutes - avgCompletedMinutes) / avgCompletedMinutes) * 100)
      : avgPlannedMinutes > 0
        ? 100
        : 0;

  // Real logged effort accuracy (actualCompletedMinutes vs completedMinutes)
  const withActual = inWindow.filter(
    (r) => typeof r.actualCompletedMinutes === 'number' && r.actualCompletedMinutes > 0 && r.completedMinutes > 0
  );
  let avgActualMinutes: number | null = null;
  let effortAccuracyBiasPercent: number | null = null;
  if (withActual.length > 0) {
    const sumActual = withActual.reduce((s, r) => s + (r.actualCompletedMinutes ?? 0), 0);
    const sumEstCompleted = withActual.reduce((s, r) => s + r.completedMinutes, 0);
    avgActualMinutes = Math.round(sumActual / withActual.length);
    effortAccuracyBiasPercent = Math.round(
      ((sumActual - sumEstCompleted) / sumEstCompleted) * 100
    );
  }

  // Round recommended budget to nearest 30 minutes, bounded [120, 600]
  const baselineForRec = avgActualMinutes ?? avgCompletedMinutes;
  const rawRec = Math.round((baselineForRec * 1.1) / 30) * 30;
  const recommendedBudgetMinutes =
    baselineForRec > 0 ? Math.max(120, Math.min(600, rawRec)) : null;

  const reasonCounts = new Map<UnfinishedReason, number>();
  for (const rev of inWindow) {
    for (const reason of rev.reasons) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
    }
  }

  const topReasons = Array.from(reasonCounts.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  return {
    daysWindow,
    recordedDays,
    averageCompletionRate,
    averageCoreRate,
    avgPlannedMinutes,
    avgCompletedMinutes,
    avgActualMinutes,
    estimationBiasPercent,
    effortAccuracyBiasPercent,
    recommendedBudgetMinutes,
    topReasons,
    dailySeries,
  };
}

export interface EstimationBiasResult {
  bias: number; // Clamped to [0.7, 2.0], returns 1 when samples < 5
  samples: number;
  rawRatio: number;
}

/**
 * Computes personal estimation bias from completed tasks in the last `windowDays`
 * where both `estimatedMinutes > 0` and `actualMinutes > 0`.
 * Returns `bias = 1` until at least 5 samples are collected.
 */
export function getEstimationBias(
  tasks: Task[],
  todayKey: string = getLocalDateKey(),
  windowDays = 14
): EstimationBiasResult {
  const startKey = addDays(todayKey, -(Math.max(1, windowDays) - 1));
  const eligible = tasks.filter((t) => {
    if (t.status !== 'done' || t.actualMinutes <= 0 || t.estimatedMinutes <= 0) {
      return false;
    }
    const dateKey =
      t.plannedDate ??
      (t.completedAt ? getLocalDateKey(new Date(t.completedAt)) : null);
    return Boolean(dateKey && dateKey >= startKey && dateKey <= todayKey);
  });

  const samples = eligible.length;
  if (samples === 0) {
    return { bias: 1, samples: 0, rawRatio: 1 };
  }

  const sumActual = eligible.reduce((s, t) => s + t.actualMinutes, 0);
  const sumEstimated = eligible.reduce((s, t) => s + t.estimatedMinutes, 0);
  const rawRatio = sumEstimated > 0 ? sumActual / sumEstimated : 1;

  if (samples < 5) {
    return {
      bias: 1,
      samples,
      rawRatio: Math.round(rawRatio * 100) / 100,
    };
  }

  const clamped = Math.max(0.7, Math.min(2.0, rawRatio));
  return {
    bias: Math.round(clamped * 100) / 100,
    samples,
    rawRatio: Math.round(rawRatio * 100) / 100,
  };
}

export type ReviewRange = '7d' | 'week' | 'month';

export interface PeriodBounds {
  startKey: string;
  endKey: string;
  prevStartKey: string;
  prevEndKey: string;
  label: string;
}

export function resolvePeriodBounds(
  range: ReviewRange,
  anchorKey: string = getLocalDateKey()
): PeriodBounds {
  if (range === '7d') {
    const startKey = addDays(anchorKey, -6);
    return {
      startKey,
      endKey: anchorKey,
      prevStartKey: addDays(anchorKey, -13),
      prevEndKey: addDays(anchorKey, -7),
      label: '近 7 天',
    };
  }

  const anchorDate = parseLocalDateKey(anchorKey);
  if (range === 'week') {
    // Natural week: Monday (0) .. Sunday (6)
    const dayOfWeek = (anchorDate.getDay() + 6) % 7;
    const mondayKey = addDays(anchorKey, -dayOfWeek);
    const sundayKey = addDays(mondayKey, 6);
    const prevMondayKey = addDays(mondayKey, -7);
    const prevSundayKey = addDays(mondayKey, -1);
    return {
      startKey: mondayKey,
      endKey: sundayKey,
      prevStartKey: prevMondayKey,
      prevEndKey: prevSundayKey,
      label: `本周 (${mondayKey.slice(5).replace('-', '.')}–${sundayKey.slice(5).replace('-', '.')})`,
    };
  }

  // Calendar month
  const year = anchorDate.getFullYear();
  const monthIdx = anchorDate.getMonth();
  const startKey = getLocalDateKey(new Date(year, monthIdx, 1));
  const endKey = getLocalDateKey(new Date(year, monthIdx + 1, 0));
  const prevStartKey = getLocalDateKey(new Date(year, monthIdx - 1, 1));
  const prevEndKey = getLocalDateKey(new Date(year, monthIdx, 0));
  return {
    startKey,
    endKey,
    prevStartKey,
    prevEndKey,
    label: `本月 (${monthIdx + 1}月)`,
  };
}

export interface PeriodReport {
  range: ReviewRange;
  bounds: PeriodBounds;
  recordedDays: number;
  completionRate: number;
  prevCompletionRate: number | null;
  completionRateDelta: number | null;
  coreCompletionRate: number;
  prevCoreCompletionRate: number | null;
  coreRateDelta: number | null;
  totalPlannedMinutes: number;
  totalCompletedMinutes: number;
  totalActualMinutes: number;
  currentStreakDays: number;
  bestStreakDays: number;
  recommendedBudgetMinutes: number | null;
  reasonDistribution: Array<{
    reason: UnfinishedReason;
    count: number;
    percent: number;
  }>;
  dailySeries: Array<{
    date: string;
    completionRate: number | null;
    plannedMinutes: number;
    completedMinutes: number;
  }>;
}

function isCoreGoalMet(review: DayReview | undefined): boolean {
  if (!review) return false;
  return review.corePlannedCount > 0 && review.coreCompletedCount >= review.corePlannedCount;
}

export function computeCoreStreaks(
  reviews: DayReview[],
  anchorKey: string = getLocalDateKey()
): { currentStreakDays: number; bestStreakDays: number } {
  if (reviews.length === 0) {
    return { currentStreakDays: 0, bestStreakDays: 0 };
  }

  const byDate = new Map(reviews.map((r) => [r.date, r]));

  // Current streak: if today is already closed & met, count from today backwards;
  // otherwise count from yesterday backwards (so morning before shutdown doesn't zero yesterday's streak).
  // Any missing day or unmet core day immediately resets the streak to 0.
  let currentStreakDays = 0;
  let cursor = byDate.has(anchorKey) ? anchorKey : addDays(anchorKey, -1);
  while (isCoreGoalMet(byDate.get(cursor))) {
    currentStreakDays += 1;
    cursor = addDays(cursor, -1);
  }

  // Best streak across sorted review history (strictly consecutive calendar days)
  const sortedDates = [...byDate.keys()].sort();
  let bestStreakDays = 0;
  let running = 0;
  let prevMetDate: string | null = null;

  for (const d of sortedDates) {
    const rev = byDate.get(d);
    if (isCoreGoalMet(rev)) {
      if (prevMetDate && addDays(prevMetDate, 1) === d) {
        running += 1;
      } else {
        running = 1;
      }
      prevMetDate = d;
      if (running > bestStreakDays) bestStreakDays = running;
    } else {
      running = 0;
      prevMetDate = null;
    }
  }

  return { currentStreakDays, bestStreakDays };
}

export function computePeriodReport(
  reviews: DayReview[],
  tasks: Task[],
  range: ReviewRange,
  anchorKey: string = getLocalDateKey()
): PeriodReport {
  const bounds = resolvePeriodBounds(range, anchorKey);
  const effectiveEnd = bounds.endKey > anchorKey ? anchorKey : bounds.endKey;

  const currReviews = reviews.filter(
    (r) => r.date >= bounds.startKey && r.date <= bounds.endKey
  );
  const prevReviews = reviews.filter(
    (r) => r.date >= bounds.prevStartKey && r.date <= bounds.prevEndKey
  );

  const summarize = (list: DayReview[]) => {
    if (list.length === 0) {
      return {
        plannedMin: 0,
        completedMin: 0,
        actualMin: 0,
        compRate: null as number | null,
        coreRate: null as number | null,
      };
    }
    const plannedMin = list.reduce((s, r) => s + r.plannedMinutes, 0);
    const completedMin = list.reduce((s, r) => s + r.completedMinutes, 0);
    const actualMin = list.reduce((s, r) => s + (r.actualCompletedMinutes ?? 0), 0);
    const corePlan = list.reduce((s, r) => s + r.corePlannedCount, 0);
    const coreDone = list.reduce((s, r) => s + r.coreCompletedCount, 0);
    return {
      plannedMin,
      completedMin,
      actualMin,
      compRate:
        plannedMin > 0 ? Math.min(100, Math.round((completedMin / plannedMin) * 100)) : 0,
      coreRate: corePlan > 0 ? Math.min(100, Math.round((coreDone / corePlan) * 100)) : 0,
    };
  };

  const curr = summarize(currReviews);
  const prev = summarize(prevReviews);

  // Also sum task-level actualMinutes in range if higher than review snapshot
  const taskActualInPeriod = tasks
    .filter(
      (t) =>
        t.status === 'done' &&
        t.actualMinutes > 0 &&
        t.plannedDate &&
        t.plannedDate >= bounds.startKey &&
        t.plannedDate <= bounds.endKey
    )
    .reduce((s, t) => s + t.actualMinutes, 0);
  const totalActualMinutes = Math.max(curr.actualMin, taskActualInPeriod);

  const completionRate = curr.compRate ?? 0;
  const coreCompletionRate = curr.coreRate ?? 0;
  const completionRateDelta =
    curr.compRate !== null && prev.compRate !== null ? curr.compRate - prev.compRate : null;
  const coreRateDelta =
    curr.coreRate !== null && prev.coreRate !== null ? curr.coreRate - prev.coreRate : null;

  const { currentStreakDays, bestStreakDays } = computeCoreStreaks(reviews, anchorKey);

  // Recommended daily budget based on period daily average
  let recommendedBudgetMinutes: number | null = null;
  if (currReviews.length > 0) {
    const avgDaily = Math.round(
      (totalActualMinutes > 0 ? totalActualMinutes : curr.completedMin) / currReviews.length
    );
    if (avgDaily > 0) {
      const rounded30 = Math.round((avgDaily * 1.1) / 30) * 30;
      recommendedBudgetMinutes = Math.max(120, Math.min(600, rounded30));
    }
  }

  // Unfinished reason distribution
  const reasonCounts = new Map<UnfinishedReason, number>();
  let totalReasonMentions = 0;
  for (const r of currReviews) {
    for (const reason of r.reasons) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      totalReasonMentions += 1;
    }
  }
  const reasonDistribution = Array.from(reasonCounts.entries())
    .map(([reason, count]) => ({
      reason,
      count,
      percent:
        totalReasonMentions > 0 ? Math.round((count / totalReasonMentions) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Daily series from startKey .. effectiveEnd
  const reviewMap = new Map(reviews.map((r) => [r.date, r]));
  const dailySeries: PeriodReport['dailySeries'] = [];
  let dayCursor = bounds.startKey;
  let guard = 0;
  while (dayCursor <= effectiveEnd && guard < 45) {
    const rev = reviewMap.get(dayCursor);
    if (rev && rev.plannedMinutes > 0) {
      dailySeries.push({
        date: dayCursor,
        completionRate: Math.min(
          100,
          Math.round((rev.completedMinutes / rev.plannedMinutes) * 100)
        ),
        plannedMinutes: rev.plannedMinutes,
        completedMinutes: rev.completedMinutes,
      });
    } else if (rev) {
      dailySeries.push({
        date: dayCursor,
        completionRate: 0,
        plannedMinutes: 0,
        completedMinutes: 0,
      });
    } else {
      dailySeries.push({
        date: dayCursor,
        completionRate: null,
        plannedMinutes: 0,
        completedMinutes: 0,
      });
    }
    dayCursor = addDays(dayCursor, 1);
    guard += 1;
  }

  return {
    range,
    bounds,
    recordedDays: currReviews.length,
    completionRate,
    prevCompletionRate: prev.compRate,
    completionRateDelta,
    coreCompletionRate,
    prevCoreCompletionRate: prev.coreRate,
    coreRateDelta,
    totalPlannedMinutes: curr.plannedMin,
    totalCompletedMinutes: curr.completedMin,
    totalActualMinutes,
    currentStreakDays,
    bestStreakDays,
    recommendedBudgetMinutes,
    reasonDistribution,
    dailySeries,
  };
}

export interface HeatmapCell {
  date: string;
  weekdayIndex: number; // 0 = Mon .. 6 = Sun
  weekIndex: number; // 0 .. weeks-1
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  closedOut: boolean;
  coreDone: number;
  corePlanned: number;
  completedCount: number;
  plannedCount: number;
}

export function buildHeatmap(
  reviews: DayReview[],
  tasks: Task[],
  anchorKey: string = getLocalDateKey(),
  weeks = 26
): HeatmapCell[] {
  const safeWeeks = Math.max(4, Math.min(53, weeks));
  const anchorDate = parseLocalDateKey(anchorKey);
  const anchorMonOffset = (anchorDate.getDay() + 6) % 7; // 0=Mon..6=Sun
  const currentWeekMonday = addDays(anchorKey, -anchorMonOffset);
  const startMonday = addDays(currentWeekMonday, -(safeWeeks - 1) * 7);

  const reviewMap = new Map(reviews.map((r) => [r.date, r]));
  const tasksByDate = new Map<string, Task[]>();
  for (const t of tasks) {
    if (t.bucket === 'planned' && t.plannedDate && t.status !== 'dropped') {
      const list = tasksByDate.get(t.plannedDate) ?? [];
      list.push(t);
      tasksByDate.set(t.plannedDate, list);
    }
  }

  const cells: HeatmapCell[] = [];
  for (let w = 0; w < safeWeeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = addDays(startMonday, w * 7 + d);
      const isFuture = date > anchorKey;
      const rev = reviewMap.get(date);
      const dayTasks = tasksByDate.get(date) ?? [];

      const closedOut = Boolean(rev);
      const plannedCount = rev ? rev.plannedCount : dayTasks.length;
      const completedCount = rev
        ? rev.completedCount
        : dayTasks.filter((t) => t.status === 'done').length;
      const corePlanned = rev
        ? rev.corePlannedCount
        : dayTasks.filter((t) => t.tier === 'core').length;
      const coreDone = rev
        ? rev.coreCompletedCount
        : dayTasks.filter((t) => t.tier === 'core' && t.status === 'done').length;

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (!isFuture) {
        if (closedOut && corePlanned > 0 && coreDone >= corePlanned) {
          level = 4;
        } else if (closedOut && plannedCount > 0) {
          const ratio = completedCount / plannedCount;
          if (ratio >= 0.75 || (corePlanned > 0 && coreDone / corePlanned >= 0.66)) {
            level = 3;
          } else if (ratio >= 0.45 || coreDone >= 1) {
            level = 2;
          } else {
            level = 1;
          }
        } else if (completedCount > 0) {
          // Active unclosed day (e.g. today in progress)
          level = completedCount >= 3 ? 2 : 1;
        }
      }

      cells.push({
        date,
        weekdayIndex: d,
        weekIndex: w,
        level,
        isFuture,
        closedOut,
        coreDone,
        corePlanned,
        completedCount,
        plannedCount,
      });
    }
  }

  return cells;
}

export interface EstimationPoint {
  taskId: string;
  title: string;
  date: string;
  tier: TaskTier;
  estimated: number;
  actual: number;
  ratio: number;
}

export function getEstimationPoints(
  tasks: Task[],
  range: ReviewRange,
  anchorKey: string = getLocalDateKey()
): EstimationPoint[] {
  const bounds = resolvePeriodBounds(range, anchorKey);
  // For '7d' or 'week', still allow a minimum 14-day lookback if fewer than 3 samples exist in the narrow window,
  // or strictly filter within range? Strictly filtering within range (with 30d window for 'month') is cleanest and matches the tab!
  const startKey =
    range === 'month' && bounds.startKey > addDays(anchorKey, -29)
      ? addDays(anchorKey, -29)
      : bounds.startKey;

  return tasks
    .filter((t) => {
      if (t.status !== 'done' || t.estimatedMinutes <= 0 || t.actualMinutes <= 0) {
        return false;
      }
      const d =
        t.plannedDate ??
        (t.completedAt ? getLocalDateKey(new Date(t.completedAt)) : null);
      return Boolean(d && d >= startKey && d <= bounds.endKey);
    })
    .map((t) => {
      const date =
        t.plannedDate ??
        (t.completedAt ? getLocalDateKey(new Date(t.completedAt)) : anchorKey);
      return {
        taskId: t.id,
        title: t.title,
        date,
        tier: t.tier,
        estimated: t.estimatedMinutes,
        actual: t.actualMinutes,
        ratio: Math.round((t.actualMinutes / t.estimatedMinutes) * 100) / 100,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
