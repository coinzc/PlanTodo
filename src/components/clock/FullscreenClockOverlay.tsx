import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronUp,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Task } from '@/types/domain';
import {
  CLOCK_THEMES,
  getClockTheme,
  loadClockPreferences,
  saveClockPreferences,
  type ClockMode,
  type ClockPreferences,
  type ClockThemeId,
} from '@/components/clock/clockThemes';
import { FlipDigitCard } from '@/components/clock/FlipDigitCard';
import { ClockStopwatch } from '@/components/clock/ClockStopwatch';
import { ClockFocusTimer } from '@/components/clock/ClockFocusTimer';
import { formatClockDateLine } from '@/utils/lunar';

interface FullscreenClockOverlayProps {
  open: boolean;
  initialMode?: ClockMode;
  activeTask: Task | null;
  todayProgressPercent: number;
  onCompleteTask: (taskId: string) => void;
  onClose: () => void;
}

const MODES: Array<{ id: ClockMode; label: string }> = [
  { id: 'digital', label: '数字' },
  { id: 'flip', label: '翻页' },
  { id: 'focus', label: '专注倒计时' },
  { id: 'stopwatch', label: '秒表' },
];

export function FullscreenClockOverlay({
  open,
  initialMode,
  activeTask,
  todayProgressPercent,
  onCompleteTask,
  onClose,
}: FullscreenClockOverlayProps) {
  const [prefs, setPrefs] = useState<ClockPreferences>(loadClockPreferences);
  const theme = getClockTheme(prefs.themeId);
  const [now, setNow] = useState<Date>(() => new Date());
  const [toolbarVisible, setToolbarVisible] = useState(false);
  const [openMenu, setOpenMenu] = useState<'mode' | 'theme' | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const revealToolbarTemporarily = useCallback(() => {
    setToolbarVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setOpenMenu((currentMenu) => {
        if (!currentMenu) {
          setToolbarVisible(false);
        }
        return currentMenu;
      });
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<ClockPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveClockPreferences(next);
      return next;
    });
  }, []);

  // Apply explicit initialMode when opening (e.g., Focus card icon -> 'focus' mode)
  useEffect(() => {
    if (!open) return;
    if (initialMode) {
      updatePrefs({ mode: initialMode });
    }
    setToolbarVisible(false);
    setOpenMenu(null);
    setShowHint(true);
    const hintTimer = window.setTimeout(() => setShowHint(false), 3600);
    return () => window.clearTimeout(hintTimer);
  }, [open, initialMode, updatePrefs]);

  // 1-second crisp wall-clock ticker + lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearInterval(id);
    };
  }, [open]);

  // Screen Wake Lock (prevent display sleep while clock is open)
  useEffect(() => {
    if (!open) return;
    let disposed = false;

    const acquireWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && !disposed) {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake lock unsupported or denied
      }
    };

    void acquireWakeLock();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisible);
      void wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [open]);

  // Sync Electron Windows titleBarOverlay colors with active clock theme
  useEffect(() => {
    const setOverlay = window.planDesktop?.setTitleBarOverlay;
    if (!setOverlay) return;
    if (!open) {
      setOverlay(null);
      return;
    }
    if (theme.id === 'auto') {
      setOverlay(null);
    } else {
      setOverlay({ color: theme.bg, symbolColor: theme.muted });
    }
    return () => {
      setOverlay(null);
    };
  }, [open, theme.id, theme.bg, theme.muted, isFullscreen]);

  // Sync fullscreen state (Electron IPC or Web Fullscreen API)
  useEffect(() => {
    if (!open) return;
    const bridge = window.planDesktop;
    if (bridge?.getState) {
      void bridge.getState().then((s) => setIsFullscreen(Boolean(s.fullScreen)));
      return bridge.onStateChanged((s) => setIsFullscreen(Boolean(s.fullScreen)));
    }
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    onFsChange();
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [open]);

  const toggleFullscreen = useCallback(async () => {
    const bridge = window.planDesktop;
    if (bridge?.toggleFullScreen) {
      const next = await bridge.toggleFullScreen();
      setIsFullscreen(Boolean(next.fullScreen));
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen denied
    }
  }, []);

  const handleCloseAll = useCallback(async () => {
    const bridge = window.planDesktop;
    if (bridge?.setFullScreen && isFullscreen) {
      await bridge.setFullScreen(false);
    } else if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [isFullscreen, onClose]);

  // Clock keyboard shortcuts
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (openMenu) {
          setOpenMenu(null);
        } else if (isFullscreen) {
          void toggleFullscreen();
        } else {
          void handleCloseAll();
        }
        return;
      }

      if (e.key === 'F11') {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'h') {
        e.preventDefault();
        setToolbarVisible((v) => !v);
        setOpenMenu(null);
      } else if (lower === 's') {
        e.preventDefault();
        updatePrefs({ showSeconds: !prefs.showSeconds });
      } else if (lower === 'd') {
        e.preventDefault();
        updatePrefs({ showDate: !prefs.showDate });
      } else if (lower === 'p') {
        e.preventDefault();
        updatePrefs({ showTaskHint: !prefs.showTaskHint });
      } else if (lower === 't') {
        e.preventDefault();
        const idx = CLOCK_THEMES.findIndex((t) => t.id === prefs.themeId);
        const nextTheme = CLOCK_THEMES[(idx + 1) % CLOCK_THEMES.length];
        updatePrefs({ themeId: nextTheme.id });
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const idx = MODES.findIndex((m) => m.id === prefs.mode);
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const next = MODES[(idx + delta + MODES.length) % MODES.length];
        updatePrefs({ mode: next.id });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    openMenu,
    isFullscreen,
    prefs.mode,
    prefs.showSeconds,
    prefs.showDate,
    prefs.showTaskHint,
    prefs.themeId,
    handleCloseAll,
    toggleFullscreen,
    updatePrefs,
  ]);

  if (!open) return null;

  const rawHours = now.getHours();
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const displayHours = prefs.use12Hour ? rawHours % 12 || 12 : rawHours;
  const hh = String(displayHours).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const dateLine = formatClockDateLine(now);
  const currentModeLabel = MODES.find((m) => m.id === prefs.mode)?.label ?? '数字';

  const toolBtnStyle = {
    backgroundColor: 'transparent',
    color: theme.fg,
    border: `1px solid ${theme.border}`,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between transition-colors duration-300 select-none"
      style={{ backgroundColor: theme.bg, color: theme.fg }}
      role="dialog"
      aria-modal="true"
      aria-label="全屏时钟"
      onMouseMove={revealToolbarTemporarily}
    >
      {/* Top Bar: Return button + Auto-fading Hint (draggable in windowed Electron) */}
      <div className="drag-region relative flex h-14 items-center justify-between px-6">
        <button
          type="button"
          onClick={() => void handleCloseAll()}
          className={`no-drag inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-opacity cursor-pointer ${
            toolbarVisible ? 'opacity-95 hover:opacity-100' : 'opacity-0 hover:opacity-90'
          }`}
          style={{
            backgroundColor: theme.cardBg,
            color: theme.fg,
            border: `1px solid ${theme.border}`,
          }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>返回账本</span>
          <span className="num opacity-65">Esc</span>
        </button>

        {showHint && (
          <div
            className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs whitespace-nowrap transition-opacity"
            style={{
              backgroundColor: theme.cardBg,
              color: theme.muted,
              border: `1px solid ${theme.border}`,
            }}
          >
            移动鼠标或单击唤出工具栏 · 双击或 F11 全屏 · ←/→ 切模式
          </div>
        )}

        <div className="w-24" />
      </div>

      {/* Main Center Interactive Stage */}
      <div
        className="flex flex-1 flex-col items-center justify-center px-6 cursor-pointer"
        onClick={() => {
          setShowHint(false);
          setOpenMenu(null);
          setToolbarVisible((v) => !v);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          void toggleFullscreen();
        }}
      >
        {/* Subtle PlanTodo Task Linkage Hint in Digital / Flip modes */}
        {(prefs.mode === 'digital' || prefs.mode === 'flip') &&
          prefs.showTaskHint &&
          activeTask && (
            <p
              className="mb-6 sm:mb-8 max-w-xl truncate text-xs sm:text-sm tracking-wide"
              style={{ color: theme.muted }}
            >
              此刻：{activeTask.title}
              <span className="num ml-2 opacity-75">
                · 今日 {todayProgressPercent}%
              </span>
            </p>
          )}

        {/* Mode 1: Digital Clock */}
        {prefs.mode === 'digital' && (
          <div className="flex flex-col items-center">
            <div className="relative flex items-baseline">
              {prefs.use12Hour && (
                <span
                  className="num mr-3 sm:mr-5 text-lg sm:text-3xl font-medium"
                  style={{ color: theme.muted }}
                >
                  {ampm}
                </span>
              )}
              <div
                className="num font-semibold leading-none tracking-[-0.03em]"
                style={{
                  color: theme.fg,
                  fontSize: prefs.showSeconds
                    ? 'clamp(64px, 17vw, 240px)'
                    : 'clamp(84px, 23vw, 290px)',
                }}
              >
                {hh}:{mm}
                {prefs.showSeconds ? `:${ss}` : ''}
              </div>
            </div>

            {prefs.showDate && (
              <p
                className="num mt-6 sm:mt-8 text-base sm:text-2xl tracking-[0.06em] font-normal"
                style={{ color: theme.muted }}
              >
                {dateLine}
              </p>
            )}
          </div>
        )}

        {/* Mode 2: 3D Flip Clock */}
        {prefs.mode === 'flip' && (
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-3 sm:gap-6">
              <FlipDigitCard
                value={hh}
                compact={prefs.showSeconds}
                cornerBadge={prefs.use12Hour ? ampm : undefined}
                cardBg={theme.cardBg}
                fg={theme.fg}
                border={theme.border}
                muted={theme.muted}
              />
              <FlipDigitCard
                value={mm}
                compact={prefs.showSeconds}
                cardBg={theme.cardBg}
                fg={theme.fg}
                border={theme.border}
                muted={theme.muted}
              />
              {prefs.showSeconds && (
                <FlipDigitCard
                  value={ss}
                  compact
                  cardBg={theme.cardBg}
                  fg={theme.fg}
                  border={theme.border}
                  muted={theme.muted}
                />
              )}
            </div>

            {prefs.showDate && (
              <p
                className="num mt-7 text-sm sm:text-lg tracking-[0.06em]"
                style={{ color: theme.muted }}
              >
                {dateLine}
              </p>
            )}
          </div>
        )}

        {/* Mode 3: Focus / Countdown Timer */}
        {prefs.mode === 'focus' && (
          <ClockFocusTimer
            theme={theme}
            activeTask={activeTask}
            soundEnabled={prefs.soundEnabled}
            onCompleteTask={onCompleteTask}
          />
        )}

        {/* Mode 4: Stopwatch */}
        {prefs.mode === 'stopwatch' && (
          <ClockStopwatch
            theme={theme}
            showSeconds={prefs.showSeconds}
            showMilliseconds={prefs.showMilliseconds}
          />
        )}
      </div>

      {/* Bottom Auto-Hide Hairline Toolbar */}
      <div
        className={`relative transition-all duration-200 ${
          toolbarVisible
            ? 'opacity-100 translate-y-0'
            : 'pointer-events-none opacity-0 translate-y-2'
        }`}
        style={{
          borderTop: `1px solid ${theme.border}`,
          backgroundColor: theme.toolbarBg,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto flex flex-wrap items-center justify-center gap-2 px-4 py-3.5 text-xs">
          {/* Mode Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'mode' ? null : 'mode'))}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer"
              style={toolBtnStyle}
            >
              <span>{currentModeLabel}</span>
              <ChevronUp className="h-3 w-3 opacity-60" />
            </button>

            {openMenu === 'mode' && (
              <div
                className="absolute bottom-full left-0 mb-2 w-36 rounded-lg p-1 shadow-xl"
                style={{
                  backgroundColor: theme.cardBg,
                  border: `1px solid ${theme.border}`,
                }}
              >
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      updatePrefs({ mode: m.id });
                      setOpenMenu(null);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs cursor-pointer"
                    style={{
                      color: prefs.mode === m.id ? theme.accent : theme.fg,
                      fontWeight: prefs.mode === m.id ? 600 : 400,
                    }}
                  >
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3x3 Theme Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'theme' ? null : 'theme'))}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer"
              style={toolBtnStyle}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  background: theme.swatch,
                  border: `1px solid ${theme.border}`,
                }}
              />
              <span>{theme.label}</span>
            </button>

            {openMenu === 'theme' && (
              <div
                className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 grid w-[300px] grid-cols-3 gap-1.5 rounded-xl p-2 shadow-xl"
                style={{
                  backgroundColor: theme.cardBg,
                  border: `1px solid ${theme.border}`,
                }}
              >
                {CLOCK_THEMES.map((item) => {
                  const selected = prefs.themeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        updatePrefs({ themeId: item.id as ClockThemeId });
                        setOpenMenu(null);
                      }}
                      className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: selected ? theme.bg : 'transparent',
                        color: theme.fg,
                        border: selected
                          ? `1px solid ${theme.accent}`
                          : '1px solid transparent',
                      }}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          background: item.swatch,
                          border: `1px solid ${theme.border}`,
                        }}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Contextual Controls */}
          {(prefs.mode === 'digital' || prefs.mode === 'flip') && (
            <>
              <button
                type="button"
                onClick={() => updatePrefs({ use12Hour: !prefs.use12Hour })}
                className="rounded-md px-3 py-1.5 cursor-pointer"
                style={toolBtnStyle}
              >
                {prefs.use12Hour ? '12 小时' : '24 小时'}
              </button>
              <button
                type="button"
                onClick={() => updatePrefs({ showSeconds: !prefs.showSeconds })}
                className="rounded-md px-3 py-1.5 cursor-pointer"
                style={toolBtnStyle}
              >
                {prefs.showSeconds ? '隐藏秒' : '显示秒'}
              </button>
              <button
                type="button"
                onClick={() => updatePrefs({ showDate: !prefs.showDate })}
                className="rounded-md px-3 py-1.5 cursor-pointer"
                style={toolBtnStyle}
              >
                {prefs.showDate ? '隐藏日期' : '显示日期'}
              </button>
              {activeTask && (
                <button
                  type="button"
                  onClick={() =>
                    updatePrefs({ showTaskHint: !prefs.showTaskHint })
                  }
                  className="rounded-md px-3 py-1.5 cursor-pointer"
                  style={toolBtnStyle}
                >
                  {prefs.showTaskHint ? '隐藏任务' : '显示任务'}
                </button>
              )}
            </>
          )}

          {prefs.mode === 'stopwatch' && (
            <>
              <button
                type="button"
                onClick={() => updatePrefs({ showSeconds: !prefs.showSeconds })}
                className="rounded-md px-3 py-1.5 cursor-pointer"
                style={toolBtnStyle}
              >
                {prefs.showSeconds ? '隐藏秒' : '显示秒'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updatePrefs({ showMilliseconds: !prefs.showMilliseconds })
                }
                className="rounded-md px-3 py-1.5 cursor-pointer"
                style={toolBtnStyle}
              >
                {prefs.showMilliseconds ? '隐藏毫秒' : '显示毫秒'}
              </button>
            </>
          )}

          {prefs.mode === 'focus' && (
            <button
              type="button"
              onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 cursor-pointer"
              style={toolBtnStyle}
            >
              {prefs.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>{prefs.soundEnabled ? '结束提示音' : '已静音'}</span>
            </button>
          )}

          <span
            aria-hidden
            className="mx-1 h-4 w-px"
            style={{ backgroundColor: theme.border }}
          />

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer"
            style={toolBtnStyle}
          >
            {isFullscreen ? (
              <>
                <Minimize className="h-3.5 w-3.5" />
                <span>退出全屏</span>
              </>
            ) : (
              <>
                <Maximize className="h-3.5 w-3.5" />
                <span>全屏</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
