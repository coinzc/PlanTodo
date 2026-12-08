import { useEffect } from 'react';
import { create } from 'zustand';
import { usePlanStore } from '@/store/usePlanStore';

export type TimerMode = 'countdown' | 'stopwatch';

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

export const useFocusTimerStore = create<FocusTimerState>((set, get) => ({
  taskId: null,
  mode: 'countdown',
  targetSeconds: 25 * 60,
  elapsedSeconds: 0,
  running: false,
  startedAtMs: null,
  elapsedBeforeRunSec: 0,
  unflushedSeconds: 0,

  startForTask: (taskId, durationMinutes, mode = 'countdown') => {
    const prev = get();
    if (prev.running) {
      prev.pause();
    }
    const clampedMin = Math.max(5, Math.min(240, durationMinutes));
    set({
      taskId,
      mode,
      targetSeconds: clampedMin * 60,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      running: true,
      startedAtMs: Date.now(),
    });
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

    // If countdown already hit zero, restart
    const restart =
      state.mode === 'countdown' && state.elapsedSeconds >= state.targetSeconds;
    set({
      running: true,
      startedAtMs: Date.now(),
      elapsedBeforeRunSec: restart ? 0 : state.elapsedSeconds,
      elapsedSeconds: restart ? 0 : state.elapsedSeconds,
    });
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

    set({
      running: false,
      startedAtMs: null,
      elapsedSeconds: totalElapsed,
      elapsedBeforeRunSec: totalElapsed,
      unflushedSeconds: totalUnflushed % 60,
    });
  },

  reset: () => {
    const state = get();
    if (state.running) {
      state.pause();
    }
    set({
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      unflushedSeconds: 0,
      startedAtMs: null,
      running: false,
    });
  },

  setMode: (mode, durationMinutes) => {
    const state = get();
    if (state.running) {
      state.pause();
    }
    set({
      mode,
      targetSeconds:
        durationMinutes !== undefined
          ? Math.max(5, durationMinutes) * 60
          : state.targetSeconds,
      elapsedSeconds: 0,
      elapsedBeforeRunSec: 0,
      startedAtMs: null,
      running: false,
    });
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
      set({
        running: false,
        startedAtMs: null,
        elapsedSeconds: state.targetSeconds,
        elapsedBeforeRunSec: state.targetSeconds,
        unflushedSeconds: 0,
      });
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
    if (state.taskId && state.unflushedSeconds >= 30) {
      usePlanStore.getState().addActualMinutes(state.taskId, 1);
      set({ unflushedSeconds: 0 });
    }
  },
}));

export function useFocusTimerTicker(): void {
  const running = useFocusTimerStore((s) => s.running);
  const tick = useFocusTimerStore((s) => s.tick);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(tick, 1000);
    const onVisible = () => tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [running, tick]);
}
