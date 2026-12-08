import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarArrowUp,
  CheckCircle2,
  Inbox,
  Sunset,
  Trash2,
  X,
} from 'lucide-react';
import {
  UNFINISHED_REASON_LABELS,
  type ShutdownDecision,
  type UnfinishedReason,
} from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatFriendlyDate, formatMinutes } from '@/utils/date';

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

  if (!open) return null;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      style={{
        backgroundColor: 'rgba(18, 22, 19, 0.5)',
        backdropFilter: 'blur(4px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shutdown-title"
    >
      <div className="paper-card-lift my-auto w-full max-w-2xl rounded-3xl p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Sunset className="h-3.5 w-3.5" />
              晚间收尾 · 步骤 {step} / 2
            </span>
            <h2
              id="shutdown-title"
              className="font-editorial mt-2 text-2xl font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              {formatFriendlyDate(dateKey)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭收尾弹窗"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step 1: Daily Recap */}
        {step === 1 && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-3 gap-3">
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  计划完成
                </p>
                <p
                  className="font-numeric mt-1 text-2xl font-semibold"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {completedTasks.length}
                  <span className="text-sm font-normal" style={{ color: 'var(--ink-muted)' }}>
                    /{dayTasks.length}
                  </span>
                </p>
              </div>

              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  核心必做达成
                </p>
                <p
                  className="font-numeric mt-1 text-2xl font-semibold"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {coreCompleted.length}
                  <span className="text-sm font-normal" style={{ color: 'var(--ink-muted)' }}>
                    /{coreTasks.length}
                  </span>
                </p>
              </div>

              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  完成时长 / 计划
                </p>
                <p
                  className="font-numeric mt-1 text-lg sm:text-xl font-semibold"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {formatMinutes(completedMinutes)}
                  <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
                    {' '}
                    / {formatMinutes(plannedMinutes)}
                  </span>
                </p>
              </div>
            </div>

            {completedTasks.length > 0 && (
              <div>
                <p
                  className="mb-2 text-xs font-medium"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  今天已经完成的事
                </p>
                <ul className="space-y-1.5">
                  {completedTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center gap-2 text-sm"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      <CheckCircle2
                        className="h-4 w-4 shrink-0"
                        style={{ color: 'var(--signal-ok)' }}
                      />
                      <span className="flex-1 truncate">{t.title}</span>
                      <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {formatMinutes(t.estimatedMinutes)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {unfinishedTasks.length > 0
                  ? `还有 ${unfinishedTasks.length} 项未完成，下一步请逐条决定它们的去向。`
                  : '今天所有计划均已完成，做得非常棒！'}
              </p>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-ink)',
                }}
              >
                {unfinishedTasks.length > 0 ? '处理未完成项' : '写一句复盘'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Deliberate Triage + Quick Reflection */}
        {step === 2 && (
          <div className="mt-6 space-y-6">
            {unfinishedTasks.length > 0 ? (
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  不自动顺延，主动为每条未完成任务做选择（必选）：
                </p>
                <div className="mt-3 space-y-2.5">
                  {unfinishedTasks.map((task) => {
                    const selected = decisions[task.id];
                    return (
                      <div
                        key={task.id}
                        className="rounded-2xl border p-3.5"
                        style={{
                          backgroundColor: 'var(--bg-surface-subtle)',
                          borderColor: selected
                            ? 'var(--accent-primary)'
                            : 'var(--border-hairline)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-sm font-medium"
                            style={{ color: 'var(--ink-primary)' }}
                          >
                            {task.title}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5 text-xs">
                            <span className="font-numeric" style={{ color: 'var(--ink-muted)' }}>
                              {formatMinutes(task.estimatedMinutes)}
                            </span>
                            {task.postponedCount > 0 && (
                              <span
                                className="rounded px-1.5 py-0.5 text-[11px]"
                                style={{
                                  backgroundColor: 'var(--signal-warn-soft)',
                                  color: 'var(--signal-warn)',
                                }}
                              >
                                已顺延 {task.postponedCount} 次
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetDecision(task.id, 'move_tomorrow')}
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor:
                                selected === 'move_tomorrow'
                                  ? 'var(--accent-primary)'
                                  : 'var(--bg-surface)',
                              borderColor:
                                selected === 'move_tomorrow'
                                  ? 'var(--accent-primary)'
                                  : 'var(--border-hairline)',
                              color:
                                selected === 'move_tomorrow'
                                  ? 'var(--accent-ink)'
                                  : 'var(--ink-secondary)',
                            }}
                          >
                            <CalendarArrowUp className="h-3.5 w-3.5" />
                            移入明天
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetDecision(task.id, 'to_inbox')}
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor:
                                selected === 'to_inbox'
                                  ? 'var(--accent-soft)'
                                  : 'var(--bg-surface)',
                              borderColor:
                                selected === 'to_inbox'
                                  ? 'var(--accent-primary)'
                                  : 'var(--border-hairline)',
                              color:
                                selected === 'to_inbox'
                                  ? 'var(--accent-primary)'
                                  : 'var(--ink-secondary)',
                            }}
                          >
                            <Inbox className="h-3.5 w-3.5" />
                            退回收集箱
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetDecision(task.id, 'drop')}
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor:
                                selected === 'drop'
                                  ? 'var(--signal-danger-soft)'
                                  : 'var(--bg-surface)',
                              borderColor:
                                selected === 'drop'
                                  ? 'var(--signal-danger)'
                                  : 'var(--border-hairline)',
                              color:
                                selected === 'drop'
                                  ? 'var(--signal-danger)'
                                  : 'var(--ink-muted)',
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            果断放弃
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className="rounded-2xl p-4 text-sm"
                style={{
                  backgroundColor: 'var(--signal-ok-soft)',
                  color: 'var(--signal-ok)',
                }}
              >
                没有未完成遗留项，今天彻底清零！
              </div>
            )}

            {/* Quick Unfinished Reason Tags */}
            {unfinishedTasks.length > 0 && (
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  今天没全做完的主要原因？（可选，用于帮你越估越准）
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ALL_REASONS.map((reason) => {
                    const active = reasons.includes(reason);
                    return (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => toggleReason(reason)}
                        className="rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                          borderColor: active
                            ? 'var(--accent-primary)'
                            : 'var(--border-hairline)',
                          color: active
                            ? 'var(--accent-primary)'
                            : 'var(--ink-secondary)',
                        }}
                      >
                        {UNFINISHED_REASON_LABELS[reason]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 1-Line Reflection Note */}
            <div>
              <label
                htmlFor="shutdown-note"
                className="block text-xs font-medium"
                style={{ color: 'var(--ink-secondary)' }}
              >
                一句话总结（可选）
              </label>
              <input
                id="shutdown-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：下午临时开了会，明天留出 1 小时缓冲。"
                className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl px-4 py-2 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  color: 'var(--ink-secondary)',
                }}
              >
                返回上一步
              </button>

              <button
                type="button"
                disabled={!allDecided}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-medium transition-opacity cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-ink)',
                }}
              >
                保存收尾并规划明天
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
