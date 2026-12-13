import { useMemo, useState } from 'react';
import { CalendarClock, Eye, EyeOff, History, Sunset, X } from 'lucide-react';
import type { Task, TaskTier } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import { formatFriendlyDate, getLocalDateKey } from '@/utils/date';
import { getDayBudgetSummary, getEstimationBias } from '@/utils/metrics';
import { formatProjectedClock, projectDay } from '@/utils/schedule';
import { PageLayout } from '@/components/layout/PageLayout';
import { Dialog } from '@/components/shared/Dialog';
import { PageHeader } from '@/components/shared/PageHeader';
import { SectionHeader } from '@/components/shared/SectionHeader';
import { TotalsRow } from '@/components/shared/TotalsRow';
import { TaskRow } from '@/components/shared/TaskRow';
import { TaskComposer } from '@/components/shared/TaskComposer';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';
import { DayPacingBar } from '@/components/today/DayPacingBar';
import { FocusNowCard } from '@/components/today/FocusNowCard';
import { TodayRail } from '@/components/today/TodayRail';
import { TodayTimeline } from '@/components/today/TodayTimeline';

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
  const moveTaskToDate = usePlanStore((s) => s.moveTaskToDate);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const setActiveTask = usePlanStore((s) => s.setActiveTask);
  const scheduleTask = usePlanStore((s) => s.scheduleTask);
  const pendingActualPromptTaskId = usePlanStore((s) => s.pendingActualPromptTaskId);
  const getUnclosedPastDates = usePlanStore((s) => s.getUnclosedPastDates);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [hideCompleted, setHideCompleted] = useState(false);
  const [timelineDrawerOpen, setTimelineDrawerOpen] = useState(false);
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
    ? coreTasks.filter(
        (t) => t.status !== 'done' || t.id === pendingActualPromptTaskId
      )
    : coreTasks;
  const visibleOptionalTasks = hideCompleted
    ? optionalTasks.filter(
        (t) => t.status !== 'done' || t.id === pendingActualPromptTaskId
      )
    : optionalTasks;

  const coreIndexMap = new Map<string, number>();
  coreTasks.forEach((task, idx) => {
    coreIndexMap.set(task.id, idx + 1);
  });

  const remainingTasks = todayTasks
    .filter((t) => t.status === 'todo')
    .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));

  const activeTask =
    remainingTasks.find((t) => t.id === dayPlan?.activeTaskId) ??
    remainingTasks[0] ??
    null;

  const inboxTodos = tasks.filter(
    (t) => t.bucket === 'inbox' && t.status === 'todo'
  );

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

  const handleQuickAddInbox = (taskId: string) => {
    const res = moveTaskToDate(taskId, todayKey, 'optional');
    if (res.ok) {
      pushToast('已从收集箱排入今日备选', 'success');
    }
  };

  const coreDone = coreTasks.filter((t) => t.status === 'done').length;
  const optDone = optionalTasks.filter((t) => t.status === 'done').length;

  const biasInfo = useMemo(
    () => getEstimationBias(tasks, todayKey),
    [tasks, todayKey]
  );

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const quickProjection = useMemo(
    () =>
      projectDay(
        todayTasks,
        nowMin,
        settings.dayStartHour * 60,
        settings.dayEndHour * 60,
        settings.useEstimationBias ? biasInfo.bias : 1
      ),
    [
      todayTasks,
      nowMin,
      settings.dayStartHour,
      settings.dayEndHour,
      settings.useEstimationBias,
      biasInfo.bias,
    ]
  );

  const handleScheduleTask = (taskId: string, start: string | null) => {
    const res = scheduleTask(taskId, start);
    if (res.ok) {
      pushToast(start ? `已安排至 ${start}` : '已清除固定时段', 'info');
    }
  };

  const rail = (
    <TodayRail
      now={now}
      todayTasks={todayTasks}
      dayStartHour={settings.dayStartHour}
      dayEndHour={settings.dayEndHour}
      checkinTimes={settings.checkinTimes}
      shutdownReminderTime={settings.shutdownReminderTime}
      completedMinutes={summary.effectiveCompletedMinutes}
      plannedMinutes={summary.totalMinutes}
      budgetMinutes={budgetMinutes}
      coreDone={coreDone}
      coreTotal={coreTasks.length}
      bias={biasInfo.bias}
      useBias={settings.useEstimationBias}
      inboxPreview={inboxTodos.slice(0, 3)}
      inboxTotalCount={inboxTodos.length}
      onScheduleTask={handleScheduleTask}
      onFocusTask={(id) => setActiveTask(todayKey, id)}
      onQuickAddInboxToToday={handleQuickAddInbox}
      onOpenClockFocus={onOpenClockFocus}
      onOpenShutdown={() => onOpenShutdown([todayKey])}
    />
  );

  return (
    <PageLayout rail={rail}>
      <PageHeader
        dateKey={todayKey}
        subtitle={`${weekday} · 今日执行${isClosedOut ? ' · 已收尾' : ''}`}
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
              onClick={() => setTimelineDrawerOpen(true)}
              className={`btn btn-ghost xl:hidden ${
                quickProjection.overflowMinutes > 0 ? 'text-amber' : ''
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span className="num">
                {quickProjection.projectedFinish !== null
                  ? `预计 ${formatProjectedClock(quickProjection.projectedFinish)}`
                  : '时间轴'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShutdown([todayKey])}
              className="btn btn-ghost xl:hidden"
            >
              <Sunset className="h-3.5 w-3.5" />
              {isClosedOut ? '重新收尾 →' : '晚间收尾 →'}
            </button>
          </div>
        }
      />

      {/* Multi-day Unclosed Past Recovery Notice */}
      {unclosedPastDates.length > 0 && unclosedPastCount > 0 && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-amber-tint px-4 py-3 text-body-sm">
          <span className="flex items-center gap-2 text-amber font-medium">
            <History className="h-4 w-4 shrink-0" />
            {unclosedPastDates.length === 1
              ? `${formatFriendlyDate(unclosedPastDates[0])} 还有 ${unclosedPastCount} 项未收尾`
              : `过去 ${unclosedPastDates.length} 天累计有 ${unclosedPastCount} 项未收尾`}
          </span>
          <button
            type="button"
            onClick={() => onOpenShutdown(unclosedPastDates)}
            className="btn bg-surface text-amber hover:bg-canvas shrink-0 shadow-card"
          >
            {unclosedPastDates.length > 1 ? '合并收尾' : '立即收尾'}
          </button>
        </div>
      )}

      {/* Dual-Track Day Pacing Bar */}
      <DayPacingBar
        now={now}
        dayStartHour={settings.dayStartHour}
        dayEndHour={settings.dayEndHour}
        checkinTimes={settings.checkinTimes}
        completedMinutes={summary.effectiveCompletedMinutes}
        plannedMinutes={summary.totalMinutes}
      />

      {todayTasks.length === 0 ? (
        <div className="mt-8">
          <div className="card py-10 px-6 text-center">
            <h2 className="text-title font-semibold text-ink">
              今天还没有条目
            </h2>
            <p className="mt-1.5 text-body-sm text-ink-3">
              可以直接记下今天的 1–3 件核心事，或载入示例数据体验完整流程。
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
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

          <div className="mt-5">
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
                  coreIndex={coreIndexMap.get(task.id)}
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
                  onScheduleTask={handleScheduleTask}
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
                  onScheduleTask={handleScheduleTask}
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

      {/* Narrow Viewport (<1280px) Timeline Drawer */}
      <Dialog
        open={timelineDrawerOpen}
        onClose={() => setTimelineDrawerOpen(false)}
        labelledBy="timeline-drawer-title"
        width={420}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="timeline-drawer-title" className="text-title font-semibold text-ink">
            今日时间轴
          </h2>
          <button
            type="button"
            onClick={() => setTimelineDrawerOpen(false)}
            aria-label="关闭时间轴"
            className="btn-icon"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <TodayTimeline
          tasks={todayTasks}
          now={now}
          dayStartHour={settings.dayStartHour}
          dayEndHour={settings.dayEndHour}
          bias={biasInfo.bias}
          useBias={settings.useEstimationBias}
          onScheduleTask={handleScheduleTask}
          onFocusTask={(id) => {
            setActiveTask(todayKey, id);
            setTimelineDrawerOpen(false);
          }}
        />
      </Dialog>
    </PageLayout>
  );
}
