import { useMemo, useState } from 'react';
import { Calendar, CalendarClock, Eye, EyeOff, History, Sunset, X } from 'lucide-react';
import type { RoutineTemplate, Task, TaskKind, TaskTier } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import { formatFriendlyDate, formatHM, getLocalDateKey } from '@/utils/date';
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
import { MorningKickoffCard } from '@/components/today/MorningKickoffCard';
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
  const reviews = usePlanStore((s) => s.reviews);
  const routines = usePlanStore((s) => s.routines);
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
  const setDayBudget = usePlanStore((s) => s.setDayBudget);
  const setActiveTask = usePlanStore((s) => s.setActiveTask);
  const scheduleTask = usePlanStore((s) => s.scheduleTask);
  const applyRoutineToDate = usePlanStore((s) => s.applyRoutineToDate);
  const applyMatchingRoutinesToDate = usePlanStore(
    (s) => s.applyMatchingRoutinesToDate
  );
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
    scheduledStart?: string | null;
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
  const eventTasks = todayTasks.filter((t) => t.kind === 'event');
  const focusTodayTasks = todayTasks.filter((t) => t.kind !== 'event');
  const coreTasks = focusTodayTasks.filter((t) => t.tier === 'core');
  const optionalTasks = focusTodayTasks.filter((t) => t.tier === 'optional');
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

  const remainingTasks = focusTodayTasks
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
        scheduledStart: swapCandidate.scheduledStart,
      });
      if (created.ok) {
        swapCoreTask(created.data.id, outgoingId);
        pushToast('已添加并替换为核心必做', 'success');
      }
    }
    setSwapCandidate(null);
  };

  const handleQuickAddInbox = (taskId: string, asCore = false) => {
    const task = tasks.find((t) => t.id === taskId);
    const res = moveTaskToDate(taskId, todayKey, asCore ? 'core' : 'optional');
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED' && task) {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
      return;
    }
    if (res.ok) {
      pushToast(asCore ? '已从收集箱排入今日核心' : '已从收集箱排入今日备选', 'success');
    }
  };

  const handleApplyRoutineToday = (routine: RoutineTemplate, asCore: boolean) => {
    const res = applyRoutineToDate(routine.id, todayKey, asCore ? 'core' : 'optional');
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({
        mode: 'new',
        title: routine.title,
        minutes: routine.estimatedMinutes,
        scheduledStart: routine.defaultScheduledStart,
      });
      return;
    }
    if (res.ok) {
      pushToast(`已将例行项「${routine.title}」注入今天`, 'success');
    }
  };

  const handleApplyAllRoutinesToday = () => {
    const { addedCount } = applyMatchingRoutinesToDate(todayKey);
    if (addedCount > 0) {
      pushToast(`已一键注入今日匹配的 ${addedCount} 项例行模板`, 'success');
    } else {
      pushToast('今日匹配的例行模板已全部在列表中', 'info');
    }
  };

  const isBrandNewUser =
    tasks.length === 0 && reviews.length === 0 && routines.length === 0;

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

  const handleToggleKind = (taskId: string, kind: TaskKind) => {
    const res = updateTask(taskId, { kind });
    if (res.ok) {
      pushToast(
        kind === 'event'
          ? '已标为固定日程占用（时间轴将自动绕行）'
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
      routines={routines}
      onScheduleTask={handleScheduleTask}
      onUpdateDuration={(id, mins) => updateTask(id, { estimatedMinutes: mins })}
      onFocusTask={(id) => setActiveTask(todayKey, id)}
      onQuickAddInboxToToday={(id) => handleQuickAddInbox(id, false)}
      onApplyRoutineToToday={handleApplyRoutineToday}
      onBatchApplyRoutinesToToday={handleApplyAllRoutinesToday}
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
              className={`btn btn-ghost lg:hidden ${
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
              className="btn btn-ghost lg:hidden"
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
        <div className="mt-7">
          {isBrandNewUser ? (
            <div className="card py-8 px-6">
              <div className="text-center">
                <h2 className="text-title font-semibold text-ink">
                  今天还没有条目
                </h2>
                <p className="mt-1.5 text-body-sm text-ink-3">
                  用「现实预算 + 核心 3 件 + 晚间收尾」三步闭环，把今天安排得刚好做完。
                </p>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                <div className="rounded-[var(--radius-ctl)] bg-sunken/70 px-3.5 py-2.5">
                  <p className="text-caption font-semibold text-ink">① 现实预算</p>
                  <p className="mt-1 text-caption text-ink-3 leading-relaxed">
                    白昼 {String(settings.dayStartHour).padStart(2, '0')}:00–
                    {String(settings.dayEndHour).padStart(2, '0')}:00 是可支配跨度，默认净专注预算{' '}
                    <span className="num text-ink-2">
                      {Math.floor(budgetMinutes / 60)}:{String(budgetMinutes % 60).padStart(2, '0')}
                    </span>
                    。
                  </p>
                </div>
                <div className="rounded-[var(--radius-ctl)] bg-sunken/70 px-3.5 py-2.5">
                  <p className="text-caption font-semibold text-ink">② 核心最多 3 件</p>
                  <p className="mt-1 text-caption text-ink-3 leading-relaxed">
                    挑出今天做完就值了的 1–3 件核心事，其余放入备选，防止清单过载。
                  </p>
                </div>
                <div className="rounded-[var(--radius-ctl)] bg-sunken/70 px-3.5 py-2.5">
                  <p className="text-caption font-semibold text-ink">③ 晚间 30 秒收尾</p>
                  <p className="mt-1 text-caption text-ink-3 leading-relaxed">
                    每晚盘点并逐条表决未完成去向，绝不自动顺延成焦虑堆场。
                  </p>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    loadDemoData();
                    pushToast('已载入示例计划与近 10 天复盘记录', 'success');
                  }}
                  className="btn btn-primary"
                >
                  载入示例数据
                </button>
                <button
                  type="button"
                  onClick={onGoTomorrow}
                  className="btn border border-rule bg-surface text-ink-2 hover:bg-sunken hover:text-ink"
                >
                  去规划明天
                </button>
              </div>
            </div>
          ) : (
            <MorningKickoffCard
              now={now}
              dayStartHour={settings.dayStartHour}
              dayEndHour={settings.dayEndHour}
              budgetMinutes={budgetMinutes}
              defaultBudgetMinutes={settings.defaultBudgetMinutes}
              routines={routines}
              inboxTodos={inboxTodos}
              onSetBudget={(mins) => {
                setDayBudget(todayKey, mins);
                pushToast(
                  `已将今日预算调整为 ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`,
                  'success'
                );
              }}
              onApplyRoutine={handleApplyRoutineToday}
              onApplyAllRoutines={handleApplyAllRoutinesToday}
              onPullInbox={(item, asCore) => handleQuickAddInbox(item.id, asCore)}
              onGoTomorrow={onGoTomorrow}
            />
          )}

          <div className="mt-5">
            <TaskComposer
              dateKey={todayKey}
              coreCount={coreTasks.length}
              defaultMinutes={30}
              placeholder="直接记下今天的第 1 件事，回车添加..."
              onCoreLimit={(title, minutes, scheduledStart) =>
                setSwapCandidate({ mode: 'new', title, minutes, scheduledStart })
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

          {/* Net Focus Budget Deduction Nudge when fixed meetings/events exist */}
          {showMeetingBudgetNudge && suggestedNetBudgetAfterEvents !== null && (
            <div
              data-testid="meeting-budget-nudge"
              className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-[var(--radius-ctl)] bg-sunken border border-rule/80 px-3.5 py-2.5 text-caption"
            >
              <span className="flex items-center gap-2 text-ink-2">
                <Calendar className="h-3.5 w-3.5 text-accent shrink-0" />
                <span>
                  今日含{' '}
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
                  setDayBudget(todayKey, suggestedNetBudgetAfterEvents);
                  pushToast(
                    `已扣减会议占用，今日净专注预算调整为 ${formatHM(suggestedNetBudgetAfterEvents)}`,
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
                    onUpdateTitle={(id, title) => updateTask(id, { title })}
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
            count={`${coreDone}/${coreTasks.length}`}
            total={summary.coreMinutes}
          />
          {visibleCoreTasks.length > 0 ? (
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
                  const res = updateTask(sourceId, { tier: 'core' });
                  if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
                    const src = tasks.find((t) => t.id === sourceId);
                    if (src) {
                      setSwapCandidate({ mode: 'existing', taskId: src.id, title: src.title });
                    }
                  }
                }
              }}
              className="py-2.5 text-caption text-ink-3 border-b border-dashed border-rule/70"
            >
              {hideCompleted && coreTasks.length > 0
                ? '核心任务已全部完成（已折叠）。'
                : '暂无核心任务 — 可拖拽备选条目至此设为核心。'}
            </div>
          )}

          {/* Optional Section */}
          <SectionHeader
            label="备选"
            count={`${optDone}/${optionalTasks.length}`}
            total={summary.optionalMinutes}
          />
          {visibleOptionalTasks.length > 0 ? (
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
              {hideCompleted && optionalTasks.length > 0
                ? '备选任务已全部完成（已折叠）。'
                : '暂无备选条目 — 可拖拽条目至此降为备选。'}
            </div>
          )}

          {/* Inline Composer */}
          <TaskComposer
            dateKey={todayKey}
            coreCount={coreTasks.length}
            defaultMinutes={30}
            placeholder="临时补充今天的条目..."
            onCoreLimit={(title, minutes, scheduledStart) =>
              setSwapCandidate({ mode: 'new', title, minutes, scheduledStart })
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
                  scheduledStart: swapCandidate.scheduledStart,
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
          onUpdateDuration={(id, mins) => updateTask(id, { estimatedMinutes: mins })}
          onFocusTask={(id) => {
            setActiveTask(todayKey, id);
            setTimelineDrawerOpen(false);
          }}
        />
      </Dialog>
    </PageLayout>
  );
}
