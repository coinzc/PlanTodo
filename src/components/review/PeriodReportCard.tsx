import { ArrowDownRight, ArrowUpRight, Flame } from 'lucide-react';
import type { PeriodReport } from '@/utils/metrics';
import { formatHM } from '@/utils/date';
import { StatusChip } from '@/components/shared/StatusChip';

interface PeriodReportCardProps {
  report: PeriodReport;
  defaultBudgetMinutes: number;
  onAdoptBudget: (budgetMinutes: number) => void;
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  if (delta === 0) {
    return <span className="num text-caption text-ink-3">较上期持平</span>;
  }
  const positive = delta > 0;
  return (
    <span
      className={`num inline-flex items-center gap-0.5 text-caption font-medium ${
        positive ? 'text-accent' : 'text-amber'
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3.5 w-3.5" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" />
      )}
      {positive ? `+${delta}%` : `${delta}%`}
    </span>
  );
}

export function PeriodReportCard({
  report,
  defaultBudgetMinutes,
  onAdoptBudget,
}: PeriodReportCardProps) {
  return (
    <div
      data-testid="period-report-cards"
      className="grid grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {/* KPI 1: Core Completion Rate */}
      <div className="card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-medium text-ink-3">核心达成率</p>
          <DeltaBadge delta={report.coreRateDelta} />
        </div>
        <p className="num mt-2 text-display font-medium text-ink">
          {report.coreCompletionRate}%
        </p>
        <p className="mt-2 text-caption text-ink-3">
          {report.bounds.label} · {report.recordedDays} 天归档
        </p>
      </div>

      {/* KPI 2: Consecutive Core Streak */}
      <div className="card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-medium text-ink-3">连续达标</p>
          {report.currentStreakDays >= 3 && (
            <StatusChip tone="accent">
              <Flame className="h-3 w-3 mr-0.5 inline" />
              稳健
            </StatusChip>
          )}
        </div>
        <p className="num mt-2 text-display font-medium text-ink">
          {report.currentStreakDays}
          <span className="ml-1 text-body-sm font-normal text-ink-3">天</span>
        </p>
        <p className="num mt-2 text-caption text-ink-3">
          核心全清 · 历史最高 {report.bestStreakDays} 天
        </p>
      </div>

      {/* KPI 3: Planned vs Completed / Actual Total */}
      <div className="card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-medium text-ink-3">总体完成率</p>
          <DeltaBadge delta={report.completionRateDelta} />
        </div>
        <p className="num mt-2 text-display font-medium text-ink">
          {report.completionRate}%
        </p>
        <p className="num mt-2 text-caption text-ink-3">
          完成 {formatHM(report.totalCompletedMinutes)} / 计划{' '}
          {formatHM(report.totalPlannedMinutes)}
          {report.totalActualMinutes > 0 &&
            ` · 实投 ${formatHM(report.totalActualMinutes)}`}
        </p>
      </div>

      {/* KPI 4: Realistic Recommended Budget */}
      <div className="card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-medium text-ink-3">建议每日预算</p>
          {report.recommendedBudgetMinutes !== null &&
            (defaultBudgetMinutes === report.recommendedBudgetMinutes ? (
              <StatusChip tone="accent">已采用</StatusChip>
            ) : (
              <button
                type="button"
                onClick={() => onAdoptBudget(report.recommendedBudgetMinutes!)}
                className="rounded-[5px] bg-accent-tint px-2 py-0.5 text-caption font-medium text-accent hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
              >
                采纳
              </button>
            ))}
        </div>
        <p className="num mt-2 text-display font-medium text-ink">
          {report.recommendedBudgetMinutes !== null
            ? formatHM(report.recommendedBudgetMinutes)
            : formatHM(defaultBudgetMinutes)}
        </p>
        <p className="num mt-2 text-caption text-ink-3">
          日均产出 +10% 缓冲建议
        </p>
      </div>
    </div>
  );
}
