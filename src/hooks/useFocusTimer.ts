import { useEffect } from 'react';
import { create } from 'zustand';
import type { Task } from '@/types/domain';
import { onTaskFinalized, usePlanStore } from '@/store/usePlanStore';

export type TimerMode = 'countdown' | 'stopwatch';
export type TimerPreset = 'remaining' | 'pomodoro' | 'stopwatch';
export type TimerPhase = 'focus' | 'ringing' | 'break';

const TIMER_STORAGE_KEY = 'plantodo_focus_timer_v1';

interface PersistedTimerSnapshot {
  taskId: string | null;
  mode: TimerMode;
  preset?: TimerPreset;
  phase?: TimerPhase;
  targetSeconds: number;
  elapsedBeforeRunSec: number;
  unflushedSeconds: number;
  running: boolean;
  startedAtMs: number | null;
}

export function getRemainingEstimateMinutes(
  task: Pick<Task, 'estimatedMinutes' | 'actualMinutes'>
): number {
  const remaining = task.estimatedMinutes - task.actualMinutes;
  if (remaining >= 5) return Math.min(480, remaining);
  return Math.max(5, Math.min(480, task.estimatedMinutes));
}

function saveTimerSnapshot(state: PersistedTimerSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (
      !state.taskId &&
      !state.running &&
      state.elapsedBeforeRunSec === 0 &&
      (state.phase ?? 'focus') === 'focus'
    ) {
      window.localStorage.removeItem(TIMER_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

function loadTimerSnapshot(): Partial<FocusTimerState> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedTimerSnapshot>;
    if (!parsed || typeof parsed !== 'object') return {};

    const mode: TimerMode = parsed.mode === 'stopwatch' ? 'stopwatch' : 'countdown';
    const preset: TimerPreset =
      parsed.preset === 'pomodoro' ||
      parsed.preset === 'remaining' ||
      parsed.preset === 'stopwatch'
        ? parsed.preset
        : mode === 'stopwatch'
          ? 'stopwatch'
          : 'remaining';
    const phase: TimerPhase =
      parsed.phase === 'ringing' || parsed.phase === 'break' ? parsed.phase : 'focus';
    const targetSeconds =
      typeof parsed.targetSeconds === 'number' && parsed.targetSeconds >= 60
        ? parsed.targetSeconds
        : 25 * 60;
    const elapsedBeforeRunSec =
      typeof parsed.elapsedBeforeRunSec === 'number'
        ? Math.max(0, parsed.elapsedBeforeRunSec)
        : 0;
    const unflushedSeconds =
      typeof parsed.unflushedSeconds === 'number'
        ? Math.max(0, parsed.unflushedSeconds)
        : 0;
    const running = Boolean(parsed.running && parsed.startedAtMs);
    const startedAtMs = running && typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null;

    let elapsedSeconds = elapsedBeforeRunSec;
    if (running && startedAtMs) {
      const deltaSec = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
      elapsedSeconds = elapsedBeforeRunSec + deltaSec;
    }

    return {
      taskId: typeof parsed.taskId === 'string' ? parsed.taskId : null,
      mode,
      preset,
      phase,
      targetSeconds,
      elapsedSeconds,
      elapsedBeforeRunSec,
      unflushedSeconds,
      running,
      startedAtMs,
    };
  } catch {
    return {};
  }
}

interface FocusTimerState {
  taskId: string | null;
  mode: TimerMode;
  preset: TimerPreset;
  phase: TimerPhase;
  targetSeconds: number;
  elapsedSeconds: number;
  running: boolean;
  startedAtMs: number | null;
  elapsedBeforeRunSec: number;
  unflushedSeconds: number;

  startForTask: (
    taskId: string,
    durationMinutes: number,
    mode?: TimerMode,
    preset?: TimerPreset
  ) => void;
  toggleRun: (fallbackTaskId?: string, fallbackMinutes?: number) => void;
  pause: () => void;
  reset: () => void;
  setMode: (mode: TimerMode, durationMinutes?: number) => void;
  selectPreset: (
    preset: TimerPreset,
    taskId: string,
    remainingEstMinutes: number
  ) => void;
  extendMinutes: (deltaMinutes: number, fallbackTaskId?: string) => void;
  startBreak: (minutes?: number) => void;
  skipBreak: () => void;
  tick: () => void;
  flushRecordedMinutes: () => void;
  stopForTask: (taskId: string, flushMinutes?: boolean) => void;
}

function playGentleChime(): void {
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
    // Audio playback blocked or unavailable
  }
}

