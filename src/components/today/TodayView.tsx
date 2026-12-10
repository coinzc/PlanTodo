import { useState } from 'react';
import { Eye, EyeOff, History, Sunset } from 'lucide-react';
import type { Task, TaskTier } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import { formatFriendlyDate, getLocalDateKey } from '@/utils/date';
import { getDayBudgetSummary } from '@/utils/metrics';
import { PageHeader } from '@/components/shared/PageHeader';
import { SectionHeader } from '@/components/shared/SectionHeader';
import { TotalsRow } from '@/components/shared/TotalsRow';
import { TaskRow } from '@/components/shared/TaskRow';
import { TaskComposer } from '@/components/shared/TaskComposer';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';
import { DayPacingBar } from '@/components/today/DayPacingBar';
import { FocusNowCard } from '@/components/today/FocusNowCard';

interface TodayViewProps {
  now: Date;
  onGoTomorrow: () => void;
  onOpenShutdown: (dates?: string[]) => void;
  onOpenClockFocus: () => void;
}

export function TodayView({
  now,
  onGoTomorrow,
  onOpenShutdown,
  onOpenClockFocus,
}: TodayViewProps) {
  const todayKey = getLocalDateKey(now);
  const weekday = formatFriendlyDate(todayKey).split(' · ')[1] ?? '';

  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const settings = usePlanStore((s) => s.settings);
  const addTask = usePlanStore((s) => s.addTask);
  const updateTask = usePlanStore((s) => s.updateTask);
  const swapCoreTask = usePlanStore((s) => s.swapCoreTask);
  const reorderTask = usePlanStore((s) => s.reorderTask);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const moveTaskToInbox = usePlanStore((s) => s.moveTaskToInbox);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const setActiveTask = usePlanStore((s) => s.setActiveTask);
  const getUnclosedPastDates = usePlanStore((s) => s.getUnclosedPastDates);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [hideCompleted, setHideCompleted] = useState(false);
  const [swapCandidate, setSwapCandidate] = useState<{
    mode: 'existing' | 'new';
    taskId?: string;
    title: string;
    minutes?: number;
  } | null>(null);

  const dayPlan = dayPlans[todayKey];
  const budgetMinutes = dayPlan?.budgetMinutes ?? settings.defaultBudgetMinutes;
  const isClosedOut = Boolean(dayPlan?.closedOut);

  const todayTasks = sortTasksByOrder(
    tasks.filter(
      (t) =>
        t.bucket === 'planned' && t.plannedDate === todayKey && t.status !== 'dropped'
    )
  );
  const coreTasks = todayTasks.filter((t) => t.tier === 'core');
  const optionalTasks = todayTasks.filter((t) => t.tier === 'optional');
  const visibleCoreTasks = hideCompleted
    ? coreTasks.filter((t) => t.status !== 'done')
    : coreTasks;
  const visibleOptionalTasks = hideCompleted
    ? optionalTasks.filter((t) => t.status !== 'done')
    : optionalTasks;

  const remainingTasks = todayTasks
    .filter((t) => t.status === 'todo')
    .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));

  const activeTask =
    remainingTasks.find((t) => t.id === dayPlan?.activeTaskId) ??
    remainingTasks[0] ??
    null;

  const summary = getDayBudgetSummary(todayTasks, budgetMinutes);
  const unclosedPastDates = getUnclosedPastDates(todayKey);
  const unclosedPastDateSet = new Set(unclosedPastDates);
  const unclosedPastCount =
    unclosedPastDates.length > 0
      ? tasks.filter(
          (t) =>
            t.bucket === 'planned' &&
            t.plannedDate &&
            unclosedPastDateSet.has(t.plannedDate) &&
            t.status === 'todo'
        ).length
      : 0;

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

  const handleSwapReplace = (outgoingId: string) => {
    if (!swapCandidate) return;
    if (swapCandidate.mode === 'existing' && swapCandidate.taskId) {
      swapCoreTask(swapCandidate.taskId, outgoingId);
      pushToast('已替换为今日核心必做', 'success');
    } else if (swapCandidate.mode === 'new') {
      const created = addTask({
        title: swapCandidate.title,
        bucket: 'planned',
        plannedDate: todayKey,
        tier: 'optional',
        estimatedMinutes: swapCandidate.minutes ?? 30,
      });
      if (created.ok) {
        swapCoreTask(created.data.id, outgoingId);
        pushToast('已添加并替换为核心必做', 'success');
      }
    }
    setSwapCandidate(null);
  };

  const coreDone = coreTasks.filter((t) => t.status === 'done').length;
  const optDone = optionalTasks.filter((t) => t.status === 'done').length;

  return (
    <div>
      <PageHeader
        dateKey={todayKey}
        subtitle={`${weekday} · 今日${isClosedOut ? ' · 已收尾（改动将同步复盘）' : ''}`}
        actions={
          <div className="flex items-center gap-1">
            {summary.completedCount > 0 && (
              <button
                type="button"
                onClick={() => setHideCompleted((prev) => !prev)}
                title={hideCompleted ? '显示已完成条目' : '折叠已完成条目'}
                className="btn btn-ghost text-ink-3"
              >
                {hideCompleted ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {hideCompleted
                    ? `显示已完成 (${summary.completedCount})`
                    : `隐藏已完成`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenShutdown([todayKey])}
              className="btn btn-ghost"
            >
              <Sunset className="h-3.5 w-3.5" />
              {isClosedOut ? '重新收尾 →' : '晚间收尾 →'}
            </button>
          </div>
        }
      />

      {/* Multi-day Unclosed Past Recovery Notice */}
      {unclosedPastDates.length > 0 && unclosedPastCount > 0 && (
        <div className="flex items-center justify-between gap-3 py-2.5 border-b border-rule text-[13px]">
          <span className="flex items-center gap-2 text-ink-2">
            <History className="h-3.5 w-3.5 shrink-0 text-ink-3" />
            {unclosedPastDates.length === 1
              ? `${formatFriendlyDate(unclosedPastDates[0])} 还有 ${unclosedPastCount} 项未收尾`
              : `过去 ${unclosedPastDates.length} 天累计有 ${unclosedPastCount} 项未收尾`}
          </span>
          <button
            type="button"
            onClick={() => onOpenShutdown(unclosedPastDates)}
            className="btn btn-ghost text-accent shrink-0"
          >
            {unclosedPastDates.length > 1 ? '合并收尾' : '立即收尾'}
          </button>
        </div>
      )}

      {/* Dual-Track Day Pacing Bar (uses effectiveCompletedMinutes with focus & subtask partial credit) */}
      <DayPacingBar
        now={now}
        dayStartHour={settings.dayStartHour}
        dayEndHour={settings.dayEndHour}
        checkinTimes={settings.checkinTimes}
        completedMinutes={summary.effectiveCompletedMinutes}
        plannedMinutes={summary.totalMinutes}
      />

      {todayTasks.length === 0 ? (
        <div className="mt-10">
          <div className="py-8 text-center">
            <h2 className="text-[15px] font-semibold text-ink">
              今天还没有条目
            </h2>
            <p className="mt-1 text-[13px] text-ink-3">
              可以直接记下今天的 1–3 件核心事，或载入示例数据体验完整流程。
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  loadDemoData();
                  pushToast('已载入示例计划与近 5 天复盘记录', 'success');
                }}
                className="btn btn-primary"
              >
                载入示例数据
              </button>
              <button
                type="button"
                onClick={onGoTomorrow}
                className="btn btn-ghost"
              >
                去规划明天
              </button>
            </div>
          </div>

          <div className="mt-4 border-t border-rule">
            <TaskComposer
              dateKey={todayKey}
              coreCount={coreTasks.length}
              defaultMinutes={30}
              placeholder="添加今天的条目..."
              onCoreLimit={(title, minutes) =>
                setSwapCandidate({ mode: 'new', title, minutes })
              }
            />
          </div>
        </div>
      ) : (
        <>
          <FocusNowCard
            task={activeTask}
            remainingTasks={remainingTasks}
            onSelectTask={(taskId) => setActiveTask(todayKey, taskId)}
            onCompleteTask={toggleTaskDone}
            onToggleSubtask={toggleSubtask}
            onOpenClockFocus={onOpenClockFocus}
          />

          {/* Core Section */}
          <SectionHeader
            label="核心"
            count={`${coreDone}/${coreTasks.length}`}
            total={summary.coreMinutes}
          />
          {visibleCoreTasks.length > 0 && (
            <div>
              {visibleCoreTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  isFocused={activeTask?.id === task.id}
                  showFocusAction
                  onToggleDone={toggleTaskDone}
                  onFocus={(id) => setActiveTask(todayKey, id)}
                  onToggleTier={handleToggleTier}
                  onUpdateDuration={(id, mins) =>
                    updateTask(id, { estimatedMinutes: mins })
                  }
                  onUpdateTitle={(id, title) => updateTask(id, { title })}
                  onAddSubtask={addSubtask}
                  onToggleSubtask={toggleSubtask}
                  onDeleteSubtask={deleteSubtask}
                  onMoveToInbox={moveTaskToInbox}
                  onDelete={deleteTask}
                  onReorder={handleReorder}
                />
              ))}
            </div>
          )}

          {/* Optional Section */}
          <SectionHeader
            label="备选"
            count={`${optDone}/${optionalTasks.length}`}
            total={summary.optionalMinutes}
          />
          {visibleOptionalTasks.length > 0 && (
            <div>
              {visibleOptionalTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  isFocused={activeTask?.id === task.id}
                  showFocusAction
                  onToggleDone={toggleTaskDone}
                  onFocus={(id) => setActiveTask(todayKey, id)}
                  onToggleTier={handleToggleTier}
                  onUpdateDuration={(id, mins) =>
                    updateTask(id, { estimatedMinutes: mins })
                  }
                  onUpdateTitle={(id, title) => updateTask(id, { title })}
                  onAddSubtask={addSubtask}
                  onToggleSubtask={toggleSubtask}
                  onDeleteSubtask={deleteSubtask}
                  onMoveToInbox={moveTaskToInbox}
                  onDelete={deleteTask}
                  onReorder={handleReorder}
                />
              ))}
            </div>
          )}

          {/* Inline Composer */}
          <TaskComposer
            dateKey={todayKey}
            coreCount={coreTasks.length}
            defaultMinutes={30}
            placeholder="临时补充今天的条目..."
            onCoreLimit={(title, minutes) =>
              setSwapCandidate({ mode: 'new', title, minutes })
            }
          />

          {/* Sticky Ledger Double-Ruled Totals Row */}
          <div className="sticky bottom-14 md:bottom-0 bg-canvas/95 backdrop-blur-xs pb-2">
            <TotalsRow
              label={`合计 · ${summary.totalCount} 项`}
              value={summary.totalMinutes}
              budget={budgetMinutes}
            />
          </div>
        </>
      )}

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
                  plannedDate: todayKey,
                  tier: 'optional',
                  estimatedMinutes: swapCandidate.minutes ?? 30,
                });
                setSwapCandidate(null);
              }
            : undefined
        }
        onClose={() => setSwapCandidate(null)}
      />
    </div>
  );
}
