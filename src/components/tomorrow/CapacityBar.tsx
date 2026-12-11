import { Minus, Plus } from 'lucide-react';
import type { BudgetSummary } from '@/utils/metrics';
import { formatHM } from '@/utils/date';
import { StatusChip } from '@/components/shared/StatusChip';

interface CapacityBarProps {
  summary: BudgetSummary;
  onChangeBudget: (minutes: number) => void;
  variant?: 'inline' | 'rail';
}

const MIN_BUDGET = 120;
const MAX_BUDGET = 600;
const BUDGET_STEP = 30;

export function CapacityBar({
  summary,
  onChangeBudget,
  variant = 'inline',
}: CapacityBarProps) {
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

  const statusBadge = isOver ? (
    <StatusChip tone="danger" className="num">
      超出 {formatHM(Math.abs(summary.remainingMinutes))}
    </StatusChip>
  ) : isNear ? (
    <StatusChip tone="amber" className="num">
      缓冲偏紧 · 余 {formatHM(summary.remainingMinutes)}
    </StatusChip>
  ) : (
    <span className="num text-caption text-ink-3">
      余 {formatHM(summary.remainingMinutes)}
    </span>
  );

  if (variant === 'rail') {
    return (
      <section className="card p-5" aria-label="明日容量预算">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-body-sm font-semibold text-ink">明日容量</h3>
          {statusBadge}
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span
            className={`num text-display font-medium ${
              isOver ? 'text-danger' : 'text-ink'
            }`}
          >
            {formatHM(summary.totalMinutes)}
          </span>
          <span className="num text-title text-ink-3 font-normal">
            / {formatHM(summary.budgetMinutes)}
          </span>
        </div>

        {/* Segmented Capacity Bar */}
        <div className="mt-3.5 h-2 w-full rounded-full bg-rule overflow-hidden flex">
          <div
            className={`h-full transition-all duration-300 ${
              isOver ? 'bg-danger' : 'bg-accent'
            }`}
            style={{ width: `${coreWidth}%` }}
            title={`核心：${formatHM(summary.coreMinutes)}`}
          />
          <div
            className={`h-full transition-all duration-300 ${
              isOver ? 'bg-danger/45' : 'bg-accent/45'
            }`}
            style={{ width: `${optionalWidth}%` }}
            title={`备选：${formatHM(summary.optionalMinutes)}`}
          />
          {isNear && remainingWidth > 0 && (
            <div
              className="hatch-amber h-full transition-all duration-300"
              style={{ width: `${remainingWidth}%` }}
              title={`剩余缓冲：${formatHM(summary.remainingMinutes)}`}
            />
          )}
        </div>

        {/* Breakdown legend */}
        <div className="mt-3 flex items-center justify-between text-caption text-ink-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${isOver ? 'bg-danger' : 'bg-accent'}`}
            />
            核心 <span className="num text-ink-2">{formatHM(summary.coreMinutes)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                isOver ? 'bg-danger/45' : 'bg-accent/45'
              }`}
            />
            备选{' '}
            <span className="num text-ink-2">{formatHM(summary.optionalMinutes)}</span>
          </span>
        </div>

        {/* Budget Stepper */}
        <div className="mt-4 pt-3.5 border-t border-rule/70 flex items-center justify-between">
          <span className="text-caption text-ink-3">每日可用预算</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={decrease}
              disabled={summary.budgetMinutes <= MIN_BUDGET}
              aria-label="减少每日预算 30 分钟"
              className="btn-icon h-7 w-7 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="num w-11 text-center text-body-sm font-medium text-ink">
              {formatHM(summary.budgetMinutes)}
            </span>
            <button
              type="button"
              onClick={increase}
              disabled={summary.budgetMinutes >= MAX_BUDGET}
              aria-label="增加每日预算 30 分钟"
              className="btn-icon h-7 w-7 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {isOver && (
          <p className="mt-2.5 text-caption text-danger leading-relaxed">
            超出预算 — 把备选退回收集箱，或调高明天的预算。
          </p>
        )}
      </section>
    );
  }

  return (
    <section aria-label="明日容量条">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-baseline">
            <span
              className={`num text-title font-medium ${
                isOver ? 'text-danger font-semibold' : 'text-ink'
              }`}
            >
              {formatHM(summary.totalMinutes)}
            </span>
            <span className="num text-title text-ink-3 font-normal">
              {' '}
              / {formatHM(summary.budgetMinutes)}
            </span>
          </div>
          {statusBadge}
        </div>

        {/* Stepper Budget Control */}
        <div className="flex items-center gap-1">
          <span className="mr-1 text-caption text-ink-3">预算</span>
          <button
            type="button"
            onClick={decrease}
            disabled={summary.budgetMinutes <= MIN_BUDGET}
            aria-label="减少每日预算 30 分钟"
            className="btn-icon h-7 w-7 disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="num w-11 text-center text-body-sm text-ink">
            {formatHM(summary.budgetMinutes)}
          </span>
          <button
            type="button"
            onClick={increase}
            disabled={summary.budgetMinutes >= MAX_BUDGET}
            aria-label="增加每日预算 30 分钟"
            className="btn-icon h-7 w-7 disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Segmented Capacity Bar */}
      <div className="mt-2.5 h-1.5 w-full rounded-full bg-rule overflow-hidden flex">
        <div
          className={`h-full transition-all duration-300 ${
            isOver ? 'bg-danger' : 'bg-accent'
          }`}
          style={{ width: `${coreWidth}%` }}
          title={`核心：${formatHM(summary.coreMinutes)}`}
        />
        <div
          className={`h-full transition-all duration-300 ${
            isOver ? 'bg-danger/45' : 'bg-accent/45'
          }`}
          style={{ width: `${optionalWidth}%` }}
          title={`备选：${formatHM(summary.optionalMinutes)}`}
        />
        {isNear && remainingWidth > 0 && (
          <div
            className="hatch-amber h-full transition-all duration-300"
            style={{ width: `${remainingWidth}%` }}
            title={`剩余缓冲：${formatHM(summary.remainingMinutes)}`}
          />
        )}
      </div>

      {isOver && (
        <p className="mt-1.5 text-caption text-danger">
          超出预算 — 把备选移回收集箱，或调高明天的预算。
        </p>
      )}
    </section>
  );
}