function sendFocusSystemNotification(title: string, body: string): void {
  if (typeof window === 'undefined') return;
  if (window.planDesktop?.notify) {
    window.planDesktop.notify(title, body);
    return;
  }
  const notificationsEnabled = usePlanStore.getState().settings.notificationsEnabled;
  if (
    notificationsEnabled &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
}

const restored = loadTimerSnapshot();

export const useFocusTimerStore = create<FocusTimerState>((set, get) => ({
  taskId: restored.taskId ?? null,
  mode: restored.mode ?? 'countdown',
  preset: restored.preset ?? 'remaining',
  phase: restored.phase ?? 'focus',
  targetSeconds: restored.targetSeconds ?? 25 * 60,
  elapsedSeconds: restored.elapsedSeconds ?? 0,
  running: restored.running ?? false,
  startedAtMs: restored.startedAtMs ?? null,
  elapsedBeforeRunSec: restored.elapsedBeforeRunSec ?? 0,
  unflushedSeconds: restored.unflushedSeconds ?? 0,

  startForTask: (taskId, durationMinutes, mode = 'countdown', presetOverride) => {
    const prev = get();
    if (prev.running) {
      prev.pause();
    }
    const preset: TimerPreset =
      presetOverride ??
      (mode === 'stopwatch'
        ? 'stopwatch'
        : prev.preset === 'pomodoro'
          ? 'pomodoro'
          : 'remaining');
    const resolvedMinutes = preset === 'pomodoro' ? 25 : durationMinutes;
    const clampedMin = Math.max(5, Math.min(480, resolvedMinutes));
    const next = {
      taskId,
      mode,
      preset,
      phase: 'focus' as const,
      targetSeconds: clampedMin * 60,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      running: true,
      startedAtMs: Date.now(),
    };
    set(next);
    saveTimerSnapshot(next);
  },

  toggleRun: (fallbackTaskId, fallbackMinutes = 25) => {
    const state = get();
    if (state.running) {
      state.pause();
      return;
    }

    if (state.phase === 'break') {
      const restart = state.elapsedSeconds >= state.targetSeconds;
      const next = {
        running: true,
        startedAtMs: Date.now(),
        elapsedBeforeRunSec: restart ? 0 : state.elapsedSeconds,
        elapsedSeconds: restart ? 0 : state.elapsedSeconds,
      };
      set(next);
      saveTimerSnapshot({ ...get(), ...next });
      return;
    }

    const activeId = state.taskId ?? fallbackTaskId ?? null;
    if (!activeId) return;

    if (state.taskId !== activeId) {
      state.startForTask(activeId, fallbackMinutes, state.mode);
      return;
    }

    const restart =
      state.phase === 'ringing' ||
      (state.mode === 'countdown' && state.elapsedSeconds >= state.targetSeconds);
    const next = {
      phase: 'focus' as const,
      running: true,
      startedAtMs: Date.now(),
      elapsedBeforeRunSec: restart ? 0 : state.elapsedSeconds,
      elapsedSeconds: restart ? 0 : state.elapsedSeconds,
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  pause: () => {
    const state = get();
    if (!state.running || !state.startedAtMs) return;

    const deltaSec = Math.max(0, Math.floor((Date.now() - state.startedAtMs) / 1000));
    const totalElapsed = state.elapsedBeforeRunSec + deltaSec;

    // Never log break time into task actualMinutes
    if (state.phase === 'break') {
      const next = {
        running: false,
        startedAtMs: null,
        elapsedSeconds: totalElapsed,
        elapsedBeforeRunSec: totalElapsed,
        unflushedSeconds: 0,
      };
      set(next);
      saveTimerSnapshot({ ...get(), ...next });
      return;
    }

    const totalUnflushed = state.unflushedSeconds + deltaSec;
    const wholeMinutes = Math.floor(totalUnflushed / 60);

    if (wholeMinutes > 0 && state.taskId) {
      usePlanStore.getState().addActualMinutes(state.taskId, wholeMinutes);
    }

    const next = {
      running: false,
      startedAtMs: null,
      elapsedSeconds: totalElapsed,
      elapsedBeforeRunSec: totalElapsed,
      unflushedSeconds: totalUnflushed % 60,
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  reset: () => {
    const state = get();
    if (state.running) {
      state.pause();
    }
    const next = {
      phase: 'focus' as const,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      startedAtMs: null,
      running: false,
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  setMode: (mode, durationMinutes) => {
    const state = get();
    if (state.running) {
      state.pause();
    }
    const nextPreset: TimerPreset =
      mode === 'stopwatch'
        ? 'stopwatch'
        : durationMinutes === 25
          ? 'pomodoro'
          : 'remaining';
    const next = {
      mode,
      preset: nextPreset,
      phase: 'focus' as const,
      targetSeconds:
        durationMinutes !== undefined
          ? Math.max(5, Math.min(480, durationMinutes)) * 60
          : state.targetSeconds,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      startedAtMs: null,
      running: false,
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  selectPreset: (preset, taskId, remainingEstMinutes) => {
    const state = get();
    if (state.running) {
      state.pause();
    }
    const mode: TimerMode = preset === 'stopwatch' ? 'stopwatch' : 'countdown';
    const targetMin =
      preset === 'pomodoro' ? 25 : Math.max(5, Math.min(480, remainingEstMinutes));
    const next = {
      taskId,
      mode,
      preset,
      phase: 'focus' as const,
      targetSeconds: targetMin * 60,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      startedAtMs: null,
      running: false,
    };
    set(next);
    saveTimerSnapshot(next);
  },

  extendMinutes: (deltaMinutes, fallbackTaskId) => {
    const state = get();
    if (state.running && state.phase === 'focus') {
      state.pause();
    }
    const clamped = Math.max(1, Math.min(120, Math.round(deltaMinutes)));
    const targetTaskId = state.taskId ?? fallbackTaskId ?? null;
    const next = {
      taskId: targetTaskId,
      mode: 'countdown' as const,
      phase: 'focus' as const,
      targetSeconds: clamped * 60,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      running: true,
      startedAtMs: Date.now(),
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  startBreak: (minutes = 5) => {
    const state = get();
    if (state.running && state.phase === 'focus') {
      state.pause();
    }
    const clamped = Math.max(1, Math.min(30, Math.round(minutes)));
    const next = {
      phase: 'break' as const,
      mode: 'countdown' as const,
      targetSeconds: clamped * 60,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      running: true,
      startedAtMs: Date.now(),
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  skipBreak: () => {
    const state = get();
    const restoredTarget =
      state.preset === 'pomodoro' ? 25 * 60 : state.targetSeconds;
    const next = {
      phase: 'focus' as const,
      mode: state.preset === 'stopwatch' ? ('stopwatch' as const) : ('countdown' as const),
      targetSeconds: restoredTarget,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      startedAtMs: null,
      running: false,
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },

  tick: () => {
    const state = get();
    if (!state.running || !state.startedAtMs) return;

    const deltaSec = Math.max(0, Math.floor((Date.now() - state.startedAtMs) / 1000));
    const nextElapsed = state.elapsedBeforeRunSec + deltaSec;

    // Break countdown finished -> return smoothly to idle focus without touching task minutes
    if (state.phase === 'break' && nextElapsed >= state.targetSeconds) {
      const next = {
        phase: 'focus' as const,
        running: false,
        startedAtMs: null,
        elapsedSeconds: 0,
        elapsedBeforeRunSec: 0,
        unflushedSeconds: 0,
      };
      set(next);
      saveTimerSnapshot({ ...get(), ...next });
      playGentleChime();
      sendFocusSystemNotification(
        'PlanTodo · 休息结束',
        '短暂休息已结束，准备好开始下一轮专注了吗？'
      );
      usePlanStore.getState().pushToast('休息结束，准备开始下一轮专注！', 'info');
      return;
    }

    if (
      state.phase === 'focus' &&
      state.mode === 'countdown' &&
      nextElapsed >= state.targetSeconds
    ) {
      const gainedSec = Math.max(0, state.targetSeconds - state.elapsedBeforeRunSec);
      const totalUnflushed = state.unflushedSeconds + gainedSec;
      const wholeMinutes = Math.max(1, Math.round(totalUnflushed / 60));
      if (state.taskId) {
        usePlanStore.getState().addActualMinutes(state.taskId, wholeMinutes);
      }
      const next = {
        phase: 'ringing' as const,
        running: false,
        startedAtMs: null,
        elapsedSeconds: state.targetSeconds,
        elapsedBeforeRunSec: state.targetSeconds,
        unflushedSeconds: 0,
      };
      set(next);
      saveTimerSnapshot({ ...get(), ...next });
      playGentleChime();

      const taskTitle = state.taskId
        ? usePlanStore.getState().tasks.find((t) => t.id === state.taskId)?.title
        : null;
      sendFocusSystemNotification(
        'PlanTodo · 本轮专注已到点',
        taskTitle
          ? `「${taskTitle}」计时结束，可勾选完成、续钟或休息 5 分钟。`
          : '本轮专注计时结束，休息一下或勾选完成！'
      );
      usePlanStore
        .getState()
        .pushToast('本轮专注已到点，可勾选完成、续钟或休息 5 分钟', 'success');
      return;
    }

    set({ elapsedSeconds: nextElapsed });
  },

  flushRecordedMinutes: () => {
    const state = get();
    if (state.phase === 'break') return;
    if (state.running) {
      state.pause();
    }
    const latest = get();
    if (latest.phase === 'break') return;
    if (latest.taskId && latest.unflushedSeconds >= 30) {
      usePlanStore.getState().addActualMinutes(latest.taskId, 1);
      set({ unflushedSeconds: 0 });
      saveTimerSnapshot({ ...get(), unflushedSeconds: 0 });
    }
  },

  stopForTask: (taskId, flushMinutes = true) => {
    const state = get();
    if (state.taskId !== taskId) return;
    if (state.phase === 'break') {
      const next = { taskId: null };
      set(next);
      saveTimerSnapshot({ ...get(), ...next });
      return;
    }
    if (flushMinutes) {
      state.flushRecordedMinutes();
    }
    const next = {
      taskId: null,
      phase: 'focus' as const,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      startedAtMs: null,
      running: false,
    };
    set(next);
    saveTimerSnapshot({ ...get(), ...next });
  },
}));

// Automatically flush & stop focus timer whenever its task is completed, deleted, or moved away
onTaskFinalized((taskId, flushMinutes) => {
  useFocusTimerStore.getState().stopForTask(taskId, flushMinutes);
});

export function useFocusTimerTicker(): void {
  const running = useFocusTimerStore((s) => s.running);
  const tick = useFocusTimerStore((s) => s.tick);

  useEffect(() => {
    if (!running) return;
    tick();
    const id = window.setInterval(tick, 1000);
    const onVisible = () => tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [running, tick]);
}
