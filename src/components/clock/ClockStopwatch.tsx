import { useCallback, useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { ClockThemePalette } from '@/components/clock/clockThemes';

const SW_STORAGE_KEY = 'plantodo_clock_stopwatch_v1';

interface StopwatchState {
  elapsedBeforeRunMs: number;
  running: boolean;
  startedAtMs: number | null;
}

function loadStopwatch(): StopwatchState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { elapsedBeforeRunMs: 0, running: false, startedAtMs: null };
    }
    const raw = window.localStorage.getItem(SW_STORAGE_KEY);
    if (!raw) return { elapsedBeforeRunMs: 0, running: false, startedAtMs: null };
    const parsed = JSON.parse(raw) as Partial<StopwatchState>;
    return {
      elapsedBeforeRunMs: Math.max(0, Number(parsed.elapsedBeforeRunMs) || 0),
      running: Boolean(parsed.running && parsed.startedAtMs),
      startedAtMs:
        parsed.running && typeof parsed.startedAtMs === 'number'
          ? parsed.startedAtMs
          : null,
    };
  } catch {
    return { elapsedBeforeRunMs: 0, running: false, startedAtMs: null };
  }
}

function saveStopwatch(state: StopwatchState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SW_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

interface ClockStopwatchProps {
  theme: ClockThemePalette;
  showSeconds: boolean;
  showMilliseconds: boolean;
}

export function ClockStopwatch({
  theme,
  showSeconds,
  showMilliseconds,
}: ClockStopwatchProps) {
  const [sw, setSw] = useState<StopwatchState>(loadStopwatch);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const totalMs =
    sw.elapsedBeforeRunMs +
    (sw.running && sw.startedAtMs ? Math.max(0, nowMs - sw.startedAtMs) : 0);

  const toggle = useCallback(() => {
    setSw((prev) => {
      const now = Date.now();
      let next: StopwatchState;
      if (prev.running && prev.startedAtMs) {
        next = {
          elapsedBeforeRunMs: prev.elapsedBeforeRunMs + Math.max(0, now - prev.startedAtMs),
          running: false,
          startedAtMs: null,
        };
      } else {
        next = {
          elapsedBeforeRunMs: prev.elapsedBeforeRunMs,
          running: true,
          startedAtMs: now,
        };
      }
      saveStopwatch(next);
      return next;
    });
    setNowMs(Date.now());
  }, []);

  const reset = useCallback(() => {
    const next: StopwatchState = {
      elapsedBeforeRunMs: 0,
      running: false,
      startedAtMs: null,
    };
    setSw(next);
    saveStopwatch(next);
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    if (!sw.running) return;
    if (showMilliseconds) {
      let frameId = 0;
      const loop = () => {
        setNowMs(Date.now());
        frameId = window.requestAnimationFrame(loop);
      };
      frameId = window.requestAnimationFrame(loop);
      return () => window.cancelAnimationFrame(frameId);
    }
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [sw.running, showMilliseconds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        reset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle, reset]);

  const totalSeconds = Math.floor(totalMs / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  const centis = String(Math.floor((totalMs % 1000) / 10)).padStart(2, '0');

  return (
    <div className="flex flex-col items-center">
      <div
        className="num flex items-baseline font-semibold leading-none tracking-[-0.03em]"
        style={{
          color: theme.fg,
          fontSize: showSeconds
            ? 'clamp(56px, 16vw, 220px)'
            : 'clamp(72px, 21vw, 260px)',
        }}
      >
        <span>
          {hours}:{mins}
          {showSeconds ? `:${secs}` : ''}
        </span>
        {showMilliseconds && (
          <span
            className="ml-2 font-normal"
            style={{
              color: theme.muted,
              fontSize: 'clamp(22px, 5vw, 72px)',
            }}
          >
            .{centis}
          </span>
        )}
      </div>

      {/* Controls (stopPropagation so clicking them does not toggle toolbar) */}
      <div
        className="mt-10 flex items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={toggle}
          className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-opacity cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: theme.cardBg,
            color: theme.fg,
            border: `1px solid ${theme.border}`,
          }}
        >
          {sw.running ? (
            <>
              <Pause className="h-4 w-4" />
              暂停
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              {totalMs > 0 ? '继续' : '开始'}
            </>
          )}
          <span className="num text-xs opacity-60">Space</span>
        </button>

        {totalMs > 0 && (
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm transition-opacity cursor-pointer hover:opacity-85"
            style={{
              color: theme.muted,
              border: `1px solid ${theme.border}`,
            }}
          >
            <RotateCcw className="h-4 w-4" />
            重置
            <span className="num text-xs opacity-60">R</span>
          </button>
        )}
      </div>
    </div>
  );
}
