import {
  Check,
  Coffee,
  Maximize2,
  Pause,
  Play,
  Plus,
  SkipForward,
} from 'lucide-react';
import type { Task } from '@/types/domain';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';
import { formatSecondsClock } from '@/utils/date';

interface MiniFocusBarProps {
  task: Task | null;
  remainingTasks?: Task[];
  onSelectTask?: (taskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onExitMini: () => void;
}

export function MiniFocusBar({
  task,
  remainingTasks = [],
  onSelectTask,
  onCompleteTask,
  onExitMini,
}: MiniFocusBarProps) {
  const timerTaskId = useFocusTimerStore((s) => s.taskId);
  const mode = useFocusTimerStore((s) => s.mode);
  const preset = useFocusTimerStore((s) => s.preset);
  const phase = useFocusTimerStore((s) => s.phase);
  const targetSeconds = useFocusTimerStore((s) => s.targetSeconds);
  const elapsedSeconds = useFocusTimerStore((s) => s.elapsedSeconds);
  const running = useFocusTimerStore((s) => s.running);
  const toggleRun = useFocusTimerStore((s) => s.toggleRun);
  const startForTask = useFocusTimerStore((s) => s.startForTask);
  const extendMinutes = useFocusTimerStore((s) => s.extendMinutes);
  const startBreak = useFocusTimerStore((s) => s.startBreak);
  const skipBreak = useFocusTimerStore((s) => s.skipBreak);

  const isBreakPhase = phase === 'break';
  const isSameTimerTask = Boolean(task && timerTaskId === task.id);
  const isRingingThisTask = phase === 'ringing' && isSameTimerTask;
  const defaultMin = task
    ? preset === 'pomodoro'
      ? 25
      : getRemainingEstimateMinutes(task)
    : 25;
  const displaySeconds = isBreakPhase
    ? Math.max(0, targetSeconds - elapsedSeconds)
    : isSameTimerTask
      ? mode === 'countdown'
        ? Math.max(0, targetSeconds - elapsedSeconds)
        : elapsedSeconds
      : mode === 'countdown'
        ? defaultMin * 60
        : 0;
  const isRunningThisTask = running && (isBreakPhase || isSameTimerTask);
  const isLastFiveMinutes =
    !isBreakPhase &&
    isRunningThisTask &&
    mode === 'countdown' &&
    displaySeconds > 0 &&
    displaySeconds <= 5 * 60;

  const nextSubtask = task?.subtasks.find((s) => !s.done) ?? null;

  const handleTogglePlay = () => {
    if (isBreakPhase) {
      toggleRun();
      return;
    }
    if (!task) return;
    if (!isSameTimerTask) {
      startForTask(task.id, defaultMin, mode, preset);
    } else {
      toggleRun(task.id, defaultMin);
    }
  };

  const handleCycleNextTask = () => {
    if (!task || !onSelectTask || remainingTasks.length <= 1) return;
    const idx = remainingTasks.findIndex((t) => t.id === task.id);
    const next = remainingTasks[(idx + 1) % remainingTasks.length];
    if (next) onSelectTask(next.id);
  };

  return (
    <div className="drag-region flex h-screen w-screen flex-col justify-between bg-canvas text-ink px-3.5 pb-2.5 pt-1.5 select-none">
      {/* Top Drag Strip (leaves room on right for Windows overlay buttons) */}
      <div className="flex items-center justify-between pr-24 h-6 gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-3.5 w-3.5 rounded-[3px] shrink-0"
          />
          <span
            className={`text-caption font-medium truncate ${
              isBreakPhase
                ? 'text-accent'
                : isRingingThisTask
                  ? 'text-amber'
                  : 'text-ink-3'
            }`}
          >
            {isBreakPhase
              ? '番茄休息中'
              : isRingingThisTask
                ? '本轮已到点'
                : nextSubtask
                  ? `↳ ${nextSubtask.title}`
                  : '此刻专注'}
          </span>
        </div>

        <div className="no-drag flex items-center gap-0.5 shrink-0">
          {!isBreakPhase && remainingTasks.length > 1 && onSelectTask && (
            <button
              type="button"
              onClick={handleCycleNextTask}
              title="切换下一项待办"
              aria-label="切换下一项待办"
              className="btn-icon h-6 w-6"
            >
              <SkipForward className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onExitMini}
            title="展开完整账本"
            aria-label="展开完整账本"
            className="btn-icon h-6 w-6"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main Compact Focus Strip */}
      {isBreakPhase ? (
        <div className="flex items-center justify-between gap-2.5">
          <p className="truncate text-body-sm font-medium text-accent flex-1 min-w-0">
            短暂休息 · 放松片刻
          </p>
          <span className="num text-h2 font-light leading-none shrink-0 text-accent">
            {formatSecondsClock(displaySeconds)}
          </span>
          <div className="no-drag flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              title={running ? '暂停休息' : '继续休息'}
              aria-label={running ? '暂停休息' : '继续休息'}
              className="btn btn-primary h-7 w-7 px-0"
            >
              {running ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={skipBreak}
              title="跳过休息"
              aria-label="跳过休息"
              className="btn-icon h-7 w-7 text-ink-2 hover:text-ink"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : task ? (
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-body-sm font-medium text-ink flex-1 min-w-0">
            {task.title}
          </p>

          <span
            className={`num text-h2 font-light leading-none shrink-0 ${
              isRingingThisTask || isLastFiveMinutes
                ? 'text-amber'
                : isRunningThisTask
                  ? 'text-accent'
                  : 'text-ink'
            }`}
          >
            {formatSecondsClock(displaySeconds)}
          </span>

          <div className="no-drag flex items-center gap-1 shrink-0">
            {isRingingThisTask ? (
              <>
                <button
                  type="button"
                  onClick={() => extendMinutes(5, task.id)}
                  title="续钟 5 分钟"
                  aria-label="续钟 5 分钟"
                  className="btn bg-amber-tint text-amber hover:bg-amber-bar hover:text-white h-7 px-1.5 text-[11px] font-medium num"
                >
                  <Plus className="h-3 w-3" />
                  5m
                </button>
                <button
                  type="button"
                  onClick={() => startBreak(5)}
                  title="休息 5 分钟"
                  aria-label="休息 5 分钟"
                  className="btn-icon h-7 w-7 text-accent hover:bg-accent-tint"
                >
                  <Coffee className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleTogglePlay}
                title={isRunningThisTask ? '暂停专注' : '开始专注'}
                aria-label={isRunningThisTask ? '暂停专注' : '开始专注'}
                className="btn btn-primary h-7 w-7 px-0"
              >
                {isRunningThisTask ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onCompleteTask(task.id)}
              title="完成此项"
              aria-label="完成此项"
              className="btn-icon h-7 w-7 text-accent hover:bg-accent-tint"
            >
              <Check className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption text-ink-3 truncate">今日条目已全部清空</p>
          <button
            type="button"
            onClick={onExitMini}
            className="no-drag btn btn-ghost h-7 px-2 text-caption"
          >
            展开
          </button>
        </div>
      )}
    </div>
  );
}
