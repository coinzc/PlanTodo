import { Check, Maximize2, Pause, Play } from 'lucide-react';
import type { Task } from '@/types/domain';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';
import { formatSecondsClock } from '@/utils/date';

interface MiniFocusBarProps {
  task: Task | null;
  onCompleteTask: (taskId: string) => void;
  onExitMini: () => void;
}

export function MiniFocusBar({
  task,
  onCompleteTask,
  onExitMini,
}: MiniFocusBarProps) {
  const timerTaskId = useFocusTimerStore((s) => s.taskId);
  const mode = useFocusTimerStore((s) => s.mode);
  const targetSeconds = useFocusTimerStore((s) => s.targetSeconds);
  const elapsedSeconds = useFocusTimerStore((s) => s.elapsedSeconds);
  const running = useFocusTimerStore((s) => s.running);
  const toggleRun = useFocusTimerStore((s) => s.toggleRun);
  const startForTask = useFocusTimerStore((s) => s.startForTask);

  const isSameTimerTask = Boolean(task && timerTaskId === task.id);
  const defaultMin = task ? getRemainingEstimateMinutes(task) : 25;
  const displaySeconds = isSameTimerTask
    ? mode === 'countdown'
      ? Math.max(0, targetSeconds - elapsedSeconds)
      : elapsedSeconds
    : mode === 'countdown'
      ? defaultMin * 60
      : 0;
  const isRunningThisTask = running && isSameTimerTask;
  const isLastFiveMinutes =
    isRunningThisTask &&
    mode === 'countdown' &&
    displaySeconds > 0 &&
    displaySeconds <= 5 * 60;

  const handleTogglePlay = () => {
    if (!task) return;
    if (!isSameTimerTask) {
      startForTask(task.id, defaultMin, mode);
    } else {
      toggleRun(task.id, defaultMin);
    }
  };

  return (
    <div className="drag-region flex h-screen w-screen flex-col justify-between bg-canvas text-ink px-3.5 pb-2.5 pt-1.5 select-none">
      {/* Top Drag Strip (leaves room on right for Windows overlay buttons) */}
      <div className="flex items-center justify-between pr-24 h-6">
        <div className="flex items-center gap-1.5 min-w-0">
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-3.5 w-3.5 rounded-[3px] shrink-0"
          />
          <span className="text-caption font-medium text-ink-3 truncate">
            此刻专注
          </span>
        </div>

        <button
          type="button"
          onClick={onExitMini}
          title="展开完整账本"
          aria-label="展开完整账本"
          className="no-drag btn-icon h-6 w-6"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>

      {/* Main Compact Focus Strip */}
      {task ? (
        <div className="flex items-center justify-between gap-2.5">
          <p className="truncate text-body-sm font-medium text-ink flex-1 min-w-0">
            {task.title}
          </p>

          <span
            className={`num text-h2 font-light leading-none shrink-0 ${
              isLastFiveMinutes
                ? 'text-amber'
                : isRunningThisTask
                  ? 'text-accent'
                  : 'text-ink'
            }`}
          >
            {formatSecondsClock(displaySeconds)}
          </span>

          <div className="no-drag flex items-center gap-1 shrink-0">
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
