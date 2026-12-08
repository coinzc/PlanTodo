import { AlertTriangle, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import type { BudgetSummary } from '@/utils/metrics';
import { formatMinutes } from '@/utils/date';

interface BudgetRulerProps {
  summary: BudgetSummary;
  onChangeBudget: (minutes: number) => void;
}

export function BudgetRuler({ summary, onChangeBudget }: BudgetRulerProps) {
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

  return (
    <section
      className="paper-card rounded-2xl p-5"
      aria-label="明日时间预算标尺"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-muted)' }}
          >
            明日容量标尺
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className="font-numeric text-2xl font-semibold"
              style={{
                color: isOver
                  ? 'var(--signal-danger)'
                  : isNear
                    ? 'var(--signal-warn)'
                    : 'var(--ink-primary)',
              }}
            >
              {formatMinutes(summary.totalMinutes)}
            </span>
            <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
              / 可用预算 {formatMinutes(summary.budgetMinutes)}（{summary.usagePercent}%）
            </span>
          </div>
        </div>

        {/* Inline Budget Adjuster */}
        <div
          className="flex items-center gap-2.5 rounded-xl border px-3 py-2"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
          <label
            htmlFor="tomorrow-budget-slider"
            className="text-xs"
            style={{ color: 'var(--ink-secondary)' }}
          >
            当日预算
          </label>
          <input
            id="tomorrow-budget-slider"
            type="range"
            min={120}
            max={600}
            step={30}
            value={summary.budgetMinutes}
            onChange={(e) => onChangeBudget(Number(e.target.value))}
            className="w-24 accent-[#2F5D50] cursor-pointer"
          />
          <span
            className="font-numeric w-10 text-right text-xs font-medium"
            style={{ color: 'var(--ink-primary)' }}
          >
            {formatMinutes(summary.budgetMinutes)}
          </span>
        </div>
      </div>

      {/* Segmented Capacity Bar */}
      <div
        className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${coreWidth}%`,
            backgroundColor: isOver ? 'var(--signal-danger)' : 'var(--accent-primary)',
          }}
          title={`核心必做：${formatMinutes(summary.coreMinutes)}`}
        />
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${optionalWidth}%`,
            backgroundColor: isOver
              ? 'var(--signal-warn)'
              : 'rgba(47, 93, 80, 0.38)',
          }}
          title={`其他备选：${formatMinutes(summary.optionalMinutes)}`}
        />
      </div>

      {/* Legend */}
      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: isOver ? 'var(--signal-danger)' : 'var(--accent-primary)' }}
          />
          核心必做 {formatMinutes(summary.coreMinutes)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{
              backgroundColor: isOver
                ? 'var(--signal-warn)'
                : 'rgba(47, 93, 80, 0.38)',
            }}
          />
          其他备选 {formatMinutes(summary.optionalMinutes)}
        </span>
      </div>

      {/* Soft Overload Warning */}
      {isOver ? (
        <div
          className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: 'var(--signal-danger-soft)',
            color: 'var(--signal-danger)',
          }}
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            已超出明日可用预算 {formatMinutes(Math.abs(summary.remainingMinutes))}！建议退回部分备选至收集箱，或确认明天确实有更多专注时间。
          </span>
        </div>
      ) : (
        <div
          className="mt-3.5 flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs"
          style={{
            backgroundColor: isNear
              ? 'var(--signal-warn-soft)'
              : 'var(--bg-surface-subtle)',
            color: isNear ? 'var(--signal-warn)' : 'var(--ink-secondary)',
          }}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isNear
              ? `预算已接近上限，仅剩 ${formatMinutes(summary.remainingMinutes)} 缓冲时间，留点空白能应对临时打断。`
              : `还有 ${formatMinutes(summary.remainingMinutes)} 预算空间，克制地安排明天，完成感会远大于塞满清单。`}
          </span>
        </div>
      )}
    </section>
  );
}
