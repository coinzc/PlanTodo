import { useCallback, useEffect, useState } from 'react';
import type { NavTab } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import { useClockAndAlerts } from '@/hooks/useClockAndAlerts';
import { useFocusTimerTicker } from '@/hooks/useFocusTimer';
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
import { ShutdownModal } from '@/components/shutdown/ShutdownModal';
import { FullscreenClockOverlay } from '@/components/clock/FullscreenClockOverlay';
import type { ClockMode } from '@/components/clock/clockThemes';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [shutdownDates, setShutdownDates] = useState<string[] | null>(null);
  const [miniMode, setMiniMode] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);
  const [clockInitialMode, setClockInitialMode] = useState<ClockMode | undefined>(
    undefined
  );

  const hydrated = usePlanStore((s) => s.hydrated);
  const hydrate = usePlanStore((s) => s.hydrate);
  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const settings = usePlanStore((s) => s.settings);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const bridge = window.planDesktop;
    if (!bridge) return;
    void bridge.getState().then((s) => setMiniMode(Boolean(s.miniMode)));
    return bridge.onStateChanged((s) => setMiniMode(Boolean(s.miniMode)));
  }, []);

  const openClock = useCallback((mode?: ClockMode) => {
    setClockInitialMode(mode);
    setClockOpen(true);
  }, []);

  useFocusTimerTicker();
  const now = useClockAndAlerts();
  useKeyboardShortcuts(activeTab, setActiveTab, () => openClock(), miniMode || clockOpen);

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
        onCompleteTask={toggleTaskDone}
        onExitMini={() => void window.planDesktop?.toggleMiniMode()}
      />
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onOpenShutdown={() => setShutdownDates([todayKey])}
        onOpenClock={() => openClock()}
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
        {activeTab === 'tomorrow' && <TomorrowView now={now} />}
        {activeTab === 'inbox' && <InboxView now={now} />}
        {activeTab === 'review' && <ReviewView now={now} />}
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
    </>
  );
}

export default App;
