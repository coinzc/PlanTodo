import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Star,
} from 'lucide-react';
import type { Task } from '@/types/domain';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';
import { formatHM, formatSecondsClock } from '@/utils/date';
import { StatusChip } from '@/components/shared/StatusChip';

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
  const preset = useFocusTimerStore((s) => s.preset);
  const phase = useFocusTimerStore((s) => s.phase);
  const targetSeconds = useFocusTimerStore((s) => s.targetSeconds);
  const elapsedSeconds = useFocusTimerStore((s) => s.elapsedSeconds);
  const running = useFocusTimerStore((s) => s.running);
  const toggleRun = useFocusTimerStore((s) => s.toggleRun);
  const startForTask = useFocusTimerStore((s) => s.startForTask);
  const reset = useFocusTimerStore((s) => s.reset);
  const selectPreset = useFocusTimerStore((s) => s.selectPreset);
  const extendMinutes = useFocusTimerStore((s) => s.extendMinutes);
  const startBreak = useFocusTimerStore((s) => s.startBreak);
  const skipBreak = useFocusTimerStore((s) => s.skipBreak);
  const flushRecordedMinutes = useFocusTimerStore((s) => s.flushRecordedMinutes);

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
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

  const isBreakPhase = phase === 'break';

  if (!task && !isBreakPhase) {
    return (
      <section className="card mt-6 px-6 py-5" aria-label="此刻专注">
        <p className="text-body-sm text-ink-3">
          {remainingTasks.length > 0
            ? '从下方挑一条任务点击专注，把注意力锁定在当前这一件事。'
            : '今日条目已全部清空，可以休息或前往规划明天。'}
        </p>
      </section>
    );
  }

  if (isBreakPhase) {
    const breakRemaining = Math.max(0, targetSeconds - elapsedSeconds);
    return (
      <section
        data-testid="focus-break-card"
        className="card mt-6 px-6 py-5 border border-accent/30 bg-accent-tint/25"
        aria-label="短暂休息中"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coffee className="h-3.5 w-3.5 text-accent" />
            <span className="text-caption font-medium text-accent">番茄休息</span>
            <StatusChip tone="accent">不计入任务工时</StatusChip>
          </div>
          <button
            type="button"
            onClick={skipBreak}
            className="btn btn-ghost text-ink-2 h-7 px-2.5 text-caption"
          >
            <SkipForward className="h-3.5 w-3.5" />
            跳过休息
          </button>
        </div>

        <div className="mt-3.5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-h2 font-semibold text-ink">
              短暂休息 · 放松眼睛与肩颈
            </h2>
            {task && (
              <p className="mt-1 text-caption text-ink-3 truncate">
                下一项：{task.title}
              </p>
            )}
          </div>
          <div className="num text-hero font-light tracking-[-0.02em] shrink-0 text-accent">
            {formatSecondsClock(breakRemaining)}
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleRun()}
            className="btn btn-primary"
          >
            {running ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                暂停休息
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                继续休息
              </>
            )}
          </button>
          <button
            type="button"
            onClick={skipBreak}
            className="btn btn-ghost text-ink-2"
          >
            回到专注
          </button>
        </div>
      </section>
    );
  }

  if (!task) return null;

  const remainingEstMinutes = getRemainingEstimateMinutes(task);
  const isSameTimerTask = timerTaskId === task.id;
  const isRingingThisTask = phase === 'ringing' && isSameTimerTask;
  const isPomodoroSelected = preset === 'pomodoro';
  const isCountdownSelected = preset === 'remaining';
  const isStopwatchSelected = preset === 'stopwatch';

  const displaySeconds = isSameTimerTask
    ? mode === 'countdown'
      ? Math.max(0, targetSeconds - elapsedSeconds)
      : elapsedSeconds
    : isStopwatchSelected
      ? 0
      : isPomodoroSelected
        ? 25 * 60
        : remainingEstMinutes * 60;

  const isRunningThisTask = running && isSameTimerTask;
  const isLastFiveMinutes =
    isRunningThisTask &&
    mode === 'countdown' &&
    displaySeconds > 0 &&
    displaySeconds <= 5 * 60;

  const handleTogglePlay = () => {
    const startMinutes = isPomodoroSelected ? 25 : remainingEstMinutes;
    const targetMode = isStopwatchSelected ? 'stopwatch' : 'countdown';
    if (!isSameTimerTask) {
      startForTask(task.id, startMinutes, targetMode, preset);
    } else {
      toggleRun(task.id, startMinutes);
    }
  };

  const handleCompleteNow = () => {
    if (isSameTimerTask) {
      flushRecordedMinutes();
      reset();
    }
    onCompleteTask(task.id);
  };

  const clockColorClass =
    isRingingThisTask || isLastFiveMinutes
      ? 'text-amber'
      : isRunningThisTask
        ? 'text-accent'
        : 'text-ink';

  if (collapsed) {
    return (
      <section
        className="card mt-5 px-4 py-3 flex items-center justify-between gap-3"
        aria-label="此刻专注（已折叠）"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="text-caption font-medium text-ink-3 shrink-0">此刻</span>
          {task.tier === 'core' && <StatusChip tone="accent">核心</StatusChip>}
          <span className="truncate text-body-sm font-medium text-ink">{task.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`num text-title font-medium ${clockColorClass}`}>
            {formatSecondsClock(displaySeconds)}
          </span>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isRunningThisTask ? '暂停专注' : '开始专注'}
            className="btn btn-primary h-7 px-2.5 text-caption"
          >
            {isRunningThisTask ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="展开专注卡片"
            aria-label="展开专注卡片"
            className="btn-icon h-7 w-7"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="card mt-6 px-6 py-5"
      aria-label="此刻专注"
    >
      {/* Top Row: Label & Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-caption font-medium text-ink-3">此刻专注</span>
          {task.tier === 'core' && <StatusChip tone="accent">核心</StatusChip>}
          {isRingingThisTask ? (
            <StatusChip tone="amber">本轮到点</StatusChip>
          ) : (
            isLastFiveMinutes && <StatusChip tone="amber">最后 5 分钟</StatusChip>
          )}
        </div>

        <div className="flex items-center gap-3 text-caption">
          <button
            type="button"
            onClick={() => selectPreset('remaining', task.id, remainingEstMinutes)}
            className={`pb-0.5 transition-colors cursor-pointer ${
              isCountdownSelected
                ? 'text-ink font-medium border-b border-ink'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            剩余倒计时
          </button>
          <button
            type="button"
            onClick={() => selectPreset('pomodoro', task.id, remainingEstMinutes)}
            className={`pb-0.5 transition-colors cursor-pointer ${
              isPomodoroSelected
                ? 'text-ink font-medium border-b border-ink'
                : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            番茄 25m
          </button>
          <button
            type="button"
            onClick={() => selectPreset('stopwatch', task.id, remainingEstMinutes)}
            className={`pb-0.5 transition-colors cursor-pointer ${
              isStopwatchSelected
                ? 'text-ink font-medium border-b border-ink'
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
              className="btn-icon h-7 w-7 ml-0.5"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="折叠为紧凑条"
            aria-label="折叠专注卡片"
            className="btn-icon h-7 w-7"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Middle Row: Title & 44px Soft Tabular Clock */}
      <div className="mt-3.5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-h2 font-semibold text-ink">
            {task.title}
          </h2>
          <p className="num mt-1 text-caption text-ink-3">
            预估 {formatHM(task.estimatedMinutes)}
            {task.actualMinutes > 0 && ` · 已投入 ${formatHM(task.actualMinutes)}`}
          </p>
        </div>

        <div
          className={`num text-hero font-light tracking-[-0.02em] shrink-0 transition-colors ${clockColorClass}`}
        >
          {formatSecondsClock(displaySeconds)}
        </div>
      </div>

      {/* Subtasks (flat, calm spacing) */}
      {task.subtasks.length > 0 && (
        <div className="mt-4 grid gap-2 pt-3.5 border-t border-rule/60">
          {task.subtasks.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onToggleSubtask(task.id, sub.id)}
              className="flex items-center gap-2.5 text-left text-body-sm cursor-pointer"
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                  sub.done
                    ? 'bg-accent border-accent text-on-accent'
                    : 'border-rule-strong bg-transparent hover:border-accent'
                }`}
              >
                {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
              <span
                className={
                  sub.done
                    ? 'line-through decoration-rule-strong text-ink-3'
                    : 'text-ink-2'
                }
              >
                {sub.title}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Ringing Completion Micro-Loop Banner */}
      {isRingingThisTask && (
        <div
          data-testid="focus-ringing-bar"
          className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-[var(--radius-ctl)] bg-amber-tint px-3.5 py-2.5 text-caption"
        >
          <span className="text-amber font-medium">
            本轮计时已到点，继续推进还是短暂休息？
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => extendMinutes(5, task.id)}
              className="btn bg-surface text-ink hover:bg-canvas h-7 px-2.5 text-caption shadow-card num"
            >
              <Plus className="h-3 w-3" />
              5m 续钟
            </button>
            <button
              type="button"
              onClick={() => extendMinutes(15, task.id)}
              className="btn bg-surface text-ink hover:bg-canvas h-7 px-2.5 text-caption shadow-card num"
            >
              <Plus className="h-3 w-3" />
              15m
            </button>
            <button
              type="button"
              onClick={() => startBreak(5)}
              className="btn bg-surface text-accent hover:bg-canvas h-7 px-2.5 text-caption shadow-card"
            >
              <Coffee className="h-3 w-3" />
              休息 5m
            </button>
            <button
              type="button"
              onClick={handleCompleteNow}
              className="btn btn-primary h-7 px-2.5 text-caption"
            >
              <Check className="h-3 w-3" />
              完成此项
            </button>
          </div>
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
          {/* Custom Task Switcher */}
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
                  className="popover absolute right-0 bottom-full mb-1.5 z-30 w-72 py-1"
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
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body-sm transition-colors cursor-pointer ${
                          active
                            ? 'bg-sunken text-ink font-medium'
                            : 'text-ink-2 hover:bg-sunken hover:text-ink'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 shrink-0 ${
                            t.tier === 'core'
                              ? 'fill-current text-accent'
                              : 'text-transparent'
                          }`}
                        />
                        <span className="flex-1 truncate">{t.title}</span>
                        <span className="num text-caption text-ink-3 shrink-0">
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
            className="btn btn-ghost text-accent hover:bg-accent-tint"
          >
            <Check className="h-3.5 w-3.5" />
            完成
          </button>
        </div>
      </div>
    </section>
  );
}
