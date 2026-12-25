import { useMemo } from 'react';
import { Inbox, Repeat, Sparkles, SunMedium } from 'lucide-react';
import type { RoutineTemplate, Task } from '@/types/domain';
import { calculateDayElapsedPercent, formatHM, getLocalDateKey } from '@/utils/date';
import { doesRoutineMatchDate, formatRoutineCadence } from '@/utils/routines';

interface MorningKickoffCardProps {
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
  budgetMinutes: number;
  defaultBudgetMinutes: number;
  routines: RoutineTemplate[];
  inboxTodos: Task[];
  onSetBudget: (minutes: number) => void;
  onApplyRoutine: (routine: RoutineTemplate, asCore: boolean) => void;
  onApplyAllRoutines: () => void;
  onPullInbox: (task: Task, asCore: boolean) => void;
  onGoTomorrow: () => void;
}

export function computeSuggestedRemainingBudget(
  now: Date,
  dayStartHour: number,
  dayEndHour: number,
  currentBudgetMinutes: number,
  defaultBudgetMinutes: number
): {
  suggestedBudget: number;
  remainingDayMinutes: number;
  elapsedPercent: number;
} | null {
  const startMin = dayStartHour * 60;
  const endMin = dayEndHour * 60;
  const totalDayMinutes = endMin - startMin;
  if (totalDayMinutes <= 60) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Only offer dynamic recalibration when at least 1 hour into daytime
  if (nowMin < startMin + 60 || nowMin >= endMin) return null;

  const remainingDayMinutes = Math.max(0, endMin - nowMin);
  const ratio = remainingDayMinutes / totalDayMinutes;
  const rawSuggested = defaultBudgetMinutes * ratio;
  const rounded = Math.round(rawSuggested / 30) * 30;
  const suggestedBudget = Math.max(120, Math.min(defaultBudgetMinutes, rounded));

  if (suggestedBudget >= currentBudgetMinutes) return null;

  return {
    suggestedBudget,
    remainingDayMinutes,
    elapsedPercent: calculateDayElapsedPercent(now, dayStartHour, dayEndHour),
  };
}

