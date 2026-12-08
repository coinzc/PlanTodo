import { useState } from 'react';
import { Inbox, Plus, Sparkles, ArrowLeft } from 'lucide-react';
import { MAX_CORE_TASKS, type Task, type TaskTier } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatFriendlyDate,
  formatMinutes,
  getTomorrowDateKey,
} from '@/utils/date';
import { getDayBudgetSummary } from '@/utils/metrics';
import { BudgetRuler } from '@/components/tomorrow/BudgetRuler';
import { TaskCard } from '@/components/shared/TaskCard';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';

interface TomorrowViewProps {
  now: Date;
}

export function TomorrowView({ now }: TomorrowViewProps) {
  const tomorrowKey = getTomorrowDateKey(now);

  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const settings = usePlanStore((s) => s.settings);
  const addTask = usePlanStore((s) => s.addTask);
  const updateTask = usePlanStore((s) => s.updateTask);
  const swapCoreTask = usePlanStore((s) => s.swapCoreTask);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const moveTaskToDate = usePlanStore((s) => s.moveTaskToDate);
  const moveTaskToInbox = usePlanStore((s) => s.moveTaskToInbox);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const setDayBudget = usePlanStore((s) => s.setDayBudget);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [tier, setTier] = useState<TaskTier>('core');
  const [swapCandidate, setSwapCandidate] = useState<{
    mode: 'existing' | 'new';
    taskId?: string;
    title: string;
    minutes?: number;
  } | null>(null);

  const dayPlan = dayPlans[tomorrowKey];
  const budgetMinutes = dayPlan?.budgetMinutes ?? settings.defaultBudgetMinutes;

  const tomorrowTasks = tasks.filter(
    (t) =>
      t.bucket === 'planned' && t.plannedDate === tomorrowKey && t.status !== 'dropped'
  );
  const coreTasks = tomorrowTasks.filter((t) => t.tier === 'core');
  const optionalTasks = tomorrowTasks.filter((t) => t.tier === 'optional');
  const inboxTasks = tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo');

  const summary = getDayBudgetSummary(tomorrowTasks, budgetMinutes);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const res = addTask({
      title: trimmed,
      bucket: 'planned',
      plannedDate: tomorrowKey,
      tier,
      estimatedMinutes: minutes,
    });

    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'new', title: trimmed, minutes });
      return;
    }

    setTitle('');
    if (tier === 'core' && coreTasks.length + 1 >= MAX_CORE_TASKS) {
      setTier('optional');
    }
  };

  const handleToggleTier = (task: Task) => {
    const nextTier: TaskTier = task.tier === 'core' ? 'optional' : 'core';
    const res = updateTask(task.id, { tier: nextTier });
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
    }
  };

  const handlePullFromInbox = (task: Task, asCore: boolean) => {
    const res = moveTaskToDate(task.id, tomorrowKey, asCore ? 'core' : 'optional');
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
      return;
    }
    pushToast(`已将「${task.title}」排入明日计划`, 'success');
  };

  const handleSwapReplace = (outgoingId: string) => {
    if (!swapCandidate) return;
    if (swapCandidate.mode === 'existing' && swapCandidate.taskId) {
      swapCoreTask(swapCandidate.taskId, outgoingId);
      pushToast('已替换为明日核心必做', 'success');
    } else if (swapCandidate.mode === 'new') {
      const created = addTask({
        title: swapCandidate.title,
        bucket: 'planned',
        plannedDate: tomorrowKey,
        tier: 'optional',
        estimatedMinutes: swapCandidate.minutes ?? 60,
      });
      if (created.ok) {
        swapCoreTask(created.data.id, outgoingId);
        setTitle('');
        pushToast('已加入并替换为明日核心必做', 'success');
      }
    }
    setSwapCandidate(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header>
        <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          明日规划
        </p>
        <h1
          className="font-editorial mt-1 text-2xl sm:text-3xl font-semibold"
          style={{ color: 'var(--ink-primary)' }}
        >
          {formatFriendlyDate(tomorrowKey)}
        </h1>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
          把脑子里关于明天的念头落到纸面，只留下核心 3 件事和现实装得下的备选项。
        </p>
      </header>

      {/* Time Budget Ruler */}
      <BudgetRuler
        summary={summary}
        onChangeBudget={(mins) => setDayBudget(tomorrowKey, mins)}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Composer & Planned Tasks */}
        <div className="space-y-5 lg:col-span-2">
          {/* Fast Composer */}
          <form onSubmit={handleAdd} className="paper-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="明天打算做什么？（如：完成接口联调与自测）"
                className="flex-1 rounded-xl border px-3.5 py-2.5 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
              <button
                type="submit"
                disabled={!title.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-ink)',
                }}
              >
                <Plus className="h-4 w-4" />
                排入明日
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <DurationPicker value={minutes} onChange={setMinutes} compact />
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTier('core')}
                  className="rounded-full border px-2.5 py-1 transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      tier === 'core' ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      tier === 'core'
                        ? 'var(--accent-primary)'
                        : 'var(--border-hairline)',
                    color:
                      tier === 'core' ? 'var(--accent-primary)' : 'var(--ink-muted)',
                  }}
                >
                  核心必做 ({coreTasks.length}/{MAX_CORE_TASKS})
                </button>
                <button
                  type="button"
                  onClick={() => setTier('optional')}
                  className="rounded-full border px-2.5 py-1 transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      tier === 'optional' ? 'var(--bg-surface-subtle)' : 'transparent',
                    borderColor:
                      tier === 'optional'
                        ? 'var(--border-strong)'
                        : 'var(--border-hairline)',
                    color:
                      tier === 'optional' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  }}
                >
                  其他 / 备选
                </button>
              </div>
            </div>
          </form>

          {/* Core Tasks List */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                核心必做（{coreTasks.length} / {MAX_CORE_TASKS}）
              </h2>
              <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
                {formatMinutes(summary.coreMinutes)}
              </span>
            </div>

            {coreTasks.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed px-4 py-6 text-center text-xs"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-muted)',
                }}
              >
                明天的“只要做完这 1–3 件就值了”的核心任务还没确定。
              </div>
            ) : (
              coreTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onToggleDone={toggleTaskDone}
                  onToggleTier={handleToggleTier}
                  onUpdateDuration={(id, mins) =>
                    updateTask(id, { estimatedMinutes: mins })
                  }
                  onUpdateTitle={(id, t) => updateTask(id, { title: t })}
                  onAddSubtask={addSubtask}
                  onToggleSubtask={toggleSubtask}
                  onDeleteSubtask={deleteSubtask}
                  onMoveToInbox={moveTaskToInbox}
                  onDelete={deleteTask}
                />
              ))
            )}
          </section>

          {/* Optional Tasks List */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ink-muted)' }}
              >
                其他 / 有空再做（{optionalTasks.length}）
              </h2>
              <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
                {formatMinutes(summary.optionalMinutes)}
              </span>
            </div>

            {optionalTasks.length === 0 ? (
              <p className="px-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                暂无备选任务——少排一点反而更容易全部完成。
              </p>
            ) : (
              optionalTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onToggleDone={toggleTaskDone}
                  onToggleTier={handleToggleTier}
                  onUpdateDuration={(id, mins) =>
                    updateTask(id, { estimatedMinutes: mins })
                  }
                  onUpdateTitle={(id, t) => updateTask(id, { title: t })}
                  onAddSubtask={addSubtask}
                  onToggleSubtask={toggleSubtask}
                  onDeleteSubtask={deleteSubtask}
                  onMoveToInbox={moveTaskToInbox}
                  onDelete={deleteTask}
                />
              ))
            )}
          </section>
        </div>

        {/* Right Column: Pick from Inbox */}
        <aside className="paper-card h-fit rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h2
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <Inbox className="h-3.5 w-3.5" />
              从收集箱挑入明日
            </h2>
            <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
              {inboxTasks.length} 项
            </span>
          </div>

          {inboxTasks.length === 0 ? (
            <p className="mt-4 text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              收集箱目前是空的。平时想到什么随时倒进「收集箱」，晚上规划明天就能直接从这里挑。
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {inboxTasks.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <p
                    className="text-xs font-medium leading-snug"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {item.title}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span
                      className="font-numeric text-[11px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      约 {formatMinutes(item.estimatedMinutes)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePullFromInbox(item, true)}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        <ArrowLeft className="h-2.5 w-2.5" />
                        核心
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePullFromInbox(item, false)}
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] cursor-pointer"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        备选
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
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
                  plannedDate: tomorrowKey,
                  tier: 'optional',
                  estimatedMinutes: swapCandidate.minutes ?? 60,
                });
                setTitle('');
                setSwapCandidate(null);
              }
            : undefined
        }
        onClose={() => setSwapCandidate(null)}
      />
    </div>
  );
}
