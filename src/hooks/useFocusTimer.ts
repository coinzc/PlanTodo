import { useEffect } from 'react';
import { create } from 'zustand';
import type { Task } from '@/types/domain';
import { onTaskFinalized, usePlanStore } from '@/store/usePlanStore';

export type TimerMode = 'countdown' | 'stopwatch';

const TIMER_STORAGE_KEY = 'plantodo_focus_timer_v1';

interface PersistedTimerSnapshot {
  taskId: string | null;
  mode: TimerMode;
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
    if (!state.taskId && !state.running && state.elapsedBeforeRunSec === 0) {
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
  targetSeconds: number;
  elapsedSeconds: number;
  running: boolean;
  startedAtMs: number | null;
  elapsedBeforeRunSec: number;
  unflushedSeconds: number;

  startForTask: (taskId: string, durationMinutes: number, mode?: TimerMode) => void;
  toggleRun: (fallbackTaskId?: string, fallbackMinutes?: number) => void;
  pause: () => void;
  reset: () => void;
  setMode: (mode: TimerMode, durationMinutes?: number) => void;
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

const restored = loadTimerSnapshot();

export const useFocusTimerStore = create<FocusTimerState>((set, get) => ({
  taskId: restored.taskId ?? null,
  mode: restored.mode ?? 'countdown',
  targetSeconds: restored.targetSeconds ?? 25 * 60,
  elapsedSeconds: restored.elapsedSeconds ?? 0,
  running: restored.running ?? false,
  startedAtMs: restored.startedAtMs ?? null,
  elapsedBeforeRunSec: restored.elapsedBeforeRunSec ?? 0,
  unflushedSeconds: restored.unflushedSeconds ?? 0,

  startForTask: (taskId, durationMinutes, mode = 'countdown') => {
    const prev = get();
    if (prev.running) {
      prev.pause();
    }
    const clampedMin = Math.max(5, Math.min(480, durationMinutes));
    const next = {
      taskId,
      mode,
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

    const activeId = state.taskId ?? fallbackTaskId ?? null;
    if (!activeId) return;

    if (state.taskId !== activeId) {
      state.startForTask(activeId, fallbackMinutes, state.mode);
      return;
    }

    const restart =
      state.mode === 'countdown' && state.elapsedSeconds >= state.targetSeconds;
    const next = {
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
    const next = {
      mode,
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

  tick: () => {
    const state = get();
    if (!state.running || !state.startedAtMs) return;

    const deltaSec = Math.max(0, Math.floor((Date.now() - state.startedAtMs) / 1000));
    const nextElapsed = state.elapsedBeforeRunSec + deltaSec;

    if (state.mode === 'countdown' && nextElapsed >= state.targetSeconds) {
      const gainedSec = Math.max(0, state.targetSeconds - state.elapsedBeforeRunSec);
      const totalUnflushed = state.unflushedSeconds + gainedSec;
      const wholeMinutes = Math.max(1, Math.round(totalUnflushed / 60));
      if (state.taskId) {
        usePlanStore.getState().addActualMinutes(state.taskId, wholeMinutes);
      }
      const next = {
        running: false,
        startedAtMs: null,
        elapsedSeconds: state.targetSeconds,
        elapsedBeforeRunSec: state.targetSeconds,
        unflushedSeconds: 0,
      };
      set(next);
      saveTimerSnapshot({ ...get(), ...next });
      playGentleChime();
      usePlanStore.getState().pushToast('本轮专注计时结束，休息一下或勾选完成！', 'success');
      return;
    }

    set({ elapsedSeconds: nextElapsed });
  },

  flushRecordedMinutes: () => {
    const state = get();
    if (state.running) {
      state.pause();
    }
    const latest = get();
    if (latest.taskId && latest.unflushedSeconds >= 30) {
      usePlanStore.getState().addActualMinutes(latest.taskId, 1);
      set({ unflushedSeconds: 0 });
      saveTimerSnapshot({ ...get(), unflushedSeconds: 0 });
    }
  },

  stopForTask: (taskId, flushMinutes = true) => {
    const state = get();
    if (state.taskId !== taskId) return;
    if (flushMinutes) {
      state.flushRecordedMinutes();
    }
    const next = {
      taskId: null,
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
