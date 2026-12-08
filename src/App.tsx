import { useEffect, useState } from 'react';
import type { NavTab } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { useClockAndAlerts } from '@/hooks/useClockAndAlerts';
import { useFocusTimerTicker } from '@/hooks/useFocusTimer';
import { getLocalDateKey, getTomorrowDateKey } from '@/utils/date';
import { AppShell } from '@/components/layout/AppShell';
import { TodayView } from '@/components/today/TodayView';
import { TomorrowView } from '@/components/tomorrow/TomorrowView';
import { InboxView } from '@/components/inbox/InboxView';
import { ReviewView } from '@/components/review/ReviewView';
import { SettingsView } from '@/components/settings/SettingsView';
import { ShutdownModal } from '@/components/shutdown/ShutdownModal';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [shutdownDateKey, setShutdownDateKey] = useState<string | null>(null);

  const hydrated = usePlanStore((s) => s.hydrated);
  const hydrate = usePlanStore((s) => s.hydrate);
  const tasks = usePlanStore((s) => s.tasks);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useFocusTimerTicker();
  const now = useClockAndAlerts();
  const todayKey = getLocalDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);

  const counts = {
    todayTodo: tasks.filter(
      (t) => t.bucket === 'planned' && t.plannedDate === todayKey && t.status === 'todo'
    ).length,
    tomorrowTotal: tasks.filter(
      (t) => t.bucket === 'planned' && t.plannedDate === tomorrowKey && t.status !== 'dropped'
    ).length,
    inboxTodo: tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo').length,
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="font-editorial text-sm" style={{ color: 'var(--ink-muted)' }}>
          正在读取本地计划...
        </p>
      </div>
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      onOpenShutdown={() => setShutdownDateKey(todayKey)}
      counts={counts}
    >
      {activeTab === 'today' && (
        <TodayView
          now={now}
          onGoTomorrow={() => setActiveTab('tomorrow')}
          onOpenShutdown={(dateKey) => setShutdownDateKey(dateKey ?? todayKey)}
        />
      )}
      {activeTab === 'tomorrow' && <TomorrowView now={now} />}
      {activeTab === 'inbox' && <InboxView now={now} />}
      {activeTab === 'review' && <ReviewView now={now} />}
      {activeTab === 'settings' && <SettingsView />}

      <ShutdownModal
        open={shutdownDateKey !== null}
        dateKey={shutdownDateKey ?? todayKey}
        onClose={() => setShutdownDateKey(null)}
        onFinishedGoTomorrow={() => {
          setShutdownDateKey(null);
          setActiveTab('tomorrow');
        }}
      />
    </AppShell>
  );
}

export default App;
