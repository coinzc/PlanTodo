import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MAX_CORE_TASKS, type Task, type TaskKind, type TaskTier } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import {
  addDays,
  formatFriendlyDate,
  formatHM,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
import { getDayBudgetSummary, getEstimationBias } from '@/utils/metrics';
import {
  doesRoutineMatchDate,
  formatRoutineCadence,
  getPendingMatchingRoutines,
} from '@/utils/routines';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { SectionHeader } from '@/components/shared/SectionHeader';
import { TotalsRow } from '@/components/shared/TotalsRow';
import { TaskRow } from '@/components/shared/TaskRow';
import { TaskComposer } from '@/components/shared/TaskComposer';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { RoutineCadencePicker } from '@/components/shared/RoutineCadencePicker';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';
import { CapacityBar } from '@/components/tomorrow/CapacityBar';
import {
  TomorrowRail,
  type RoutineDraftInput,
} from '@/components/tomorrow/TomorrowRail';

interface TomorrowViewProps {
  now: Date;
  initialDateKey?: string | null;
}

export function TomorrowView({ now, initialDateKey }: TomorrowViewProps) {
  const todayKey = getLocalDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    initialDateKey && initialDateKey > todayKey ? initialDateKey : tomorrowKey
  );

  // Sync when parent jumps to a specific future date or clock rolls past midnight
  useEffect(() => {
    if (initialDateKey && initialDateKey > todayKey) {
      setSelectedDateKey(initialDateKey);
    } else if (selectedDateKey <= todayKey) {
      setSelectedDateKey(tomorrowKey);
    }
  }, [initialDateKey, selectedDateKey, todayKey, tomorrowKey]);

  const activeDateKey =
    selectedDateKey > todayKey ? selectedDateKey : tomorrowKey;
  const isTomorrow = activeDateKey === tomorrowKey;
  const weekday = formatFriendlyDate(activeDateKey).split(' · ')[1] ?? '';
  const targetShortLabel = isTomorrow
    ? '明日'
    : activeDateKey === addDays(todayKey, 2)
      ? '后天'
      : weekday || activeDateKey.slice(5).replace('-', '.');

  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const routines = usePlanStore((s) => s.routines);
  const settings = usePlanStore((s) => s.settings);
  const addTask = usePlanStore((s) => s.addTask);
  const updateTask = usePlanStore((s) => s.updateTask);
  const swapCoreTask = usePlanStore((s) => s.swapCoreTask);
  const reorderTask = usePlanStore((s) => s.reorderTask);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const moveTaskToDate = usePlanStore((s) => s.moveTaskToDate);
  const moveTaskToInbox = usePlanStore((s) => s.moveTaskToInbox);
  const scheduleTask = usePlanStore((s) => s.scheduleTask);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const setDayBudget = usePlanStore((s) => s.setDayBudget);
  const addRoutine = usePlanStore((s) => s.addRoutine);
  const updateRoutine = usePlanStore((s) => s.updateRoutine);
  const deleteRoutine = usePlanStore((s) => s.deleteRoutine);
  const applyRoutineToDate = usePlanStore((s) => s.applyRoutineToDate);
  const applyMatchingRoutinesToDate = usePlanStore(
    (s) => s.applyMatchingRoutinesToDate
  );
  const pushToast = usePlanStore((s) => s.pushToast);

  const [inboxOpen, setInboxOpen] = useState(false);
  const [routinesOpen, setRoutinesOpen] = useState(false);
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineMinutes, setNewRoutineMinutes] = useState(30);
  const [newRoutineDays, setNewRoutineDays] = useState<number[] | undefined>(
    undefined
  );
  const [newRoutineSlot, setNewRoutineSlot] = useState<string | null>(null);
  const [swapCandidate, setSwapCandidate] = useState<{
    mode: 'existing' | 'new';
    taskId?: string;
    title: string;
    minutes?: number;
    scheduledStart?: string | null;
  } | null>(null);

  // Build 7-day rolling horizon strip (+1d .. +7d)
  const horizonDays = useMemo(() => {
    return [1, 2, 3, 4, 5, 6, 7].map((offset) => {
      const dateKey = addDays(todayKey, offset);
      const dayLabel =
        offset === 1
          ? '明天'
          : offset === 2
            ? '后天'
            : (formatFriendlyDate(dateKey).split(' · ')[1] ?? '');
      const mmdd = dateKey.slice(5).replace('-', '.');
      const dayTasks = tasks.filter(
        (t) =>
          t.bucket === 'planned' &&
          t.plannedDate === dateKey &&
          t.status !== 'dropped'
      );
      const budget =
        dayPlans[dateKey]?.budgetMinutes ?? settings.defaultBudgetMinutes;
      const daySummary = getDayBudgetSummary(dayTasks, budget);
      return {
        offset,
        dateKey,
        dayLabel,
        mmdd,
        summary: daySummary,
      };
    });
  }, [todayKey, tasks, dayPlans, settings.defaultBudgetMinutes]);

  const dayPlan = dayPlans[activeDateKey];
  const budgetMinutes = dayPlan?.budgetMinutes ?? settings.defaultBudgetMinutes;

  const selectedDayTasks = sortTasksByOrder(
    tasks.filter(
      (t) =>
        t.bucket === 'planned' &&
        t.plannedDate === activeDateKey &&
        t.status !== 'dropped'
    )
  );
  const eventTasks = selectedDayTasks.filter((t) => t.kind === 'event');
  const focusSelectedTasks = selectedDayTasks.filter((t) => t.kind !== 'event');
  const coreTasks = focusSelectedTasks.filter((t) => t.tier === 'core');
  const optionalTasks = focusSelectedTasks.filter((t) => t.tier === 'optional');
  const inboxTasks = sortTasksByOrder(
    tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo')
  );

  const summary = getDayBudgetSummary(selectedDayTasks, budgetMinutes);
  const biasInfo = useMemo(
    () => getEstimationBias(tasks, todayKey),
    [tasks, todayKey]
  );
  const effectiveBias = settings.useEstimationBias ? biasInfo.bias : 1;

  const pendingMatchingRoutines = useMemo(
    () => getPendingMatchingRoutines(routines, selectedDayTasks, activeDateKey),
    [routines, selectedDayTasks, activeDateKey]
  );

  const handleToggleTier = (task: Task) => {
    const nextTier: TaskTier = task.tier === 'core' ? 'optional' : 'core';
    const res = updateTask(task.id, { tier: nextTier });
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
    }
  };

  const handleReorder = (
    sourceId: string,
    targetId: string,
    targetTier: TaskTier
  ) => {
    const res = reorderTask(sourceId, targetId, targetTier);
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      const source = tasks.find((t) => t.id === sourceId);
      if (source) {
        setSwapCandidate({
          mode: 'existing',
          taskId: source.id,
          title: source.title,
        });
      }
    }
  };

  const handleScheduleTask = (taskId: string, start: string | null) => {
    const res = scheduleTask(taskId, start);
    if (res.ok) {
      pushToast(start ? `已安排至 ${start}` : '已清除固定时段', 'info');
    }
  };

  const handleToggleKind = (taskId: string, kind: TaskKind) => {
    const res = updateTask(taskId, { kind });
    if (res.ok) {
      pushToast(
        kind === 'event'
          ? '已标为固定日程占用（不占专注预算）'
          : '已恢复为专注任务',
        'info'
      );
    }
  };

  const suggestedNetBudgetAfterEvents =
    summary.eventMinutes >= 30 && budgetMinutes === settings.defaultBudgetMinutes
      ? Math.max(
          120,
          Math.round((settings.defaultBudgetMinutes - summary.eventMinutes) / 30) * 30
        )
      : null;
  const showMeetingBudgetNudge =
    suggestedNetBudgetAfterEvents !== null &&
    suggestedNetBudgetAfterEvents < budgetMinutes;

  const handleRescheduleDate = (taskId: string, dateKey: string) => {
    const task = tasks.find((t) => t.id === taskId);
    const res = moveTaskToDate(taskId, dateKey, 'optional');
    if (res.ok && task) {
      pushToast(
        `已将「${task.title}」改期至 ${formatFriendlyDate(dateKey)}`,
        'info'
      );
    }
  };

  const handlePullFromInbox = (task: Task, asCore: boolean) => {
    const res = moveTaskToDate(
      task.id,
      activeDateKey,
      asCore ? 'core' : 'optional'
    );
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
      return;
    }
    pushToast(`已将「${task.title}」排入${targetShortLabel}计划`, 'success');
  };

  const handleApplyRoutine = (
    routineId: string,
    title: string,
    minutes: number,
    asCore: boolean,
    defaultScheduledStart?: string | null
  ) => {
    const res = applyRoutineToDate(
      routineId,
      activeDateKey,
      asCore ? 'core' : 'optional'
    );
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({
        mode: 'new',
        title,
        minutes,
        scheduledStart: defaultScheduledStart,
      });
      return;
    }
    pushToast(`已加入例行项「${title}」`, 'success');
  };

  const handleBatchApplyRoutines = () => {
    const { addedCount } = applyMatchingRoutinesToDate(activeDateKey);
    if (addedCount > 0) {
      pushToast(
        `已一键注入${targetShortLabel}匹配的 ${addedCount} 项例行模板`,
        'success'
      );
    } else {
      pushToast(`${targetShortLabel}匹配的例行模板已全部在列表中`, 'info');
    }
  };

  const handleCreateRoutineDirect = (input: RoutineDraftInput) => {
    addRoutine({
      title: input.title,
      estimatedMinutes: input.estimatedMinutes,
      defaultTier: 'optional',
      daysOfWeek: input.daysOfWeek,
      defaultScheduledStart: input.defaultScheduledStart,
    });
    pushToast(`已保存例行模板「${input.title}」`, 'info');
  };

  const handleCreateRoutineForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoutineTitle.trim();
    if (!trimmed) return;
    handleCreateRoutineDirect({
      title: trimmed,
      estimatedMinutes: newRoutineMinutes,
      daysOfWeek: newRoutineDays,
      defaultScheduledStart: newRoutineSlot,
    });
    setNewRoutineTitle('');
    setNewRoutineDays(undefined);
    setNewRoutineSlot(null);
  };

  const handleSwapReplace = (outgoingId: string) => {
    if (!swapCandidate) return;
    if (swapCandidate.mode === 'existing' && swapCandidate.taskId) {
      swapCoreTask(swapCandidate.taskId, outgoingId);
      pushToast(`已替换为${targetShortLabel}核心必做`, 'success');
    } else if (swapCandidate.mode === 'new') {
      const created = addTask({
        title: swapCandidate.title,
        bucket: 'planned',
        plannedDate: activeDateKey,
        tier: 'optional',
        estimatedMinutes: swapCandidate.minutes ?? 60,
        scheduledStart: swapCandidate.scheduledStart,
      });
      if (created.ok) {
        swapCoreTask(created.data.id, outgoingId);
        pushToast(`已加入并替换为${targetShortLabel}核心必做`, 'success');
      }
    }
    setSwapCandidate(null);
  };

  const rail = (
    <TomorrowRail
      targetDateKey={activeDateKey}
      targetDateLabel={targetShortLabel}
      existingDayTasks={selectedDayTasks}
      summary={summary}
      bias={effectiveBias}
      inboxTasks={inboxTasks}
      routines={routines}
      onChangeBudget={(mins) => setDayBudget(activeDateKey, mins)}
      onPullFromInbox={handlePullFromInbox}
      onApplyRoutine={handleApplyRoutine}
      onBatchApplyRoutines={handleBatchApplyRoutines}
      onCreateRoutine={handleCreateRoutineDirect}
      onUpdateRoutine={(id, patch) => {
        updateRoutine(id, patch);
        pushToast('已更新例行模板', 'info');
      }}
      onDeleteRoutine={deleteRoutine}
    />
  );

  return (
    <PageLayout rail={rail}>
      <PageHeader
        dateKey={activeDateKey}
        subtitle={`${weekday} · ${isTomorrow ? '明日规划' : '未来 7 日规划'}`}
      />

      {/* Near 7-Day Rolling Horizon Strip */}
      <div
        role="tablist"
        aria-label="近 7 日规划切换"
        data-testid="horizon-strip"
        className="mb-5 grid grid-cols-7 gap-1.5"
      >
        {horizonDays.map((day) => {
          const isSelected = day.dateKey === activeDateKey;
          const barPct = Math.min(100, day.summary.usagePercent);
          const barColor =
            day.summary.status === 'overloaded'
              ? 'bg-danger'
              : day.summary.status === 'near_limit'
                ? 'bg-amber-bar'
                : 'bg-accent';
          return (
            <button
              key={day.dateKey}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`horizon-day-${day.offset}`}
              onClick={() => setSelectedDateKey(day.dateKey)}
              className={`flex flex-col items-start rounded-[var(--radius-ctl)] px-2 py-2 border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-surface border-accent/60 shadow-card'
                  : 'bg-sunken/60 border-rule/60 hover:bg-surface/80 hover:border-rule-strong'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-1">
                <span
                  className={`text-caption font-medium truncate ${
                    isSelected ? 'text-accent' : 'text-ink-2'
                  }`}
                >
                  {day.dayLabel}
                </span>
                {day.summary.totalCount > 0 && (
                  <span
                    className={`num text-[10px] shrink-0 ${
                      isSelected ? 'text-accent font-medium' : 'text-ink-3'
                    }`}
                  >
                    {day.summary.totalCount}
                  </span>
                )}
              </div>
              <span className="num text-[11px] text-ink-3 mt-0.5">
                {day.mmdd}
              </span>
              <div className="mt-1.5 h-1 w-full rounded-full bg-rule/80 overflow-hidden">
                {barPct > 0 && (
                  <div
                    className={`h-full rounded-full ${barColor} transition-all duration-300`}
                    style={{ width: `${barPct}%` }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Compact Capacity Bar for <1024 viewports */}
      <div className="lg:hidden mb-2">
        <CapacityBar
          summary={summary}
          bias={effectiveBias}
          onChangeBudget={(mins) => setDayBudget(activeDateKey, mins)}
        />
      </div>

      {/* Net Focus Budget Deduction Nudge when meetings exist on selected day */}
      {showMeetingBudgetNudge && suggestedNetBudgetAfterEvents !== null && (
        <div
          data-testid="meeting-budget-nudge"
          className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-[var(--radius-ctl)] bg-sunken border border-rule/80 px-3.5 py-2.5 text-caption"
        >
          <span className="flex items-center gap-2 text-ink-2">
            <Calendar className="h-3.5 w-3.5 text-accent shrink-0" />
            <span>
              {targetShortLabel}含{' '}
              <strong className="num font-semibold text-ink">
                {formatHM(summary.eventMinutes)}
              </strong>{' '}
              固定日程/会议，建议将净专注预算下调为{' '}
              <strong className="num font-semibold text-accent">
                {formatHM(suggestedNetBudgetAfterEvents)}
              </strong>
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setDayBudget(activeDateKey, suggestedNetBudgetAfterEvents);
              pushToast(
                `已扣减会议占用，${targetShortLabel}净专注预算调整为 ${formatHM(suggestedNetBudgetAfterEvents)}`,
                'success'
              );
            }}
            className="btn btn-primary h-7 px-2.5 text-caption shrink-0"
          >
            调整为 {formatHM(suggestedNetBudgetAfterEvents)}
          </button>
        </div>
      )}

      {/* Fixed Calendar Events / Meetings Section */}
      {eventTasks.length > 0 && (
        <>
          <SectionHeader
            label="固定日程 · 会议"
            count={`${eventTasks.length}`}
            total={summary.eventMinutes}
          />
          <div>
            {eventTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                hideCheckbox
                onToggleDone={toggleTaskDone}
                onUpdateDuration={(id, mins) =>
                  updateTask(id, { estimatedMinutes: mins })
                }
                onUpdateTitle={(id, t) => updateTask(id, { title: t })}
                onUpdateNotes={(id, notes) => updateTask(id, { notes })}
                onAddSubtask={addSubtask}
                onToggleSubtask={toggleSubtask}
                onDeleteSubtask={deleteSubtask}
                onScheduleTask={handleScheduleTask}
                onToggleKind={handleToggleKind}
                onRescheduleDate={handleRescheduleDate}
                rescheduleBaseDateKey={todayKey}
                onDelete={deleteTask}
              />
            ))}
          </div>
        </>
      )}

      {/* Core Section */}
      <SectionHeader
        label="核心"
        count={`${coreTasks.length}/${MAX_CORE_TASKS}`}
        total={summary.coreMinutes}
      />
      {coreTasks.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(e) => {
            e.preventDefault();
            const sourceId = e.dataTransfer.getData('text/plain');
            if (sourceId) {
              updateTask(sourceId, { tier: 'core' });
            }
          }}
          className="py-3 text-body-sm text-ink-3 border-b border-dashed border-rule/70"
        >
          还没有核心条目——{targetShortLabel}只要做完这几件就值了（也可拖拽备选至此）。
        </div>
      ) : (
        <div>
          {coreTasks.map((task, idx) => (
            <TaskRow
              key={task.id}
              task={task}
              coreIndex={idx + 1}
              hideCheckbox
              onToggleDone={toggleTaskDone}
              onToggleTier={handleToggleTier}
              onUpdateDuration={(id, mins) =>
                updateTask(id, { estimatedMinutes: mins })
              }
              onUpdateTitle={(id, t) => updateTask(id, { title: t })}
              onUpdateNotes={(id, notes) => updateTask(id, { notes })}
              onAddSubtask={addSubtask}
              onToggleSubtask={toggleSubtask}
              onDeleteSubtask={deleteSubtask}
              onMoveToInbox={moveTaskToInbox}
              onScheduleTask={handleScheduleTask}
              onToggleKind={handleToggleKind}
              onRescheduleDate={handleRescheduleDate}
              rescheduleBaseDateKey={todayKey}
              onDelete={deleteTask}
              onReorder={handleReorder}
            />
          ))}
        </div>
      )}

      {/* Optional Section */}
      <SectionHeader
        label="备选"
        count={`${optionalTasks.length}`}
        total={summary.optionalMinutes}
      />
      {optionalTasks.length > 0 ? (
        <div>
          {optionalTasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              hideCheckbox
              onToggleDone={toggleTaskDone}
              onToggleTier={handleToggleTier}
              onUpdateDuration={(id, mins) =>
                updateTask(id, { estimatedMinutes: mins })
              }
              onUpdateTitle={(id, t) => updateTask(id, { title: t })}
              onUpdateNotes={(id, notes) => updateTask(id, { notes })}
              onAddSubtask={addSubtask}
              onToggleSubtask={toggleSubtask}
              onDeleteSubtask={deleteSubtask}
              onMoveToInbox={moveTaskToInbox}
              onScheduleTask={handleScheduleTask}
              onToggleKind={handleToggleKind}
              onRescheduleDate={handleRescheduleDate}
              rescheduleBaseDateKey={todayKey}
              onDelete={deleteTask}
              onReorder={handleReorder}
            />
          ))}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(e) => {
            e.preventDefault();
            const sourceId = e.dataTransfer.getData('text/plain');
            if (sourceId) {
              updateTask(sourceId, { tier: 'optional' });
            }
          }}
          className="py-2.5 text-caption text-ink-3 border-b border-dashed border-rule/70"
        >
          暂无备选条目 — 可将核心拖拽至此降为备选。
        </div>
      )}

      {/* Inline Composer */}
      <TaskComposer
        dateKey={activeDateKey}
        coreCount={coreTasks.length}
        defaultMinutes={60}
        placeholder={isTomorrow ? '明天要做什么？' : `${targetShortLabel}要做什么？`}
        onCoreLimit={(title, minutes, scheduledStart) =>
          setSwapCandidate({ mode: 'new', title, minutes, scheduledStart })
        }
      />

      {/* Fallback Drawers for <1024 viewports (moved into TomorrowRail on >=1024) */}
      <div className="lg:hidden">
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {inboxTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setInboxOpen((prev) => !prev)}
              className="btn btn-ghost -ml-3"
            >
              {inboxOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                从收集箱挑选 · <span className="num">{inboxTasks.length}</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setRoutinesOpen((prev) => !prev)}
            className={`btn btn-ghost ${inboxTasks.length === 0 ? '-ml-3' : ''}`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>
              常用例行模板
              {routines.length > 0 && (
                <>
                  {' '}
                  · <span className="num">{routines.length}</span>
                </>
              )}
            </span>
            {routinesOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {inboxOpen && inboxTasks.length > 0 && (
          <div className="card mt-2 p-4 divide-y divide-rule/50">
            {inboxTasks.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 text-body"
              >
                <span className="min-w-0 flex-1 truncate text-ink">
                  {item.title}
                </span>
                <div className="flex shrink-0 items-center gap-2.5 text-caption">
                  <button
                    type="button"
                    onClick={() => handlePullFromInbox(item, true)}
                    className="text-accent font-medium hover:underline cursor-pointer"
                  >
                    核心
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePullFromInbox(item, false)}
                    className="text-ink-2 hover:text-ink cursor-pointer"
                  >
                    备选
                  </button>
                </div>
                <span className="num w-12 text-right shrink-0 text-body-sm text-ink-3">
                  {formatHM(item.estimatedMinutes)}
                </span>
              </div>
            ))}
          </div>
        )}

        {routinesOpen && (
          <div className="card mt-2 p-4">
            {pendingMatchingRoutines.length > 0 && (
              <button
                type="button"
                onClick={handleBatchApplyRoutines}
                className="mb-3 w-full inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-ctl)] bg-accent-tint/80 hover:bg-accent-tint text-accent px-3 py-2 text-caption font-medium transition-colors cursor-pointer num"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                一键注入{targetShortLabel}匹配 ({pendingMatchingRoutines.length} 项)
              </button>
            )}

            {routines.length === 0 ? (
              <p className="text-caption text-ink-3">
                还没有例行模板——把每天或工作日固定事项存成模板，一键注入日程。
              </p>
            ) : (
              <div className="divide-y divide-rule/50">
                {routines.map((rtn) => {
                  const matches = doesRoutineMatchDate(rtn, activeDateKey);
                  return (
                    <div
                      key={rtn.id}
                      className={`group flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 text-body ${
                        matches ? '' : 'opacity-60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-ink">{rtn.title}</p>
                        <p className="text-[11px] text-ink-3 flex items-center gap-1.5">
                          <span>{formatRoutineCadence(rtn.daysOfWeek)}</span>
                          {rtn.defaultScheduledStart && (
                            <span className="num text-accent">
                              @{rtn.defaultScheduledStart}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-caption">
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyRoutine(
                              rtn.id,
                              rtn.title,
                              rtn.estimatedMinutes,
                              true,
                              rtn.defaultScheduledStart
                            )
                          }
                          className="text-accent font-medium hover:underline cursor-pointer"
                        >
                          核心
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyRoutine(
                              rtn.id,
                              rtn.title,
                              rtn.estimatedMinutes,
                              false,
                              rtn.defaultScheduledStart
                            )
                          }
                          className="text-ink-2 hover:text-ink cursor-pointer"
                        >
                          备选
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRoutine(rtn.id)}
                          aria-label="删除例行模板"
                          className="btn-icon h-6 w-6 hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="num w-12 text-right shrink-0 text-body-sm text-ink-3">
                        {formatHM(rtn.estimatedMinutes)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleCreateRoutineForm}
              className="mt-3 pt-3 border-t border-rule/70 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <Plus className="h-3.5 w-3.5 text-ink-3 shrink-0" />
                <input
                  type="text"
                  value={newRoutineTitle}
                  onChange={(e) => setNewRoutineTitle(e.target.value)}
                  placeholder="新建例行模板（如：晨间收发邮件）"
                  className="flex-1 bg-transparent py-1 text-body-sm text-ink placeholder:text-ink-3 outline-none"
                />
                <button
                  type="submit"
                  disabled={!newRoutineTitle.trim()}
                  className="btn btn-ghost text-accent h-7 px-2 text-caption"
                >
                  保存模板
                </button>
              </div>
              {newRoutineTitle.trim().length > 0 && (
                <div className="pl-5 space-y-2.5">
                  <DurationPicker
                    value={newRoutineMinutes}
                    onChange={setNewRoutineMinutes}
                  />
                  <RoutineCadencePicker
                    daysOfWeek={newRoutineDays}
                    scheduledStart={newRoutineSlot}
                    onChangeDays={setNewRoutineDays}
                    onChangeScheduledStart={setNewRoutineSlot}
                  />
                </div>
              )}
            </form>
          </div>
        )}
      </div>

      {/* Sticky Ledger Double-Ruled Totals Row */}
      <div className="sticky bottom-14 md:bottom-0 bg-canvas/95 backdrop-blur-xs pb-2">
        <TotalsRow
          label={`合计 · ${summary.totalCount} 项`}
          value={summary.totalMinutes}
          budget={budgetMinutes}
        />
      </div>

      <CoreSwapModal
        open={swapCandidate !== null}
        incomingTitle={swapCandidate?.title ?? ''}
        coreTasks={coreTasks}
        onSelectReplace={handleSwapReplace}
        onAddAsOptional={
          swapCandidate?.mode === 'new'
            ? () => {
                addTask({
                  title: swapCandidate.title,
                  bucket: 'planned',
                  plannedDate: activeDateKey,
                  tier: 'optional',
                  estimatedMinutes: swapCandidate.minutes ?? 60,
                  scheduledStart: swapCandidate.scheduledStart,
                });
                setSwapCandidate(null);
              }
            : undefined
        }
        onClose={() => setSwapCandidate(null)}
      />
    </PageLayout>
  );
}
