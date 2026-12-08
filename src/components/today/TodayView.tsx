import { useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  History,
  Plus,
  Sparkles,
  Sunset,
} from 'lucide-react';
import { MAX_CORE_TASKS, type Task, type TaskTier } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatFriendlyDate, formatMinutes, getLocalDateKey } from '@/utils/date';
import { getDayBudgetSummary } from '@/utils/metrics';
import { DayPacingBar } from '@/components/today/DayPacingBar';
import { FocusNowCard } from '@/components/today/FocusNowCard';
import { TaskCard } from '@/components/shared/TaskCard';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';

interface TodayViewProps {
  now: Date;
  onGoTomorrow: () => void;
  onOpenShutdown: (dateKey?: string) => void;
}

export function TodayView({
  now,
  onGoTomorrow,
  onOpenShutdown,
}: TodayViewProps) {
  const todayKey = getLocalDateKey(now);
  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const settings = usePlanStore((s) => s.settings);
  const addTask = usePlanStore((s) => s.addTask);
  const updateTask = usePlanStore((s) => s.updateTask);
  const swapCoreTask = usePlanStore((s) => s.swapCoreTask);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const moveTaskToInbox = usePlanStore((s) => s.moveTaskToInbox);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const setActiveTask = usePlanStore((s) => s.setActiveTask);
  const getUnclosedPastDate = usePlanStore((s) => s.getUnclosedPastDate);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [newTitle, setNewTitle] = useState('');
  const [newMinutes, setNewMinutes] = useState(30);
  const [newTier, setNewTier] = useState<TaskTier>('core');
  const [swapCandidate, setSwapCandidate] = useState<{
    mode: 'existing' | 'new';
    taskId?: string;
    title: string;
    minutes?: number;
  } | null>(null);

  const dayPlan = dayPlans[todayKey];
  const budgetMinutes = dayPlan?.budgetMinutes ?? settings.defaultBudgetMinutes;

  const todayTasks = tasks.filter(
    (t) => t.bucket === 'planned' && t.plannedDate === todayKey && t.status !== 'dropped'
  );
  const coreTasks = todayTasks.filter((t) => t.tier === 'core');
  const optionalTasks = todayTasks.filter((t) => t.tier === 'optional');
  const remainingTasks = todayTasks
    .filter((t) => t.status === 'todo')
    .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));

  const activeTask =
    remainingTasks.find((t) => t.id === dayPlan?.activeTaskId) ??
    remainingTasks[0] ??
    null;

  const summary = getDayBudgetSummary(todayTasks, budgetMinutes);
  const unclosedPastDate = getUnclosedPastDate(todayKey);
  const unclosedPastCount = unclosedPastDate
    ? tasks.filter(
        (t) =>
          t.bucket === 'planned' &&
          t.plannedDate === unclosedPastDate &&
          t.status === 'todo'
      ).length
    : 0;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;

    const effectiveTier: TaskTier =
      newTier === 'core' && coreTasks.length >= MAX_CORE_TASKS ? 'core' : newTier;

    const res = addTask({
      title,
      bucket: 'planned',
      plannedDate: todayKey,
      tier: effectiveTier,
      estimatedMinutes: newMinutes,
    });

    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'new', title, minutes: newMinutes });
      return;
    }

    setNewTitle('');
    if (coreTasks.length + (effectiveTier === 'core' ? 1 : 0) >= MAX_CORE_TASKS) {
      setNewTier('optional');
    }
  };

  const handleToggleTier = (task: Task) => {
    const nextTier: TaskTier = task.tier === 'core' ? 'optional' : 'core';
    const res = updateTask(task.id, { tier: nextTier });
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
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
        setNewTitle('');
        pushToast('已添加并替换为核心必做', 'success');
      }
    }
    setSwapCandidate(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            今日执行
          </p>
          <h1
            className="font-editorial mt-1 text-2xl sm:text-3xl font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            {formatFriendlyDate(todayKey)}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoTomorrow}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            规划明天
          </button>
          <button
            type="button"
            onClick={() => onOpenShutdown(todayKey)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-opacity cursor-pointer hover:opacity-92"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            <Sunset className="h-3.5 w-3.5" />
            晚间收尾
          </button>
        </div>
      </header>

      {/* Unclosed Past Day Recovery Banner */}
      {unclosedPastDate && unclosedPastCount > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5"
          style={{
            backgroundColor: 'var(--signal-warn-soft)',
            borderColor: 'var(--signal-warn)',
          }}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm" style={{ color: 'var(--signal-warn)' }}>
            <History className="h-4 w-4 shrink-0" />
            <span>
              <strong>{formatFriendlyDate(unclosedPastDate)}</strong> 还有{' '}
              <strong>{unclosedPastCount}</strong> 项任务未收尾，花 30 秒决定去留，避免默默堆积。
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenShutdown(unclosedPastDate)}
            className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--signal-warn)',
              color: '#ffffff',
            }}
          >
            立即收尾
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Signature Element: Dual-Track Day Pacing Bar */}
      <DayPacingBar
        now={now}
        dayStartHour={settings.dayStartHour}
        dayEndHour={settings.dayEndHour}
        checkinTimes={settings.checkinTimes}
        completedMinutes={summary.completedMinutes}
        plannedMinutes={summary.totalMinutes}
      />

      {/* Empty State Onboarding */}
      {todayTasks.length === 0 ? (
        <div className="paper-card rounded-2xl p-8 text-center">
          <h2 className="font-editorial text-xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
            今天还没有排入计划
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            你可以直接在下方写下今天最想做完的 1–3 件核心事，或者一键载入示例数据，先感受完整的规划与复盘流程。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                loadDemoData();
                pushToast('已载入示例计划与近 5 天复盘记录', 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-ink)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              一键体验示例数据
            </button>
            <button
              type="button"
              onClick={onGoTomorrow}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-medium cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              先去规划明天
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        /* Focus Now Cockpit */
        <FocusNowCard
          task={activeTask}
          remainingTasks={remainingTasks}
          onSelectTask={(taskId) => setActiveTask(todayKey, taskId)}
          onCompleteTask={toggleTaskDone}
          onToggleSubtask={toggleSubtask}
        />
      )}

      {/* Quick Inline Add for Today */}
      <form onSubmit={handleQuickAdd} className="paper-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="临时补充今天的任务..."
            className="flex-1 rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            <Plus className="h-4 w-4" />
            加入今日
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DurationPicker value={newMinutes} onChange={setNewMinutes} compact />
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNewTier('core')}
              className="rounded-full border px-2.5 py-1 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  newTier === 'core' ? 'var(--accent-soft)' : 'transparent',
                borderColor:
                  newTier === 'core'
                    ? 'var(--accent-primary)'
                    : 'var(--border-hairline)',
                color:
                  newTier === 'core' ? 'var(--accent-primary)' : 'var(--ink-muted)',
              }}
            >
              核心必做 ({coreTasks.length}/{MAX_CORE_TASKS})
            </button>
            <button
              type="button"
              onClick={() => setNewTier('optional')}
              className="rounded-full border px-2.5 py-1 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  newTier === 'optional' ? 'var(--bg-surface-subtle)' : 'transparent',
                borderColor:
                  newTier === 'optional'
                    ? 'var(--border-strong)'
                    : 'var(--border-hairline)',
                color:
                  newTier === 'optional' ? 'var(--ink-primary)' : 'var(--ink-muted)',
              }}
            >
              其他 / 备选
            </button>
          </div>
        </div>
      </form>

      {/* Core MIT Section */}
      {coreTasks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3
              className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              今日核心必做（{coreTasks.filter((t) => t.status === 'done').length}/{coreTasks.length}）
            </h3>
            <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
              {formatMinutes(summary.coreMinutes)}
            </span>
          </div>
          <div className="space-y-2.5">
            {coreTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isFocused={activeTask?.id === task.id}
                showFocusAction
                onToggleDone={toggleTaskDone}
                onFocus={(id) => setActiveTask(todayKey, id)}
                onToggleTier={handleToggleTier}
                onUpdateDuration={(id, mins) => updateTask(id, { estimatedMinutes: mins })}
                onUpdateTitle={(id, title) => updateTask(id, { title })}
                onAddSubtask={addSubtask}
                onToggleSubtask={toggleSubtask}
                onDeleteSubtask={deleteSubtask}
                onMoveToInbox={moveTaskToInbox}
                onDelete={deleteTask}
              />
            ))}
          </div>
        </section>
      )}

      {/* Optional Section */}
      {optionalTasks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ink-muted)' }}
            >
              其他 / 有空再做（{optionalTasks.filter((t) => t.status === 'done').length}/{optionalTasks.length}）
            </h3>
            <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
              {formatMinutes(summary.optionalMinutes)}
            </span>
          </div>
          <div className="space-y-2.5">
            {optionalTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isFocused={activeTask?.id === task.id}
                showFocusAction
                onToggleDone={toggleTaskDone}
                onFocus={(id) => setActiveTask(todayKey, id)}
                onToggleTier={handleToggleTier}
                onUpdateDuration={(id, mins) => updateTask(id, { estimatedMinutes: mins })}
                onUpdateTitle={(id, title) => updateTask(id, { title })}
                onAddSubtask={addSubtask}
                onToggleSubtask={toggleSubtask}
                onDeleteSubtask={deleteSubtask}
                onMoveToInbox={moveTaskToInbox}
                onDelete={deleteTask}
              />
            ))}
          </div>
        </section>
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
                setNewTitle('');
                setSwapCandidate(null);
              }
            : undefined
        }
        onClose={() => setSwapCandidate(null)}
      />
    </div>
  );
}
