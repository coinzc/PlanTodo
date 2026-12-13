import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { RoutineTemplate, Task } from '@/types/domain';
import type { BudgetSummary } from '@/utils/metrics';
import { formatHM } from '@/utils/date';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { CapacityBar } from '@/components/tomorrow/CapacityBar';

interface TomorrowRailProps {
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
    asCore: boolean
  ) => void;
  onCreateRoutine: (title: string, minutes: number) => void;
  onDeleteRoutine: (routineId: string) => void;
}

export function TomorrowRail({
  summary,
  bias = 1,
  inboxTasks,
  routines,
  onChangeBudget,
  onPullFromInbox,
  onApplyRoutine,
  onCreateRoutine,
  onDeleteRoutine,
}: TomorrowRailProps) {
  const [activePool, setActivePool] = useState<'inbox' | 'routines'>(
    inboxTasks.length > 0 ? 'inbox' : 'routines'
  );
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineMinutes, setNewRoutineMinutes] = useState(30);

  const handleSubmitRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoutineTitle.trim();
    if (!trimmed) return;
    onCreateRoutine(trimmed, newRoutineMinutes);
    setNewRoutineTitle('');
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
            {routines.length === 0 ? (
              <p className="py-2 text-caption text-ink-3 leading-relaxed">
                把每天固定事项（如晨间邮件、阅读、运动）存成模板，一键排入明天。
              </p>
            ) : (
              <div className="divide-y divide-rule/50 max-h-[300px] overflow-y-auto">
                {routines.map((rtn) => (
                  <div
                    key={rtn.id}
                    className="group py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-body-sm text-ink">
                        {rtn.title}
                      </span>
                      <span className="num text-caption text-ink-3 shrink-0">
                        {formatHM(rtn.estimatedMinutes)}
                      </span>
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
                              true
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
                              false
                            )
                          }
                          className="text-ink-3 hover:text-ink cursor-pointer"
                        >
                          + 备选
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteRoutine(rtn.id)}
                        aria-label={`删除例行模板 ${rtn.title}`}
                        className="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 text-ink-3 hover:text-danger transition-opacity cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSubmitRoutine}
              className="mt-3 pt-3 border-t border-rule/70 space-y-2"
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
                <DurationPicker
                  value={newRoutineMinutes}
                  onChange={setNewRoutineMinutes}
                />
              )}
            </form>
          </div>
        )}
      </section>
    </>
  );
}
