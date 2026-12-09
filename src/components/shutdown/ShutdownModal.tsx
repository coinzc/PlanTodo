import { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  UNFINISHED_REASON_LABELS,
  type ShutdownDecision,
  type UnfinishedReason,
} from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatFriendlyDate, formatHM } from '@/utils/date';
import { Dialog } from '@/components/shared/Dialog';

interface ShutdownModalProps {
  open: boolean;
  dateKey: string;
  onClose: () => void;
  onFinishedGoTomorrow: () => void;
}

const ALL_REASONS: UnfinishedReason[] = [
  'overestimated',
  'interrupted',
  'too_big',
  'priority_shift',
];

const DECISION_OPTIONS: Array<{ value: ShutdownDecision; label: string }> = [
  { value: 'move_tomorrow', label: '明天' },
  { value: 'to_inbox', label: '收集箱' },
  { value: 'drop', label: '放弃' },
];

export function ShutdownModal({
  open,
  dateKey,
  onClose,
  onFinishedGoTomorrow,
}: ShutdownModalProps) {
  const tasks = usePlanStore((s) => s.tasks);
  const completeShutdown = usePlanStore((s) => s.completeShutdown);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [step, setStep] = useState<1 | 2>(1);
  const [decisions, setDecisions] = useState<Record<string, ShutdownDecision>>({});
  const [reasons, setReasons] = useState<UnfinishedReason[]>([]);
  const [note, setNote] = useState('');

  const dayTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.bucket === 'planned' &&
          t.plannedDate === dateKey &&
          t.status !== 'dropped'
      ),
    [tasks, dateKey]
  );

  const completedTasks = dayTasks.filter((t) => t.status === 'done');
  const unfinishedTasks = dayTasks.filter((t) => t.status === 'todo');
  const coreTasks = dayTasks.filter((t) => t.tier === 'core');
  const coreCompleted = coreTasks.filter((t) => t.status === 'done');

  const plannedMinutes = dayTasks.reduce((s, t) => s + t.estimatedMinutes, 0);
  const completedMinutes = completedTasks.reduce(
    (s, t) => s + t.estimatedMinutes,
    0
  );

  useEffect(() => {
    if (open) {
      setStep(1);
      setDecisions({});
      setReasons([]);
      setNote('');
    }
  }, [open, dateKey]);

  const allDecided = unfinishedTasks.every((t) => Boolean(decisions[t.id]));

  const toggleReason = (reason: UnfinishedReason) => {
    setReasons((prev) =>
      prev.includes(reason)
        ? prev.filter((r) => r !== reason)
        : [...prev, reason]
    );
  };

  const handleSetDecision = (taskId: string, decision: ShutdownDecision) => {
    setDecisions((prev) => ({ ...prev, [taskId]: decision }));
  };

  const handleSubmit = () => {
    completeShutdown({
      date: dateKey,
      decisions,
      reasons,
      note,
    });
    const movedCount = Object.values(decisions).filter(
      (d) => d === 'move_tomorrow'
    ).length;
    pushToast(
      movedCount > 0
        ? `今日收尾完成，${movedCount} 项任务已移入明日并计入预算。`
        : '今日收尾完成，现在轻装规划明天吧！',
      'success'
    );
    onFinishedGoTomorrow();
  };

  const dateShort = dateKey.slice(5).replace('-', '.');
  const weekday = formatFriendlyDate(dateKey).split(' · ')[1] ?? '';

  return (
    <Dialog open={open} onClose={onClose} labelledBy="shutdown-title" width={560}>
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="num text-xs text-ink-3">晚间收尾 · {step}/2</p>
          <h2 id="shutdown-title" className="mt-1 flex items-baseline gap-2">
            <span className="num text-[28px] font-light leading-none text-ink">
              {dateShort}
            </span>
            <span className="text-[13px] text-ink-2">{weekday}</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="关闭收尾弹窗"
          className="btn-icon"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Step 1: Daily Recap */}
      {step === 1 && (
        <div>
          <div className="grid grid-cols-3 divide-x divide-rule border-y border-rule py-4 mt-5">
            <div className="pr-4">
              <p className="text-xs text-ink-3">完成</p>
              <p className="num mt-1 text-[26px] font-light leading-none text-ink">
                {completedTasks.length}
                <span className="text-[13px] text-ink-3">/{dayTasks.length}</span>
              </p>
            </div>
            <div className="px-4">
              <p className="text-xs text-ink-3">核心</p>
              <p className="num mt-1 text-[26px] font-light leading-none text-ink">
                {coreCompleted.length}
                <span className="text-[13px] text-ink-3">/{coreTasks.length}</span>
              </p>
            </div>
            <div className="pl-4">
              <p className="text-xs text-ink-3">时长</p>
              <p className="num mt-1 text-[26px] font-light leading-none text-ink">
                {formatHM(completedMinutes)}
                <span className="text-[13px] text-ink-3">
                  /{formatHM(plannedMinutes)}
                </span>
              </p>
            </div>
          </div>

          {completedTasks.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-xs text-ink-3">已完成</p>
              <ul>
                {completedTasks.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center gap-2.5 py-2 border-b border-rule text-[14px]"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
                    <span className="flex-1 truncate text-ink-2">{t.title}</span>
                    <span className="num text-xs text-ink-3 shrink-0">
                      {formatHM(t.estimatedMinutes)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-xs text-ink-3">
              {unfinishedTasks.length > 0
                ? `还有 ${unfinishedTasks.length} 项未完成，下一步请逐条表决去向。`
                : '今天所有条目都已完成。'}
            </p>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="btn btn-primary shrink-0"
            >
              {unfinishedTasks.length > 0 ? '处理未完成 →' : '写一句复盘 →'}
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Deliberate Triage + Quick Reflection */}
      {step === 2 && (
        <div className="mt-5 space-y-5">
          {unfinishedTasks.length > 0 ? (
            <div>
              <p className="text-xs text-ink-3 mb-1">
                为每条未完成项选择去向（不自动顺延）：
              </p>
              <div className="border-t border-rule">
                {unfinishedTasks.map((task) => {
                  const selected = decisions[task.id];
                  return (
                    <div
                      key={task.id}
                      className="py-3 border-b border-rule"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] text-ink truncate">
                          {task.title}
                        </span>
                        <span className="num text-xs text-ink-3 shrink-0">
                          {formatHM(task.estimatedMinutes)}
                          {task.postponedCount > 0 && ` · 顺延 ${task.postponedCount} 次`}
                        </span>
                      </div>

                      <div className="mt-2 inline-flex rounded-md border border-rule p-0.5">
                        {DECISION_OPTIONS.map((opt) => {
                          const active = selected === opt.value;
                          const activeClass =
                            opt.value === 'drop'
                              ? 'bg-danger text-white'
                              : 'bg-ink text-canvas';
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleSetDecision(task.id, opt.value)}
                              className={`h-7 px-3 text-xs rounded transition-colors cursor-pointer ${
                                active
                                  ? activeClass
                                  : 'text-ink-2 hover:text-ink'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="py-3 border-y border-rule text-[13px] text-accent">
              没有未完成遗留项，今天已全部清零。
            </p>
          )}

          {unfinishedTasks.length > 0 && (
            <div>
              <p className="text-xs text-ink-3 mb-2">未完成原因（可选）</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {ALL_REASONS.map((reason) => {
                  const active = reasons.includes(reason);
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => toggleReason(reason)}
                      className="inline-flex items-center gap-2 text-[13px] text-ink-2 hover:text-ink cursor-pointer"
                    >
                      <span
                        className={`flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors ${
                          active
                            ? 'bg-accent border-accent text-on-accent'
                            : 'border-rule-strong bg-transparent'
                        }`}
                      >
                        {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </span>
                      <span>{UNFINISHED_REASON_LABELS[reason]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="shutdown-note"
              className="block text-xs text-ink-3 mb-1.5"
            >
              一句话复盘（可选）
            </label>
            <input
              id="shutdown-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：下午临时开了会，明天留出 1 小时缓冲。"
              className="field"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn btn-ghost"
            >
              上一步
            </button>

            <button
              type="button"
              disabled={!allDecided}
              onClick={handleSubmit}
              className="btn btn-primary"
            >
              保存并规划明天 →
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
