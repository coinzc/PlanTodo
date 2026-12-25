import { useMemo, useState } from 'react';
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { RoutineTemplate, Task } from '@/types/domain';
import type { BudgetSummary } from '@/utils/metrics';
import { formatHM } from '@/utils/date';
import {
  doesRoutineMatchDate,
  formatRoutineCadence,
  getPendingMatchingRoutines,
} from '@/utils/routines';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { RoutineCadencePicker } from '@/components/shared/RoutineCadencePicker';
import { CapacityBar } from '@/components/tomorrow/CapacityBar';

export interface RoutineDraftInput {
  title: string;
  estimatedMinutes: number;
  daysOfWeek?: number[];
  defaultScheduledStart?: string | null;
}

interface TomorrowRailProps {
  targetDateKey: string;
  targetDateLabel: string;
  existingDayTasks: Task[];
  summary: BudgetSummary;
  bias?: number;
  inboxTasks: Task[];
  routines: RoutineTemplate[];
  onChangeBudget: (minutes: number) => void;
  onPullFromInbox: (task: Task, asCore: boolean) => void;
  onApplyRoutine: (
    routineId: string,
    title: string,
    minutes: number,
    asCore: boolean,
    defaultScheduledStart?: string | null
  ) => void;
  onBatchApplyRoutines?: () => void;
  onCreateRoutine: (input: RoutineDraftInput) => void;
  onUpdateRoutine?: (routineId: string, patch: RoutineDraftInput) => void;
  onDeleteRoutine: (routineId: string) => void;
}

