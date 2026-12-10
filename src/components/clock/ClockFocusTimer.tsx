import { useCallback, useEffect, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import type { Task } from '@/types/domain';
import type { ClockThemePalette } from '@/components/clock/clockThemes';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';
import { formatHM, formatSecondsClock } from '@/utils/date';

interface ClockFocusTimerProps {
  theme: ClockThemePalette;
  activeTask: Task | null;
  soundEnabled: boolean;
  onCompleteTask: (taskId: string) => void;
}

function playFreeTimerChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    // Ignore audio restrictions
  }
}

export function ClockFocusTimer({
  theme,
  activeTask,
  soundEnabled,
  onCompleteTask,
}: ClockFocusTimerProps) {
  const [subMode, setSubMode] = useState<'task' | 'custom'>(
    activeTask ? 'task' : 'custom'
  );

  // Linked PlanTodo focus timer store
  const timerTaskId = useFocusTimerStore((s) => s.taskId);
  const timerMode = useFocusTimerStore((s) => s.mode);
  const targetSeconds = useFocusTimerStore((s) => s.targetSeconds);
  const elapsedSeconds = useFocusTimerStore((s) => s.elapsedSeconds);
  const running = useFocusTimerStore((s) => s.running);
  const toggleRun = useFocusTimerStore((s) => s.toggleRun);
  const startForTask = useFocusTimerStore((s) => s.startForTask);
  const resetFocus = useFocusTimerStore((s) => s.reset);
  const flushRecordedMinutes = useFocusTimerStore((s) => s.flushRecordedMinutes);

  // Free countdown state (default 00:05:00)
  const [hoursInput, setHoursInput] = useState(0);
  const [minsInput, setMinsInput] = useState(5);
  const [secsInput, setSecsInput] = useState(0);
  const [freeTotalSec, setFreeTotalSec] = useState(5 * 60);
  const [freeElapsedBeforeSec, setFreeElapsedBeforeSec] = useState(0);
  const [freeRunning, setFreeRunning] = useState(false);
  const [freeStartedAt, setFreeStartedAt] = useState<number | null>(null);
  const [freeTickNow, setFreeTickNow] = useState(() => Date.now());

  const effectiveSubMode = subMode === 'task' && activeTask ? 'task' : 'custom';

  const freeElapsedSec =
    freeElapsedBeforeSec +
    (freeRunning && freeStartedAt
      ? Math.max(0, Math.floor((freeTickNow - freeStartedAt) / 1000))
      : 0);
  const freeRemainingSec = Math.max(0, freeTotalSec - freeElapsedSec);

  useEffect(() => {
    if (!freeRunning) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setFreeTickNow(now);
      const elapsed =
        freeElapsedBeforeSec +
        (freeStartedAt ? Math.max(0, Math.floor((now - freeStartedAt) / 1000)) : 0);
      if (elapsed >= freeTotalSec) {
        setFreeRunning(false);
        setFreeStartedAt(null);
        setFreeElapsedBeforeSec(freeTotalSec);
        if (soundEnabled) playFreeTimerChime();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [freeRunning, freeStartedAt, freeElapsedBeforeSec, freeTotalSec, soundEnabled]);

  const toggleFree = useCallback(() => {
    const configured = Math.max(1, hoursInput * 3600 + minsInput * 60 + secsInput);
    if (freeRunning && freeStartedAt) {
      const delta = Math.max(0, Math.floor((Date.now() - freeStartedAt) / 1000));
      setFreeElapsedBeforeSec((prev) => Math.min(freeTotalSec, prev + delta));
      setFreeRunning(false);
      setFreeStartedAt(null);
    } else {
      const restarting = freeElapsedBeforeSec >= freeTotalSec || freeElapsedBeforeSec === 0;
      if (restarting) {
        setFreeTotalSec(configured);
        setFreeElapsedBeforeSec(0);
      }
      setFreeRunning(true);
      setFreeStartedAt(Date.now());
      setFreeTickNow(Date.now());
    }
  }, [freeRunning, freeStartedAt, freeElapsedBeforeSec, freeTotalSec, hoursInput, minsInput, secsInput]);

  const resetFree = useCallback(() => {
    const configured = Math.max(1, hoursInput * 3600 + minsInput * 60 + secsInput);
    setFreeRunning(false);
    setFreeStartedAt(null);
    setFreeElapsedBeforeSec(0);
    setFreeTotalSec(configured);
  }, [hoursInput, minsInput, secsInput]);

  const remainingEstMinutes = activeTask ? getRemainingEstimateMinutes(activeTask) : 25;
  const isSameTimerTask = Boolean(activeTask && timerTaskId === activeTask.id);
  const isTaskRunning = running && isSameTimerTask;

  const handleToggleTask = useCallback(() => {
    if (!activeTask) return;
    if (!isSameTimerTask) {
      startForTask(activeTask.id, remainingEstMinutes, timerMode);
    } else {
      toggleRun(activeTask.id, remainingEstMinutes);
    }
  }, [activeTask, isSameTimerTask, remainingEstMinutes, startForTask, timerMode, toggleRun]);

  const handleCompleteTask = useCallback(() => {
    if (!activeTask) return;
    if (isSameTimerTask) {
      flushRecordedMinutes();
      resetFocus();
    }
    onCompleteTask(activeTask.id);
  }, [activeTask, flushRecordedMinutes, isSameTimerTask, onCompleteTask, resetFocus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (effectiveSubMode === 'task') {
          handleToggleTask();
        } else {
          toggleFree();
        }
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (effectiveSubMode === 'task') {
          resetFocus();
        } else {
          resetFree();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveSubMode, handleToggleTask, resetFocus, resetFree, toggleFree]);

  const taskDisplaySeconds = isSameTimerTask
    ? timerMode === 'countdown'
      ? Math.max(0, targetSeconds - elapsedSeconds)
      : elapsedSeconds
    : timerMode === 'countdown'
      ? remainingEstMinutes * 60
      : 0;

  const shownSeconds =
    effectiveSubMode === 'task'
      ? taskDisplaySeconds
      : freeRunning || freeElapsedBeforeSec > 0
        ? freeRemainingSec
        : Math.max(0, hoursInput * 3600 + minsInput * 60 + secsInput);

  const isRunningNow =
    effectiveSubMode === 'task' ? isTaskRunning : freeRunning;

  return (
    <div className="flex flex-col items-center">
      {/* Sub-mode Pill Switcher (only shown if there is an active task to toggle between) */}
      {activeTask && (
        <div
          className="mb-5 flex items-center gap-4 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setSubMode('task')}
            className="pb-1 transition-opacity cursor-pointer"
            style={{
              color: effectiveSubMode === 'task' ? theme.fg : theme.muted,
              borderBottom:
                effectiveSubMode === 'task'
                  ? `1.5px solid ${theme.accent}`
                  : '1.5px solid transparent',
            }}
          >
            关联任务专注
          </button>
          <button
            type="button"
            onClick={() => setSubMode('custom')}
            className="pb-1 transition-opacity cursor-pointer"
            style={{
              color: effectiveSubMode === 'custom' ? theme.fg : theme.muted,
              borderBottom:
                effectiveSubMode === 'custom'
                  ? `1.5px solid ${theme.accent}`
                  : '1.5px solid transparent',
            }}
          >
            自由倒计时
          </button>
        </div>
      )}

      {/* Linked Task Title */}
      {effectiveSubMode === 'task' && activeTask && (
        <div className="mb-4 max-w-2xl px-6 text-center">
          <p
            className="text-base sm:text-xl font-medium truncate"
            style={{ color: theme.fg }}
          >
            {activeTask.title}
          </p>
          <p className="num mt-1 text-xs" style={{ color: theme.muted }}>
            预估 {formatHM(activeTask.estimatedMinutes)}
            {activeTask.actualMinutes > 0 &&
              ` · 已投入 ${formatHM(activeTask.actualMinutes)}`}
          </p>
        </div>
      )}

      {/* Giant Countdown Digits */}
      <div
        className="num font-semibold leading-none tracking-[-0.03em]"
        style={{
          color: isRunningNow ? theme.accent : theme.fg,
          fontSize: 'clamp(56px, 16vw, 220px)',
        }}
      >
        {formatSecondsClock(shownSeconds)}
      </div>

      {/* Free Countdown Inline H:M:S Inputs when idle */}
      {effectiveSubMode === 'custom' && !freeRunning && freeElapsedBeforeSec === 0 && (
        <div
          className="mt-6 flex items-center gap-2 text-sm"
          style={{ color: theme.muted }}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="number"
            min={0}
            max={23}
            aria-label="小时"
            value={hoursInput}
            onChange={(e) =>
              setHoursInput(Math.max(0, Math.min(23, Number(e.target.value) || 0)))
            }
            className="num w-14 rounded-md px-2 py-1.5 text-center text-sm outline-none"
            style={{
              backgroundColor: theme.cardBg,
              color: theme.fg,
              border: `1px solid ${theme.border}`,
            }}
          />
          <span>:</span>
          <input
            type="number"
            min={0}
            max={59}
            aria-label="分钟"
            value={minsInput}
            onChange={(e) =>
              setMinsInput(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
            }
            className="num w-14 rounded-md px-2 py-1.5 text-center text-sm outline-none"
            style={{
              backgroundColor: theme.cardBg,
              color: theme.fg,
              border: `1px solid ${theme.border}`,
            }}
          />
          <span>:</span>
          <input
            type="number"
            min={0}
            max={59}
            aria-label="秒"
            value={secsInput}
            onChange={(e) =>
              setSecsInput(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
            }
            className="num w-14 rounded-md px-2 py-1.5 text-center text-sm outline-none"
            style={{
              backgroundColor: theme.cardBg,
              color: theme.fg,
              border: `1px solid ${theme.border}`,
            }}
          />
        </div>
      )}

      {/* Controls */}
      <div
        className="mt-8 flex flex-wrap items-center justify-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={effectiveSubMode === 'task' ? handleToggleTask : toggleFree}
          className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: theme.cardBg,
            color: theme.fg,
            border: `1px solid ${theme.border}`,
          }}
        >
          {isRunningNow ? (
            <>
              <Pause className="h-4 w-4" />
              暂停
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              开始
            </>
          )}
          <span className="num text-xs opacity-60">Space</span>
        </button>

        {((effectiveSubMode === 'task' && isSameTimerTask && elapsedSeconds > 0) ||
          (effectiveSubMode === 'custom' && freeElapsedBeforeSec > 0)) && (
          <button
            type="button"
            onClick={effectiveSubMode === 'task' ? resetFocus : resetFree}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm transition-opacity cursor-pointer hover:opacity-85"
            style={{
              color: theme.muted,
              border: `1px solid ${theme.border}`,
            }}
          >
            <RotateCcw className="h-4 w-4" />
            重置
          </button>
        )}

        {effectiveSubMode === 'task' && activeTask && (
          <button
            type="button"
            onClick={handleCompleteTask}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-90"
            style={{
              color: theme.accent,
              border: `1px solid ${theme.border}`,
            }}
          >
            <Check className="h-4 w-4" />
            完成此项
          </button>
        )}
      </div>
    </div>
  );
}
