import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Repeat, Trash2 } from 'lucide-react';
import { MAX_CORE_TASKS, type Task, type TaskTier } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import {
  formatFriendlyDate,
  formatHM,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
import { getDayBudgetSummary, getEstimationBias } from '@/utils/metrics';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { SectionHeader } from '@/components/shared/SectionHeader';
import { TotalsRow } from '@/components/shared/TotalsRow';
import { TaskRow } from '@/components/shared/TaskRow';
import { TaskComposer } from '@/components/shared/TaskComposer';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { CoreSwapModal } from '@/components/shared/CoreSwapModal';
import { CapacityBar } from '@/components/tomorrow/CapacityBar';
import { TomorrowRail } from '@/components/tomorrow/TomorrowRail';

interface TomorrowViewProps {
  now: Date;
}

export function TomorrowView({ now }: TomorrowViewProps) {
  const tomorrowKey = getTomorrowDateKey(now);
  const weekday = formatFriendlyDate(tomorrowKey).split(' · ')[1] ?? '';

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
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const setDayBudget = usePlanStore((s) => s.setDayBudget);
  const addRoutine = usePlanStore((s) => s.addRoutine);
  const deleteRoutine = usePlanStore((s) => s.deleteRoutine);
  const applyRoutineToDate = usePlanStore((s) => s.applyRoutineToDate);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [inboxOpen, setInboxOpen] = useState(false);
  const [routinesOpen, setRoutinesOpen] = useState(false);
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineMinutes, setNewRoutineMinutes] = useState(30);
  const [swapCandidate, setSwapCandidate] = useState<{
    mode: 'existing' | 'new';
    taskId?: string;
    title: string;
    minutes?: number;
  } | null>(null);

  const dayPlan = dayPlans[tomorrowKey];
  const budgetMinutes = dayPlan?.budgetMinutes ?? settings.defaultBudgetMinutes;

  const tomorrowTasks = sortTasksByOrder(
    tasks.filter(
      (t) =>
        t.bucket === 'planned' && t.plannedDate === tomorrowKey && t.status !== 'dropped'
    )
  );
  const coreTasks = tomorrowTasks.filter((t) => t.tier === 'core');
  const optionalTasks = tomorrowTasks.filter((t) => t.tier === 'optional');
  const inboxTasks = sortTasksByOrder(
    tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo')
  );

  const summary = getDayBudgetSummary(tomorrowTasks, budgetMinutes);
  const todayKey = getLocalDateKey(now);
  const biasInfo = useMemo(
    () => getEstimationBias(tasks, todayKey),
    [tasks, todayKey]
  );
  const effectiveBias = settings.useEstimationBias ? biasInfo.bias : 1;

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

  const handlePullFromInbox = (task: Task, asCore: boolean) => {
    const res = moveTaskToDate(task.id, tomorrowKey, asCore ? 'core' : 'optional');
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'existing', taskId: task.id, title: task.title });
      return;
    }
    pushToast(`已将「${task.title}」排入明日计划`, 'success');
  };

  const handleApplyRoutine = (
    routineId: string,
    title: string,
    minutes: number,
    asCore: boolean
  ) => {
    const res = applyRoutineToDate(
      routineId,
      tomorrowKey,
      asCore ? 'core' : 'optional'
    );
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      setSwapCandidate({ mode: 'new', title, minutes });
      return;
    }
    pushToast(`已加入例行项「${title}」`, 'success');
  };

  const handleCreateRoutineDirect = (title: string, minutes: number) => {
    addRoutine({
      title,
      estimatedMinutes: minutes,
      defaultTier: 'optional',
    });
    pushToast(`已保存例行模板「${title}」`, 'info');
  };

  const handleCreateRoutineForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoutineTitle.trim();
    if (!trimmed) return;
    handleCreateRoutineDirect(trimmed, newRoutineMinutes);
    setNewRoutineTitle('');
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

  const rail = (
    <TomorrowRail
      summary={summary}
      bias={effectiveBias}
      inboxTasks={inboxTasks}
      routines={routines}
      onChangeBudget={(mins) => setDayBudget(tomorrowKey, mins)}
      onPullFromInbox={handlePullFromInbox}
      onApplyRoutine={handleApplyRoutine}
      onCreateRoutine={handleCreateRoutineDirect}
      onDeleteRoutine={deleteRoutine}
    />
  );

  return (
    <PageLayout rail={rail}>
      <PageHeader dateKey={tomorrowKey} subtitle={`${weekday} · 明日规划`} />

      {/* Compact Capacity Bar for <1280 viewports */}
      <div className="xl:hidden mb-2">
        <CapacityBar
          summary={summary}
          bias={effectiveBias}
          onChangeBudget={(mins) => setDayBudget(tomorrowKey, mins)}
        />
      </div>

      {/* Core Section */}
      <SectionHeader
        label="核心"
        count={`${coreTasks.length}/${MAX_CORE_TASKS}`}
        total={summary.coreMinutes}
      />
      {coreTasks.length === 0 ? (
        <p className="py-3 text-body-sm text-ink-3">
          还没有核心条目——明天只要做完这几件就值了。
        </p>
      ) : (
        <div>
          {coreTasks.map((task, idx) => (
            <TaskRow
              key={task.id}
              task={task}
              coreIndex={idx + 1}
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
              onReorder={handleReorder}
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

      {/* Fallback Drawers for <1280 viewports (moved into TomorrowRail on >=1280) */}
      <div className="xl:hidden">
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
            {routines.length === 0 ? (
              <p className="text-caption text-ink-3">
                还没有例行模板——把每天常做的固定事项（如晨间邮件、阅读、运动）存成模板，一键注入明天。
              </p>
            ) : (
              <div className="divide-y divide-rule/50">
                {routines.map((rtn) => (
                  <div
                    key={rtn.id}
                    className="group flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 text-body"
                  >
                    <span className="min-w-0 flex-1 truncate text-ink">
                      {rtn.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-2 text-caption">
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyRoutine(
                            rtn.id,
                            rtn.title,
                            rtn.estimatedMinutes,
                            true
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
                            false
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
                ))}
              </div>
            )}

            <form onSubmit={handleCreateRoutineForm} className="mt-3 pt-3 border-t border-rule/70 space-y-2">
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
                <div className="pl-5">
                  <DurationPicker
                    value={newRoutineMinutes}
                    onChange={setNewRoutineMinutes}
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
    </PageLayout>
  );
}