export function TomorrowRail({
  targetDateKey,
  targetDateLabel,
  existingDayTasks,
  summary,
  bias = 1,
  inboxTasks,
  routines,
  onChangeBudget,
  onPullFromInbox,
  onApplyRoutine,
  onBatchApplyRoutines,
  onCreateRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
}: TomorrowRailProps) {
  const [activePool, setActivePool] = useState<'inbox' | 'routines'>(
    inboxTasks.length > 0 ? 'inbox' : 'routines'
  );
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineMinutes, setNewRoutineMinutes] = useState(30);
  const [newRoutineDays, setNewRoutineDays] = useState<number[] | undefined>(
    undefined
  );
  const [newRoutineSlot, setNewRoutineSlot] = useState<string | null>(null);

  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [editRoutineTitle, setEditRoutineTitle] = useState('');
  const [editRoutineMinutes, setEditRoutineMinutes] = useState(30);
  const [editRoutineDays, setEditRoutineDays] = useState<number[] | undefined>(
    undefined
  );
  const [editRoutineSlot, setEditRoutineSlot] = useState<string | null>(null);

  const pendingMatching = useMemo(
    () => getPendingMatchingRoutines(routines, existingDayTasks, targetDateKey),
    [routines, existingDayTasks, targetDateKey]
  );

  const pendingMinutes = useMemo(
    () => pendingMatching.reduce((s, r) => s + r.estimatedMinutes, 0),
    [pendingMatching]
  );

  const existingTitleSet = useMemo(
    () =>
      new Set(
        existingDayTasks
          .filter((t) => t.status !== 'dropped')
          .map((t) => t.title.trim().toLowerCase())
      ),
    [existingDayTasks]
  );

  const orderedRoutines = useMemo(() => {
    const matched = routines.filter((r) => doesRoutineMatchDate(r, targetDateKey));
    const others = routines.filter((r) => !doesRoutineMatchDate(r, targetDateKey));
    return [...matched, ...others];
  }, [routines, targetDateKey]);

  const handleSubmitRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoutineTitle.trim();
    if (!trimmed) return;
    onCreateRoutine({
      title: trimmed,
      estimatedMinutes: newRoutineMinutes,
      daysOfWeek: newRoutineDays,
      defaultScheduledStart: newRoutineSlot,
    });
    setNewRoutineTitle('');
    setNewRoutineDays(undefined);
    setNewRoutineSlot(null);
  };

  return (
    <>
      <CapacityBar
        summary={summary}
        onChangeBudget={onChangeBudget}
        variant="rail"
        bias={bias}
      />

      <section className="card p-5" aria-label="候选任务池">
        {/* Segmented Tabs: Inbox | Routines */}
        <div
          role="tablist"
          aria-label="挑选来源"
          className="grid grid-cols-2 gap-1 rounded-[var(--radius-ctl)] bg-sunken p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activePool === 'inbox'}
            onClick={() => setActivePool('inbox')}
            className={`h-7 rounded-[5px] text-caption font-medium transition-all cursor-pointer ${
              activePool === 'inbox'
                ? 'bg-surface text-ink shadow-card'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            收集箱 <span className="num ml-0.5">{inboxTasks.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activePool === 'routines'}
            onClick={() => setActivePool('routines')}
            className={`h-7 rounded-[5px] text-caption font-medium transition-all cursor-pointer ${
              activePool === 'routines'
                ? 'bg-surface text-ink shadow-card'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            例行模板 <span className="num ml-0.5">{routines.length}</span>
          </button>
        </div>

        {/* Pool List */}
        {activePool === 'inbox' ? (
          <div className="mt-3.5">
            {inboxTasks.length === 0 ? (
              <p className="py-3 text-caption text-ink-3 leading-relaxed">
                收集箱当前为空，随时可以去收集箱倾倒想法。
              </p>
            ) : (
              <div className="divide-y divide-rule/50 max-h-[360px] overflow-y-auto">
                {inboxTasks.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-body-sm text-ink">
                        {item.title}
                      </span>
                      <span className="num text-caption text-ink-3 shrink-0">
                        {formatHM(item.estimatedMinutes)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-caption">
                      <button
                        type="button"
                        onClick={() => onPullFromInbox(item, true)}
                        className="text-accent font-medium hover:underline cursor-pointer"
                      >
                        + 核心
                      </button>
                      <button
                        type="button"
                        onClick={() => onPullFromInbox(item, false)}
                        className="text-ink-3 hover:text-ink cursor-pointer"
                      >
                        + 备选
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3.5">
            {/* Smart One-Click Batch Inject for Matching Day-of-Week Routines */}
            {pendingMatching.length > 0 && onBatchApplyRoutines && (
              <button
                type="button"
                data-testid="batch-apply-routines-btn"
                onClick={onBatchApplyRoutines}
                className="mb-3 w-full inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-ctl)] bg-accent-tint/80 hover:bg-accent-tint text-accent px-3 py-2 text-caption font-medium transition-colors cursor-pointer num"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                一键注入{targetDateLabel}匹配 ({pendingMatching.length} 项 ·{' '}
                {formatHM(pendingMinutes)})
              </button>
            )}

            {orderedRoutines.length === 0 ? (
              <p className="py-2 text-caption text-ink-3 leading-relaxed">
                把周期固定事项（如工作日邮件、周三运动、每日阅读）存成模板，按星期一键注入。
              </p>
            ) : (
              <div className="divide-y divide-rule/50 max-h-[320px] overflow-y-auto">
                {orderedRoutines.map((rtn) => {
                  const isEditing = editingRoutineId === rtn.id;
                  const matchesDay = doesRoutineMatchDate(rtn, targetDateKey);
                  const alreadyAdded = existingTitleSet.has(
                    rtn.title.trim().toLowerCase()
                  );
                  return (
                    <div
                      key={rtn.id}
                      className={`group py-2.5 first:pt-0 last:pb-0 space-y-1.5 ${
                        !isEditing && !matchesDay ? 'opacity-60' : ''
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editRoutineTitle.trim()) {
                              onUpdateRoutine?.(rtn.id, {
                                title: editRoutineTitle.trim(),
                                estimatedMinutes: editRoutineMinutes,
                                daysOfWeek: editRoutineDays,
                                defaultScheduledStart: editRoutineSlot,
                              });
                            }
                            setEditingRoutineId(null);
                          }}
                          className="space-y-2.5 rounded-[var(--radius-ctl)] bg-sunken/70 p-2.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editRoutineTitle}
                            onChange={(e) => setEditRoutineTitle(e.target.value)}
                            className="w-full bg-transparent border-b border-accent py-0.5 text-body-sm text-ink outline-none"
                          />
                          <DurationPicker
                            value={editRoutineMinutes}
                            onChange={setEditRoutineMinutes}
                          />
                          <RoutineCadencePicker
                            daysOfWeek={editRoutineDays}
                            scheduledStart={editRoutineSlot}
                            onChangeDays={setEditRoutineDays}
                            onChangeScheduledStart={setEditRoutineSlot}
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingRoutineId(null)}
                              className="btn btn-ghost h-6 px-2 text-caption"
                            >
                              取消
                            </button>
                            <button
                              type="submit"
                              className="btn btn-primary h-6 px-2.5 text-caption"
                            >
                              保存
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0 flex-1 truncate text-body-sm text-ink">
                              {rtn.title}
                            </span>
                            <span className="num text-caption text-ink-3 shrink-0">
                              {formatHM(rtn.estimatedMinutes)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3">
                            <span className="rounded-[4px] bg-sunken px-1.5 py-0.5">
                              {formatRoutineCadence(rtn.daysOfWeek)}
                            </span>
                            {rtn.defaultScheduledStart && (
                              <span className="num rounded-[4px] bg-accent-tint/70 text-accent px-1.5 py-0.5 font-medium">
                                @{rtn.defaultScheduledStart}
                              </span>
                            )}
                            {alreadyAdded && (
                              <span className="text-accent font-medium">已加入</span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-caption">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onApplyRoutine(
                                    rtn.id,
                                    rtn.title,
                                    rtn.estimatedMinutes,
                                    true,
                                    rtn.defaultScheduledStart
                                  )
                                }
                                className="text-accent font-medium hover:underline cursor-pointer"
                              >
                                + 核心
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onApplyRoutine(
                                    rtn.id,
                                    rtn.title,
                                    rtn.estimatedMinutes,
                                    false,
                                    rtn.defaultScheduledStart
                                  )
                                }
                                className="text-ink-3 hover:text-ink cursor-pointer"
                              >
                                + 备选
                              </button>
                            </div>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                              {onUpdateRoutine && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRoutineId(rtn.id);
                                    setEditRoutineTitle(rtn.title);
                                    setEditRoutineMinutes(rtn.estimatedMinutes);
                                    setEditRoutineDays(rtn.daysOfWeek);
                                    setEditRoutineSlot(
                                      rtn.defaultScheduledStart ?? null
                                    );
                                  }}
                                  aria-label={`编辑例行模板 ${rtn.title}`}
                                  title="编辑模板"
                                  className="text-ink-3 hover:text-ink cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteRoutine(rtn.id)}
                                aria-label={`删除例行模板 ${rtn.title}`}
                                title="删除模板"
                                className="text-ink-3 hover:text-danger cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleSubmitRoutine}
              className="mt-3 pt-3 border-t border-rule/70 space-y-2.5"
            >
              <div className="flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5 text-ink-3 shrink-0" />
                <input
                  type="text"
                  value={newRoutineTitle}
                  onChange={(e) => setNewRoutineTitle(e.target.value)}
                  placeholder="新建例行模板..."
                  className="min-w-0 flex-1 bg-transparent py-1 text-body-sm text-ink placeholder:text-ink-3 outline-none"
                />
                <button
                  type="submit"
                  disabled={!newRoutineTitle.trim()}
                  className="text-caption font-medium text-accent disabled:opacity-40 cursor-pointer shrink-0"
                >
                  保存
                </button>
              </div>
              {newRoutineTitle.trim().length > 0 && (
                <div className="space-y-2.5">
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
      </section>
    </>
  );
}
