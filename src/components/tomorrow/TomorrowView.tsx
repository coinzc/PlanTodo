import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { MAX_CORE_TASKS, type Task, type TaskTier } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatFriendlyDate,
  formatHM,
  getTomorrowDateKey,
} from '@/utils/date';
import { getDayBudgetSummary } from '@/utils/metrics';
import { PageHeader } from '@/components/shared/PageHeader';
import { SectionHeader } from '@/components/shared/SectionHeader';
import { TotalsRow } from '@/components/shared/TotalsRow';
import { TaskRow } from '@/components/shared/TaskRow';
import { TaskComposer } from '@/components/shared/TaskComposer';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';
import { CapacityBar } from '@/components/tomorrow/CapacityBar';

interface TomorrowViewProps {
  now: Date;
}

export function TomorrowView({ now }: TomorrowViewProps) {
  const tomorrowKey = getTomorrowDateKey(now);
  const weekday = formatFriendlyDate(tomorrowKey).split(' · ')[1] ?? '';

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

  const [inboxOpen, setInboxOpen] = useState(false);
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
        pushToast('已加入并替换为明日核心必做', 'success');
      }
    }
    setSwapCandidate(null);
  };

  return (
    <div>
      <PageHeader dateKey={tomorrowKey} subtitle={`${weekday} · 明日规划`} />

      <CapacityBar
        summary={summary}
        onChangeBudget={(mins) => setDayBudget(tomorrowKey, mins)}
      />

      {/* Core Section */}
      <SectionHeader
        label="核心"
        count={`${coreTasks.length}/${MAX_CORE_TASKS}`}
        total={summary.coreMinutes}
      />
      {coreTasks.length === 0 ? (
        <p className="py-3 border-b border-rule text-[13px] text-ink-3">
          还没有核心条目——明天只要做完这几件就值了。
        </p>
      ) : (
        <div>
          {coreTasks.map((task) => (
            <TaskRow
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
          ))}
        </div>
      )}

      {/* Optional Section */}
      <SectionHeader
        label="备选"
        count={`${optionalTasks.length}`}
        total={summary.optionalMinutes}
      />
      {optionalTasks.length > 0 && (
        <div>
          {optionalTasks.map((task) => (
            <TaskRow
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
          ))}
        </div>
      )}

      {/* Inline Composer */}
      <TaskComposer
        dateKey={tomorrowKey}
        coreCount={coreTasks.length}
        defaultMinutes={60}
        placeholder="明天要做什么？"
        onCoreLimit={(title, minutes) =>
          setSwapCandidate({ mode: 'new', title, minutes })
        }
      />

      {/* Collapsible Inbox Drawer */}
      {inboxTasks.length > 0 && (
        <div className="mt-4">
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

          {inboxOpen && (
            <div className="mt-1">
              {inboxTasks.map((item) => (
                <div
                  key={item.id}
                  className="flex items-baseline gap-3 py-2 border-b border-rule text-[14px]"
                >
                  <span className="truncate text-ink">{item.title}</span>
                  <span
                    aria-hidden
                    className="flex-1 min-w-6 border-b border-dotted border-rule-strong translate-y-[-3px]"
                  />
                  <div className="flex shrink-0 items-center gap-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handlePullFromInbox(item, true)}
                      className="text-accent hover:underline cursor-pointer"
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
                  <span className="num shrink-0 text-[13px] text-ink-3">
                    {formatHM(item.estimatedMinutes)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Ledger Double-Ruled Totals Row */}
      <TotalsRow
        label={`合计 · ${summary.totalCount} 项`}
        value={summary.totalMinutes}
        budget={budgetMinutes}
      />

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
                setSwapCandidate(null);
              }
            : undefined
        }
        onClose={() => setSwapCandidate(null)}
      />
    </div>
  );
}
