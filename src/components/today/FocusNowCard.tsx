import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Maximize2, Pause, Play, RotateCcw, Star } from 'lucide-react';
import type { Task } from '@/types/domain';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';
import { formatHM, formatSecondsClock } from '@/utils/date';

interface FocusNowCardProps {
  task: Task | null;
  remainingTasks: Task[];
  onSelectTask: (taskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onOpenClockFocus?: () => void;
}

export function FocusNowCard({
  task,
  remainingTasks,
  onSelectTask,
  onCompleteTask,
  onToggleSubtask,
  onOpenClockFocus,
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

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [switcherOpen]);

  if (!task) {
    return (
      <section className="mt-6 rounded-lg bg-sunken px-6 py-5" aria-label="此刻专注">
        <p className="text-[13px] text-ink-3">
          {remainingTasks.length > 0
            ? '从下方挑一条任务点击专注，把注意力锁定在当前这一件事。'
            : '今日条目已全部清空，可以休息或前往规划明天。'}
        </p>
      </section>
    );
  }

  const remainingEstMinutes = getRemainingEstimateMinutes(task);
  const isSameTimerTask = timerTaskId === task.id;
  const displaySeconds = isSameTimerTask
    ? mode === 'countdown'
      ? Math.max(0, targetSeconds - elapsedSeconds)
      : elapsedSeconds
    : mode === 'countdown'
      ? remainingEstMinutes * 60
      : 0;

  const isRunningThisTask = running && isSameTimerTask;
  const isPomodoroSelected =
    mode === 'countdown' && targetSeconds === 25 * 60 && remainingEstMinutes !== 25;
  const isCountdownSelected = mode === 'countdown' && !isPomodoroSelected;

  const handleTogglePlay = () => {
    if (!isSameTimerTask) {
      startForTask(task.id, remainingEstMinutes, mode);
    } else {
      toggleRun(task.id, remainingEstMinutes);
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
      className="mt-6 rounded-lg bg-sunken px-6 py-5"
      aria-label="此刻专注"
    >
      {/* Top Row: Label & Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-ink-3">
          此刻{task.tier === 'core' ? ' · 核心' : ''}
        </span>

        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => setMode('countdown', remainingEstMinutes)}
            className={`pb-0.5 transition-colors cursor-pointer ${
              isCountdownSelected
                ? 'text-ink border-b border-ink'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            剩余倒计时
          </button>
          <button
            type="button"
            onClick={() => setMode('countdown', 25)}
            className={`pb-0.5 transition-colors cursor-pointer ${
              isPomodoroSelected
                ? 'text-ink border-b border-ink'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            番茄 25m
          </button>
          <button
            type="button"
            onClick={() => setMode('stopwatch')}
            className={`pb-0.5 transition-colors cursor-pointer ${
              mode === 'stopwatch'
                ? 'text-ink border-b border-ink'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            正计时
          </button>
          {onOpenClockFocus && (
            <button
              type="button"
              onClick={onOpenClockFocus}
              title="在全屏时钟中专注 (C)"
              aria-label="在全屏时钟中专注"
              className="btn-icon h-6 w-6 ml-1"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Middle Row: Title & 44px Soft Tabular Clock */}
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] font-semibold leading-snug text-ink">
            {task.title}
          </h2>
          <p className="num mt-1 text-xs text-ink-3">
            预估 {formatHM(task.estimatedMinutes)}
            {task.actualMinutes > 0 && ` · 已投入 ${formatHM(task.actualMinutes)}`}
          </p>
        </div>

        <div
          className={`num text-[44px] font-light leading-none tracking-[-0.02em] shrink-0 ${
            isRunningThisTask ? 'text-accent' : 'text-ink'
          }`}
        >
          {formatSecondsClock(displaySeconds)}
        </div>
      </div>

      {/* Subtasks (flat, no nested box) */}
      {task.subtasks.length > 0 && (
        <div className="mt-4 grid gap-1.5">
          {task.subtasks.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onToggleSubtask(task.id, sub.id)}
              className="flex items-center gap-2 text-left text-[13px] cursor-pointer"
            >
              <span
                className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                  sub.done
                    ? 'bg-accent border-accent text-on-accent'
                    : 'border-rule-strong bg-transparent'
                }`}
              >
                {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
              <span
                className={sub.done ? 'line-through text-ink-3' : 'text-ink-2'}
              >
                {sub.title}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Action Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="btn btn-primary"
          >
            {isRunningThisTask ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                暂停专注
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                {isSameTimerTask && elapsedSeconds > 0 ? '继续专注' : '开始专注'}
              </>
            )}
          </button>

          {isSameTimerTask && elapsedSeconds > 0 && (
            <button
              type="button"
              onClick={reset}
              title="重置计时"
              aria-label="重置计时"
              className="btn-icon"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Custom Ledger Task Switcher */}
          {remainingTasks.length > 1 && (
            <div ref={switcherRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={switcherOpen}
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="btn btn-ghost text-ink-2"
              >
                <span>切换任务</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-ink-3 transition-transform ${
                    switcherOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {switcherOpen && (
                <div
                  role="listbox"
                  aria-label="切换专注任务"
                  className="absolute right-0 bottom-full mb-1.5 z-30 w-72 rounded-lg border border-rule bg-canvas py-1 shadow-lg"
                >
                  {remainingTasks.map((t) => {
                    const active = t.id === task.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          onSelectTask(t.id);
                          setSwitcherOpen(false);
                        }}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-sunken text-ink font-medium'
                            : 'text-ink-2 hover:bg-sunken hover:text-ink'
                        }`}
                      >
                        <Star
                          className={`h-3 w-3 shrink-0 ${
                            t.tier === 'core'
                              ? 'fill-current text-accent'
                              : 'text-transparent'
                          }`}
                        />
                        <span className="flex-1 truncate">{t.title}</span>
                        <span className="num text-xs text-ink-3 shrink-0">
                          {formatHM(t.estimatedMinutes)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleCompleteNow}
            className="btn btn-ghost"
          >
            <Check className="h-3.5 w-3.5" />
            完成
          </button>
        </div>
      </div>
    </section>
  );
}
