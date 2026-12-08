import type { DayReview, Task, UnfinishedReason } from '@/types/domain';
import { addDays, getLocalDateKey } from '@/utils/date';

export type BudgetStatus = 'normal' | 'near_limit' | 'overloaded';

export interface BudgetSummary {
  coreMinutes: number;
  optionalMinutes: number;
  totalMinutes: number;
  completedMinutes: number;
  budgetMinutes: number;
  remainingMinutes: number; // negative when overloaded
  usagePercent: number;
  coreCount: number;
  totalCount: number;
  completedCount: number;
  status: BudgetStatus;
}

export function getDayBudgetSummary(
  dayTasks: Task[],
  budgetMinutes: number
): BudgetSummary {
  const activeTasks = dayTasks.filter((t) => t.status !== 'dropped');
  const coreTasks = activeTasks.filter((t) => t.tier === 'core');
  const optionalTasks = activeTasks.filter((t) => t.tier === 'optional');

  const coreMinutes = coreTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const optionalMinutes = optionalTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const totalMinutes = coreMinutes + optionalMinutes;
  const completedTasks = activeTasks.filter((t) => t.status === 'done');
  const completedMinutes = completedTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);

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
    completedMinutes,
    budgetMinutes: safeBudget,
    remainingMinutes,
    usagePercent,
    coreCount: coreTasks.length,
    totalCount: activeTasks.length,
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
  estimationBiasPercent: number; // e.g. +35 means planned 35% more than finished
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
      estimationBiasPercent: 0,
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

  // Round recommended budget to nearest 30 minutes, bounded [120, 600]
  const rawRec = Math.round((avgCompletedMinutes * 1.1) / 30) * 30;
  const recommendedBudgetMinutes =
    avgCompletedMinutes > 0 ? Math.max(120, Math.min(600, rawRec)) : null;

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
    estimationBiasPercent,
    recommendedBudgetMinutes,
    topReasons,
    dailySeries,
  };
}
