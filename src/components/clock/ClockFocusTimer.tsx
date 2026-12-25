import { useCallback, useEffect, useState } from 'react';
import { Check, Coffee, Pause, Play, Plus, RotateCcw, SkipForward } from 'lucide-react';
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

const FREE_TIMER_STORAGE_KEY = 'plantodo_clock_free_timer_v1';

interface PersistedFreeTimer {
  hoursInput: number;
  minsInput: number;
  secsInput: number;
  freeTotalSec: number;
  freeElapsedBeforeSec: number;
  freeRunning: boolean;
  freeStartedAt: number | null;
}

function loadFreeTimer(): PersistedFreeTimer {
  const fallback: PersistedFreeTimer = {
    hoursInput: 0,
    minsInput: 5,
    secsInput: 0,
    freeTotalSec: 5 * 60,
    freeElapsedBeforeSec: 0,
    freeRunning: false,
    freeStartedAt: null,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(FREE_TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedFreeTimer>;
    const freeTotalSec = Math.max(1, Number(parsed.freeTotalSec) || 300);
    const freeElapsedBeforeSec = Math.max(
      0,
      Math.min(freeTotalSec, Number(parsed.freeElapsedBeforeSec) || 0)
    );
    const freeRunning = Boolean(parsed.freeRunning && parsed.freeStartedAt);
    const freeStartedAt =
      freeRunning && typeof parsed.freeStartedAt === 'number'
        ? parsed.freeStartedAt
        : null;
    return {
      hoursInput: Math.max(0, Math.min(23, Number(parsed.hoursInput) || 0)),
      minsInput: Math.max(0, Math.min(59, Number(parsed.minsInput) ?? 5)),
      secsInput: Math.max(0, Math.min(59, Number(parsed.secsInput) || 0)),
      freeTotalSec,
      freeElapsedBeforeSec,
      freeRunning,
      freeStartedAt,
    };
  } catch {
    return fallback;
  }
}

function saveFreeTimer(state: PersistedFreeTimer): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(FREE_TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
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
  const timerPreset = useFocusTimerStore((s) => s.preset);
  const timerPhase = useFocusTimerStore((s) => s.phase);
  const targetSeconds = useFocusTimerStore((s) => s.targetSeconds);
  const elapsedSeconds = useFocusTimerStore((s) => s.elapsedSeconds);
  const running = useFocusTimerStore((s) => s.running);
  const toggleRun = useFocusTimerStore((s) => s.toggleRun);
  const startForTask = useFocusTimerStore((s) => s.startForTask);
  const resetFocus = useFocusTimerStore((s) => s.reset);
  const extendMinutes = useFocusTimerStore((s) => s.extendMinutes);
  const startBreak = useFocusTimerStore((s) => s.startBreak);
  const skipBreak = useFocusTimerStore((s) => s.skipBreak);
  const flushRecordedMinutes = useFocusTimerStore((s) => s.flushRecordedMinutes);

  // Free countdown state (persisted so closing & reopening clock never loses a running timer)
  const initialFree = loadFreeTimer();
  const [hoursInput, setHoursInput] = useState(initialFree.hoursInput);
  const [minsInput, setMinsInput] = useState(initialFree.minsInput);
  const [secsInput, setSecsInput] = useState(initialFree.secsInput);
  const [freeTotalSec, setFreeTotalSec] = useState(initialFree.freeTotalSec);
  const [freeElapsedBeforeSec, setFreeElapsedBeforeSec] = useState(
    initialFree.freeElapsedBeforeSec
  );
  const [freeRunning, setFreeRunning] = useState(initialFree.freeRunning);
  const [freeStartedAt, setFreeStartedAt] = useState<number | null>(
    initialFree.freeStartedAt
  );
  const [freeTickNow, setFreeTickNow] = useState(() => Date.now());

  useEffect(() => {
    saveFreeTimer({
      hoursInput,
      minsInput,
      secsInput,
      freeTotalSec,
      freeElapsedBeforeSec,
      freeRunning,
      freeStartedAt,
    });
  }, [
    hoursInput,
    minsInput,
    secsInput,
    freeTotalSec,
    freeElapsedBeforeSec,
    freeRunning,
    freeStartedAt,
  ]);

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

  const isBreakPhase = timerPhase === 'break';
  const remainingEstMinutes = activeTask ? getRemainingEstimateMinutes(activeTask) : 25;
  const isSameTimerTask = Boolean(activeTask && timerTaskId === activeTask.id);
  const isRingingThisTask = timerPhase === 'ringing' && isSameTimerTask;
  const isTaskRunning = running && (isBreakPhase || isSameTimerTask);

  const handleToggleTask = useCallback(() => {
    if (isBreakPhase) {
      toggleRun();
      return;
    }
    if (!activeTask) return;
    const startMin = timerPreset === 'pomodoro' ? 25 : remainingEstMinutes;
    if (!isSameTimerTask) {
      startForTask(activeTask.id, startMin, timerMode, timerPreset);
    } else {
      toggleRun(activeTask.id, startMin);
    }
  }, [
    activeTask,
    isBreakPhase,
    isSameTimerTask,
    remainingEstMinutes,
    startForTask,
    timerMode,
    timerPreset,
    toggleRun,
  ]);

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

  const taskDisplaySeconds = isBreakPhase
    ? Math.max(0, targetSeconds - elapsedSeconds)
    : isSameTimerTask
      ? timerMode === 'countdown'
        ? Math.max(0, targetSeconds - elapsedSeconds)
        : elapsedSeconds
      : timerMode === 'countdown'
        ? (timerPreset === 'pomodoro' ? 25 : remainingEstMinutes) * 60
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

      {/* Linked Task Title or Break Header */}
      {effectiveSubMode === 'task' && (isBreakPhase || activeTask) && (
        <div className="mb-4 max-w-2xl px-6 text-center">
          <p
            className="text-base sm:text-xl font-medium truncate"
            style={{ color: isBreakPhase ? theme.accent : theme.fg }}
          >
            {isBreakPhase
              ? '番茄休息 · 放松眼睛与肩颈'
              : activeTask?.title}
          </p>
          <p className="num mt-1 text-xs" style={{ color: theme.muted }}>
            {isBreakPhase
              ? '休息时长不计入任务工时'
              : activeTask && (
                  <>
                    预估 {formatHM(activeTask.estimatedMinutes)}
                    {activeTask.actualMinutes > 0 &&
                      ` · 已投入 ${formatHM(activeTask.actualMinutes)}`}
                    {isRingingThisTask && ' · 本轮已到点'}
                  </>
                )}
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

        {effectiveSubMode === 'task' && isBreakPhase && (
          <button
            type="button"
            onClick={skipBreak}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-90"
            style={{
              color: theme.accent,
              border: `1px solid ${theme.border}`,
            }}
          >
            <SkipForward className="h-4 w-4" />
            跳过休息
          </button>
        )}

        {effectiveSubMode === 'task' && isRingingThisTask && activeTask && (
          <>
            <button
              type="button"
              onClick={() => extendMinutes(5, activeTask.id)}
              className="inline-flex items-center gap-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-90 num"
              style={{
                color: theme.fg,
                border: `1px solid ${theme.border}`,
              }}
            >
              <Plus className="h-4 w-4" />
              5m 续钟
            </button>
            <button
              type="button"
              onClick={() => startBreak(5)}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-90"
              style={{
                color: theme.accent,
                border: `1px solid ${theme.border}`,
              }}
            >
              <Coffee className="h-4 w-4" />
              休息 5m
            </button>
          </>
        )}

        {effectiveSubMode === 'task' && !isBreakPhase && activeTask && (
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
