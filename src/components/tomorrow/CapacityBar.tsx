import { Minus, Plus } from 'lucide-react';
import type { BudgetSummary } from '@/utils/metrics';
import { formatHM } from '@/utils/date';

interface CapacityBarProps {
  summary: BudgetSummary;
  onChangeBudget: (minutes: number) => void;
}

const MIN_BUDGET = 120;
const MAX_BUDGET = 600;
const BUDGET_STEP = 30;

export function CapacityBar({ summary, onChangeBudget }: CapacityBarProps) {
  const isOver = summary.status === 'overloaded';
  const isNear = summary.status === 'near_limit';

  const coreWidth = Math.min(
    100,
    Math.round((summary.coreMinutes / summary.budgetMinutes) * 100)
  );
  const optionalWidth = Math.min(
    Math.max(0, 100 - coreWidth),
    Math.round((summary.optionalMinutes / summary.budgetMinutes) * 100)
  );
  const remainingWidth = Math.max(0, 100 - coreWidth - optionalWidth);

  const decrease = () =>
    onChangeBudget(Math.max(MIN_BUDGET, summary.budgetMinutes - BUDGET_STEP));
  const increase = () =>
    onChangeBudget(Math.min(MAX_BUDGET, summary.budgetMinutes + BUDGET_STEP));

  return (
    <section className="mt-6" aria-label="明日容量条">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline">
          <span
            className={`num text-[15px] ${
              isOver ? 'text-danger font-medium' : 'text-ink'
            }`}
          >
            {formatHM(summary.totalMinutes)}
          </span>
          <span className="num text-[15px] text-ink-3">
            {' '}
            / {formatHM(summary.budgetMinutes)}
          </span>
          <span
            className={`num ml-2 text-xs ${
              isOver
                ? 'text-danger'
                : isNear
                  ? 'text-ink-2 font-medium'
                  : 'text-ink-3'
            }`}
          >
            {isOver
              ? `超出 ${formatHM(Math.abs(summary.remainingMinutes))}`
              : isNear
                ? `缓冲偏紧 · 余 ${formatHM(summary.remainingMinutes)}`
                : `余 ${formatHM(summary.remainingMinutes)}`}
          </span>
        </div>

        {/* Stepper Budget Control */}
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-ink-3">预算</span>
          <button
            type="button"
            onClick={decrease}
            disabled={summary.budgetMinutes <= MIN_BUDGET}
            aria-label="减少每日预算 30 分钟"
            className="btn-icon disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="num w-11 text-center text-[13px] text-ink">
            {formatHM(summary.budgetMinutes)}
          </span>
          <button
            type="button"
            onClick={increase}
            disabled={summary.budgetMinutes >= MAX_BUDGET}
            aria-label="增加每日预算 30 分钟"
            className="btn-icon disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Segmented Capacity Bar (with subtle hatched buffer exhaustion on 85%-100%) */}
      <div className="mt-2 h-1.5 w-full rounded-full bg-rule overflow-hidden flex">
        <div
          className={`h-full transition-all duration-300 ${
            isOver ? 'bg-danger' : 'bg-accent'
          }`}
          style={{ width: `${coreWidth}%` }}
          title={`核心：${formatHM(summary.coreMinutes)}`}
        />
        <div
          className={`h-full transition-all duration-300 ${
            isOver ? 'bg-danger/50' : 'bg-accent/45'
          }`}
          style={{ width: `${optionalWidth}%` }}
          title={`备选：${formatHM(summary.optionalMinutes)}`}
        />
        {isNear && remainingWidth > 0 && (
          <div
            className="hatch h-full transition-all duration-300"
            style={{ width: `${remainingWidth}%` }}
            title={`剩余缓冲：${formatHM(summary.remainingMinutes)}`}
          />
        )}
      </div>

      {isOver && (
        <p className="mt-1.5 text-xs text-danger">
          超出预算 — 把备选移回收集箱，或调高明天的预算。
        </p>
      )}
    </section>
  );
}
