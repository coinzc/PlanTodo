import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavTab } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import { useClockAndAlerts } from '@/hooks/useClockAndAlerts';
import { useFocusTimerTicker } from '@/hooks/useFocusTimer';
import { useFolderSync } from '@/hooks/useFolderSync';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { getLocalDateKey, getTomorrowDateKey } from '@/utils/date';
import { getDayBudgetSummary } from '@/utils/metrics';
import { AppShell } from '@/components/layout/AppShell';
import { TodayView } from '@/components/today/TodayView';
import { MiniFocusBar } from '@/components/today/MiniFocusBar';
import { TomorrowView } from '@/components/tomorrow/TomorrowView';
import { InboxView } from '@/components/inbox/InboxView';
import { ReviewView } from '@/components/review/ReviewView';
import { SettingsView } from '@/components/settings/SettingsView';
import { QuickCaptureModal } from '@/components/shared/QuickCaptureModal';
import { CommandPalette } from '@/components/shared/CommandPalette';
import { ShutdownModal } from '@/components/shutdown/ShutdownModal';
import { FullscreenClockOverlay } from '@/components/clock/FullscreenClockOverlay';
import type { ClockMode } from '@/components/clock/clockThemes';
import type { QuickTargetHint } from '@/utils/quickParse';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [shutdownDates, setShutdownDates] = useState<string[] | null>(null);
  const [miniMode, setMiniMode] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);
  const [clockInitialMode, setClockInitialMode] = useState<ClockMode | undefined>(
    undefined
  );
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [quickCaptureTarget, setQuickCaptureTarget] =
    useState<QuickTargetHint>('inbox');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tomorrowTargetDate, setTomorrowTargetDate] = useState<string | null>(null);
  const [reviewTargetDate, setReviewTargetDate] = useState<string | null>(null);

  // Support PWA home-screen shortcut (`/?capture=1`) for instant 3-second mobile capture
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('capture') === '1') {
        setQuickCaptureTarget('inbox');
        setQuickCaptureOpen(true);
        params.delete('capture');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore URL parsing issues
    }
  }, []);

  const hydrated = usePlanStore((s) => s.hydrated);
  const hydrate = usePlanStore((s) => s.hydrate);
  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const settings = usePlanStore((s) => s.settings);
  const setActiveTask = usePlanStore((s) => s.setActiveTask);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);
  const pushToast = usePlanStore((s) => s.pushToast);
  const notifiedUpdateVerRef = useRef<string | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const bridge = window.planDesktop;
    if (!bridge) return;
    void bridge.getState().then((s) => setMiniMode(Boolean(s.miniMode)));
    const unsubState = bridge.onStateChanged((s) => setMiniMode(Boolean(s.miniMode)));
    const unsubQuick = bridge.onOpenQuickCapture?.(() => {
      setQuickCaptureTarget('inbox');
      setQuickCaptureOpen(true);
    });
    return () => {
      unsubState();
      unsubQuick?.();
    };
  }, []);

  // Sync auto-check updates preference & show non-intrusive toast when an update is ready
  useEffect(() => {
    window.planDesktop?.setAutoCheckUpdates?.(settings.autoCheckUpdates ?? true);
  }, [settings.autoCheckUpdates]);

  useEffect(() => {
    const bridge = window.planDesktop;
    if (!bridge?.onUpdateStatus) return;
    return bridge.onUpdateStatus((status) => {
      if (
        status.phase === 'downloaded' &&
        status.latestVersion &&
        notifiedUpdateVerRef.current !== `dl:${status.latestVersion}`
      ) {
        notifiedUpdateVerRef.current = `dl:${status.latestVersion}`;
        pushToast(
          `新版本 v${status.latestVersion} 已就绪，重启即可完成更新`,
          'success',
          {
            label: '立即重启',
            onClick: () => {
              void bridge.installUpdate?.();
            },
          }
        );
      } else if (
        status.phase === 'available' &&
        status.isPortable &&
        status.latestVersion &&
        notifiedUpdateVerRef.current !== `av:${status.latestVersion}`
      ) {
        notifiedUpdateVerRef.current = `av:${status.latestVersion}`;
        pushToast(
          `发现新版本 v${status.latestVersion}（便携版请下载覆盖）`,
          'info',
          {
            label: '打开下载页',
            onClick: () => {
              void bridge.installUpdate?.();
            },
          }
        );
      }
    });
  }, [pushToast]);

  const openClock = useCallback((mode?: ClockMode) => {
    setClockInitialMode(mode);
    setClockOpen(true);
  }, []);

  const openQuickCapture = useCallback(
    (explicitTarget?: QuickTargetHint) => {
      const contextual: QuickTargetHint =
        explicitTarget ??
        (activeTab === 'today'
          ? 'today'
          : activeTab === 'tomorrow'
            ? 'tomorrow'
            : 'inbox');
      setQuickCaptureTarget(contextual);
      setQuickCaptureOpen(true);
    },
    [activeTab]
  );

  useFocusTimerTicker();
  const now = useClockAndAlerts();
  const folderSync = useFolderSync();
  useKeyboardShortcuts(
    activeTab,
    setActiveTab,
    () => openClock(),
    miniMode || clockOpen || quickCaptureOpen || commandPaletteOpen,
    () => openQuickCapture(),
    () => setCommandPaletteOpen(true)
  );

  const todayKey = getLocalDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);

  const todayAllTasks = sortTasksByOrder(
    tasks.filter(
      (t) =>
        t.bucket === 'planned' && t.plannedDate === todayKey && t.status !== 'dropped'
    )
  );
  const remainingToday = todayAllTasks
    .filter((t) => t.status === 'todo')
    .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));
  const activeTask =
    remainingToday.find((t) => t.id === dayPlans[todayKey]?.activeTaskId) ??
    remainingToday[0] ??
    null;

  const todaySummary = getDayBudgetSummary(
    todayAllTasks,
    dayPlans[todayKey]?.budgetMinutes ?? settings.defaultBudgetMinutes
  );
  const todayProgressPercent =
    todaySummary.totalMinutes > 0
      ? Math.min(
          100,
          Math.round(
            (todaySummary.effectiveCompletedMinutes / todaySummary.totalMinutes) * 100
          )
        )
      : 0;

  const counts = {
    todayTodo: remainingToday.length,
    tomorrowTotal: tasks.filter(
      (t) => t.bucket === 'planned' && t.plannedDate === tomorrowKey && t.status !== 'dropped'
    ).length,
    inboxTodo: tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo').length,
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <p className="text-[13px] text-ink-3">正在读取本地计划...</p>
      </div>
    );
  }

  if (miniMode) {
    return (
      <MiniFocusBar
        task={activeTask}
        remainingTasks={remainingToday}
        onSelectTask={(taskId) => setActiveTask(todayKey, taskId)}
        onCompleteTask={toggleTaskDone}
        onExitMini={() => void window.planDesktop?.toggleMiniMode()}
      />
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onChangeTab={(tab) => {
          if (tab !== 'tomorrow') setTomorrowTargetDate(null);
          if (tab !== 'review') setReviewTargetDate(null);
          setActiveTab(tab);
        }}
        onOpenShutdown={() => setShutdownDates([todayKey])}
        onOpenClock={() => openClock()}
        onOpenQuickCapture={() => openQuickCapture()}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        pendingFolderSync={folderSync.pendingSync}
        onApplyFolderSync={folderSync.applyPendingSync}
        onDismissFolderSync={folderSync.dismissPendingSync}
        todayProgressPercent={todayProgressPercent}
        todayTotalCount={todaySummary.totalCount}
        counts={counts}
      >
        {activeTab === 'today' && (
          <TodayView
            now={now}
            onGoTomorrow={() => setActiveTab('tomorrow')}
            onOpenShutdown={(dates) =>
              setShutdownDates(dates && dates.length > 0 ? dates : [todayKey])
            }
            onOpenClockFocus={() => openClock('focus')}
          />
        )}
        {activeTab === 'tomorrow' && (
          <TomorrowView now={now} initialDateKey={tomorrowTargetDate} />
        )}
        {activeTab === 'inbox' && <InboxView now={now} />}
        {activeTab === 'review' && (
          <ReviewView now={now} initialDateKey={reviewTargetDate} />
        )}
        {activeTab === 'settings' && <SettingsView />}

        <ShutdownModal
          open={shutdownDates !== null}
          dates={shutdownDates ?? [todayKey]}
          onClose={() => setShutdownDates(null)}
          onFinished={(wentToToday) => {
            setShutdownDates(null);
            setActiveTab(wentToToday ? 'today' : 'tomorrow');
          }}
        />
      </AppShell>

      <FullscreenClockOverlay
        open={clockOpen}
        initialMode={clockInitialMode}
        activeTask={activeTask}
        todayProgressPercent={todayProgressPercent}
        onCompleteTask={toggleTaskDone}
        onClose={() => setClockOpen(false)}
      />

      <QuickCaptureModal
        open={quickCaptureOpen}
        defaultTarget={quickCaptureTarget}
        onClose={(submitted) => {
          setQuickCaptureOpen(false);
          window.planDesktop?.finishQuickCapture?.(Boolean(submitted));
        }}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigateTab={(tab) => {
          setTomorrowTargetDate(null);
          setReviewTargetDate(null);
          setActiveTab(tab);
        }}
        onJumpToFutureDate={(dateKey) => {
          setTomorrowTargetDate(dateKey);
          setActiveTab('tomorrow');
        }}
        onJumpToReviewDate={(dateKey) => {
          setReviewTargetDate(dateKey);
          setActiveTab('review');
        }}
        onOpenQuickCapture={() => openQuickCapture()}
        onOpenShutdown={() => setShutdownDates([todayKey])}
        onOpenClock={() => openClock()}
      />
    </>
  );
}

export default App;