export function MorningKickoffCard({
  now,
  dayStartHour,
  dayEndHour,
  budgetMinutes,
  defaultBudgetMinutes,
  routines,
  inboxTodos,
  onSetBudget,
  onApplyRoutine,
  onApplyAllRoutines,
  onPullInbox,
  onGoTomorrow,
}: MorningKickoffCardProps) {
  const budgetSuggestion = useMemo(
    () =>
      computeSuggestedRemainingBudget(
        now,
        dayStartHour,
        dayEndHour,
        budgetMinutes,
        defaultBudgetMinutes
      ),
    [now, dayStartHour, dayEndHour, budgetMinutes, defaultBudgetMinutes]
  );

  const todayKey = getLocalDateKey(now);
  const sortedRoutines = useMemo(() => {
    const matched = routines.filter((r) => doesRoutineMatchDate(r, todayKey));
    const others = routines.filter((r) => !doesRoutineMatchDate(r, todayKey));
    return { matched, ordered: [...matched, ...others] };
  }, [routines, todayKey]);

  const matchedMinutes = sortedRoutines.matched.reduce(
    (sum, r) => sum + r.estimatedMinutes,
    0
  );
  const previewRoutines = sortedRoutines.ordered.slice(0, 6);
  const previewInbox = inboxTodos.slice(0, 6);

  return (
    <section
      data-testid="morning-kickoff-card"
      className="card px-6 py-6 space-y-5"
      aria-label="晨间开局"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <SunMedium className="h-4 w-4 text-accent" />
            <h2 className="text-title font-semibold text-ink">
              晨间开局 · 30 秒排定今天
            </h2>
          </div>
          <p className="mt-1 text-body-sm text-ink-3">
            挑出今天做完就值了的 1–3 件核心事，或一键注入常用例行项。今日预算{' '}
            <span className="num text-ink-2 font-medium">
              {formatHM(budgetMinutes)}
            </span>
            。
          </p>
        </div>

        <button
          type="button"
          onClick={onGoTomorrow}
          className="btn btn-ghost text-ink-2 shrink-0"
        >
          去规划明天 →
        </button>
      </div>

      {/* Dynamic Remaining Daytime Budget Calibration */}
      {budgetSuggestion && (
        <div
          data-testid="dynamic-budget-suggestion"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-ctl)] bg-amber-tint px-3.5 py-2.5 text-caption"
        >
          <span className="flex items-center gap-2 text-amber">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              今日白昼已过{' '}
              <span className="num font-semibold">{budgetSuggestion.elapsedPercent}%</span>
              （剩约{' '}
              <span className="num font-semibold">
                {formatHM(budgetSuggestion.remainingDayMinutes)}
              </span>
              ），建议将今日预算下调为{' '}
              <span className="num font-semibold">
                {formatHM(budgetSuggestion.suggestedBudget)}
              </span>{' '}
              以防过载
            </span>
          </span>
          <button
            type="button"
            onClick={() => onSetBudget(budgetSuggestion.suggestedBudget)}
            className="btn bg-surface text-amber hover:bg-canvas h-7 px-2.5 text-caption shadow-card shrink-0"
          >
            采用 {formatHM(budgetSuggestion.suggestedBudget)}
          </button>
        </div>
      )}

      {/* Two-Column Quick Pickers: Routines & Inbox */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Routines Column */}
        <div className="rounded-[var(--radius-ctl)] bg-sunken/65 border border-rule/60 p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
              <Repeat className="h-3.5 w-3.5 text-ink-3" />
              常用例行模板
              {routines.length > 0 && (
                <span className="num font-normal text-ink-3">({routines.length})</span>
              )}
            </span>
            {sortedRoutines.matched.length >= 1 && (
              <button
                type="button"
                onClick={onApplyAllRoutines}
                className="text-caption font-medium text-accent hover:underline cursor-pointer num"
              >
                一键注入匹配 ({sortedRoutines.matched.length}项 · {formatHM(matchedMinutes)})
              </button>
            )}
          </div>

          {previewRoutines.length === 0 ? (
            <p className="text-caption text-ink-3 leading-relaxed">
              还没有例行模板——可在「规划明天」右栏创建晨间固定事项，之后这里支持一键注入今天。
            </p>
          ) : (
            <div className="divide-y divide-rule/50">
              {previewRoutines.map((rtn) => {
                const matchesToday = doesRoutineMatchDate(rtn, todayKey);
                const cadenceLabel = formatRoutineCadence(rtn.daysOfWeek);
                return (
                  <div
                    key={rtn.id}
                    className={`flex items-center gap-2 py-2 first:pt-0 last:pb-0 text-body-sm ${
                      matchesToday ? '' : 'opacity-60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-ink">{rtn.title}</p>
                      <p className="text-[11px] text-ink-3 flex items-center gap-1.5 mt-0.5">
                        <span>{cadenceLabel}</span>
                        {rtn.defaultScheduledStart && (
                          <span className="num text-accent">
                            @{rtn.defaultScheduledStart}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="num text-caption text-ink-3 shrink-0">
                      {formatHM(rtn.estimatedMinutes)}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 text-caption">
                      <button
                        type="button"
                        onClick={() => onApplyRoutine(rtn, true)}
                        className="text-accent font-medium hover:underline cursor-pointer"
                      >
                        +核心
                      </button>
                      <button
                        type="button"
                        onClick={() => onApplyRoutine(rtn, false)}
                        className="text-ink-3 hover:text-ink cursor-pointer"
                      >
                        +备选
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inbox Column */}
        <div className="rounded-[var(--radius-ctl)] bg-sunken/65 border border-rule/60 p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink">
              <Inbox className="h-3.5 w-3.5 text-ink-3" />
              收集箱速挑
              {inboxTodos.length > 0 && (
                <span className="num font-normal text-ink-3">({inboxTodos.length})</span>
              )}
            </span>
          </div>

          {previewInbox.length === 0 ? (
            <p className="text-caption text-ink-3 leading-relaxed">
              收集箱当前为空，直接在下方记下今天要做的第 1 件事吧。
            </p>
          ) : (
            <div className="divide-y divide-rule/50">
              {previewInbox.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 py-2 first:pt-0 last:pb-0 text-body-sm"
                >
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {item.title}
                  </span>
                  <span className="num text-caption text-ink-3 shrink-0">
                    {formatHM(item.estimatedMinutes)}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0 text-caption">
                    <button
                      type="button"
                      onClick={() => onPullInbox(item, true)}
                      className="text-accent font-medium hover:underline cursor-pointer"
                    >
                      +核心
                    </button>
                    <button
                      type="button"
                      onClick={() => onPullInbox(item, false)}
                      className="text-ink-3 hover:text-ink cursor-pointer"
                    >
                      +备选
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
