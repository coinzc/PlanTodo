import {
  Check,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react';
import type { Task } from '@/types/domain';
import { useFocusTimerStore } from '@/hooks/useFocusTimer';
import { formatMinutes, formatSecondsClock } from '@/utils/date';

interface FocusNowCardProps {
  task: Task | null;
  remainingTasks: Task[];
  onSelectTask: (taskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
}

export function FocusNowCard({
  task,
  remainingTasks,
  onSelectTask,
  onCompleteTask,
  onToggleSubtask,
}: FocusNowCardProps) {
  const timerTaskId = useFocusTimerStore((s) => s.taskId);
  const mode = useFocusTimerStore((s) => s.mode);
  const targetSeconds = useFocusTimerStore((s) => s.targetSeconds);
  const elapsedSeconds = useFocusTimerStore((s) => s.elapsedSeconds);
  const running = useFocusTimerStore((s) => s.running);
  const toggleRun = useFocusTimerStore((s) => s.toggleRun);
  const startForTask = useFocusTimerStore((s) => s.startForTask);
  const reset = useFocusTimerStore((s) => s.reset);
  const setMode = useFocusTimerStore((s) => s.setMode);
  const flushRecordedMinutes = useFocusTimerStore((s) => s.flushRecordedMinutes);

  if (!task) {
    return (
      <section
        className="paper-card rounded-2xl p-6 text-center"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <p className="font-editorial text-lg font-medium" style={{ color: 'var(--ink-primary)' }}>
          此刻没有进行中的任务
        </p>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
          {remainingTasks.length > 0
            ? '从下方挑一件事点击「专注」，把注意力锁定在唯一目标上。'
            : '今日清单已经清空，或者可以去「规划明天」安排下一天。'}
        </p>
      </section>
    );
  }

  const isSameTimerTask = timerTaskId === task.id;
  const displaySeconds = isSameTimerTask
    ? mode === 'countdown'
      ? Math.max(0, targetSeconds - elapsedSeconds)
      : elapsedSeconds
    : mode === 'countdown'
      ? Math.min(task.estimatedMinutes, 60) * 60
      : 0;

  const isRunningThisTask = running && isSameTimerTask;

  const handleTogglePlay = () => {
    if (!isSameTimerTask) {
      startForTask(task.id, Math.min(task.estimatedMinutes, 60), mode);
    } else {
      toggleRun(task.id, Math.min(task.estimatedMinutes, 60));
    }
  };

  const handleCompleteNow = () => {
    if (isSameTimerTask) {
      flushRecordedMinutes();
      reset();
    }
    onCompleteTask(task.id);
  };

  return (
    <section
      className="paper-card-lift rounded-2xl p-5 sm:p-6"
      style={{
        borderTop: '3px solid var(--accent-primary)',
      }}
      aria-label="此刻专注"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            <Timer className="h-3.5 w-3.5" />
            此刻专注
          </span>
          {task.tier === 'core' && (
            <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              · 核心必做
            </span>
          )}
        </div>

        {/* Mode Switch */}
        <div
          className="inline-flex rounded-full p-0.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setMode('countdown', Math.min(task.estimatedMinutes, 60))}
            className="rounded-full px-2.5 py-1 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                mode === 'countdown' ? 'var(--bg-surface)' : 'transparent',
              color:
                mode === 'countdown' ? 'var(--ink-primary)' : 'var(--ink-muted)',
            }}
          >
            倒计时
          </button>
          <button
            type="button"
            onClick={() => setMode('countdown', 25)}
            className="rounded-full px-2.5 py-1 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                mode === 'countdown' && targetSeconds === 25 * 60 && isSameTimerTask
                  ? 'var(--bg-surface)'
                  : 'transparent',
              color: 'var(--ink-muted)',
            }}
          >
            番茄 25m
          </button>
          <button
            type="button"
            onClick={() => setMode('stopwatch')}
            className="rounded-full px-2.5 py-1 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                mode === 'stopwatch' ? 'var(--bg-surface)' : 'transparent',
              color:
                mode === 'stopwatch' ? 'var(--ink-primary)' : 'var(--ink-muted)',
            }}
          >
            正计时
          </button>
        </div>
      </div>

      {/* Title & Big Clock */}
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2
            className="font-editorial text-xl sm:text-2xl font-semibold leading-snug"
            style={{ color: 'var(--ink-primary)' }}
          >
            {task.title}
          </h2>
          <p className="font-numeric mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            预估 {formatMinutes(task.estimatedMinutes)}
            {task.actualMinutes > 0 && ` · 已累计专注 ${formatMinutes(task.actualMinutes)}`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className="font-numeric text-3xl sm:text-4xl font-semibold tracking-tight"
            style={{
              color: isRunningThisTask
                ? 'var(--accent-primary)'
                : 'var(--ink-primary)',
            }}
          >
            {formatSecondsClock(displaySeconds)}
          </div>
        </div>
      </div>

      {/* Inline Subtasks for the Focused Task */}
      {task.subtasks.length > 0 && (
        <div
          className="mt-4 rounded-xl border p-3"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="mb-2 text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
            执行步骤（{task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}）
          </p>
          <div className="space-y-1.5">
            {task.subtasks.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onToggleSubtask(task.id, sub.id)}
                className="flex w-full items-center gap-2 text-left text-xs cursor-pointer"
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                  style={{
                    backgroundColor: sub.done ? 'var(--accent-primary)' : 'transparent',
                    borderColor: sub.done
                      ? 'var(--accent-primary)'
                      : 'var(--border-strong)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
                <span
                  className={sub.done ? 'line-through' : ''}
                  style={{
                    color: sub.done ? 'var(--ink-muted)' : 'var(--ink-primary)',
                  }}
                >
                  {sub.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-92"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            {isRunningThisTask ? (
              <>
                <Pause className="h-4 w-4" />
                暂停专注
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                {isSameTimerTask && elapsedSeconds > 0 ? '继续专注' : '开始专注'}
              </>
            )}
          </button>

          {isSameTimerTask && elapsedSeconds > 0 && (
            <button
              type="button"
              onClick={reset}
              aria-label="重置计时"
              className="rounded-xl border p-2.5 transition-colors cursor-pointer"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {remainingTasks.length > 1 && (
            <select
              aria-label="切换专注任务"
              value={task.id}
              onChange={(e) => onSelectTask(e.target.value)}
              className="max-w-[180px] truncate rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              {remainingTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tier === 'core' ? '★ ' : ''}
                  {t.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleCompleteNow}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--signal-ok-soft)',
              borderColor: 'var(--signal-ok)',
              color: 'var(--signal-ok)',
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            完成此项
          </button>
        </div>
      </div>
    </section>
  );
}
