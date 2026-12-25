import { useEffect, useRef, useState } from 'react';
import { usePlanStore } from '@/store/usePlanStore';
import { useFocusTimerStore } from '@/hooks/useFocusTimer';
import {
  formatSecondsClock,
  formatTimeHHMM,
  getLocalDateKey,
} from '@/utils/date';

function sendBrowserNotification(title: string, body: string): void {
  if (
    typeof window !== 'undefined' &&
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

export function useClockAndAlerts(): Date {
  const [now, setNow] = useState<Date>(() => new Date());
  const firedRef = useRef<Set<string>>(new Set());

  const tasks = usePlanStore((s) => s.tasks);
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const settings = usePlanStore((s) => s.settings);
  const pushToast = usePlanStore((s) => s.pushToast);

  const timerRunning = useFocusTimerStore((s) => s.running);
  const timerTaskId = useFocusTimerStore((s) => s.taskId);
  const timerMode = useFocusTimerStore((s) => s.mode);
  const timerPhase = useFocusTimerStore((s) => s.phase);
  const timerTarget = useFocusTimerStore((s) => s.targetSeconds);
  const timerElapsed = useFocusTimerStore((s) => s.elapsedSeconds);

  // Sync light / dark / system theme
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDark ? '#111513' : '#FAF8F4');
      }
      window.planDesktop?.syncTheme(settings.theme, isDark);
    };
    applyTheme();
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', applyTheme);
    return () => media?.removeEventListener?.('change', applyTheme);
  }, [settings.theme]);

  // Minute ticker for daytime pacing & scheduled alerts
  useEffect(() => {
    const updateClock = () => setNow(new Date());
    const interval = window.setInterval(updateClock, 30_000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  // Check scheduled midday / afternoon / shutdown reminders
  useEffect(() => {
    const todayKey = getLocalDateKey(now);
    const hhmm = formatTimeHHMM(now);
    const todayTasks = tasks.filter(
      (t) => t.bucket === 'planned' && t.plannedDate === todayKey && t.status !== 'dropped'
    );
    const remaining = todayTasks.filter((t) => t.status === 'todo');

    if (settings.checkinTimes.includes(hhmm) && remaining.length > 0) {
      const fireKey = `${todayKey}:checkin:${hhmm}`;
      if (!firedRef.current.has(fireKey)) {
        firedRef.current.add(fireKey);
        const doneCount = todayTasks.length - remaining.length;
        const msg = `进度核对（${hhmm}）：今日已完成 ${doneCount}/${todayTasks.length} 项，还有 ${remaining.length} 项待推进。`;
        pushToast(msg, 'warn');
        if (settings.notificationsEnabled) {
          sendBrowserNotification('PlanTodo · 进度核对', msg);
        }
      }
    }

    if (
      settings.shutdownReminderTime === hhmm &&
      !dayPlans[todayKey]?.closedOut &&
      todayTasks.length > 0
    ) {
      const fireKey = `${todayKey}:shutdown:${hhmm}`;
      if (!firedRef.current.has(fireKey)) {
        firedRef.current.add(fireKey);
        const msg = '到了晚间收尾时间：花 30 秒核对今天并规划明天吧。';
        pushToast(msg, 'info');
        if (settings.notificationsEnabled) {
          sendBrowserNotification('PlanTodo · 晚间收尾提醒', msg);
        }
      }
    }
  }, [now, tasks, dayPlans, settings, pushToast]);

  // Sync browser tab title with focus timer or daily progress
  useEffect(() => {
    const todayKey = getLocalDateKey(now);
    if (timerPhase === 'break' && timerRunning) {
      const clock = formatSecondsClock(Math.max(0, timerTarget - timerElapsed));
      const title = `[${clock}] 番茄休息中 · PlanTodo`;
      document.title = title;
      window.planDesktop?.updateTrayTooltip(title);
      return;
    }

    if (timerPhase === 'ringing' && timerTaskId) {
      const focusTask = tasks.find((t) => t.id === timerTaskId);
      const label = focusTask ? focusTask.title.slice(0, 16) : '本轮专注';
      const title = `[已到点] ${label} · PlanTodo`;
      document.title = title;
      window.planDesktop?.updateTrayTooltip(title);
      return;
    }

    if (timerRunning && timerTaskId) {
      const focusTask = tasks.find((t) => t.id === timerTaskId);
      const displaySec =
        timerMode === 'countdown'
          ? Math.max(0, timerTarget - timerElapsed)
          : timerElapsed;
      const clock = formatSecondsClock(displaySec);
      const label = focusTask ? focusTask.title.slice(0, 16) : '专注中';
      const title = `[${clock}] ${label} · PlanTodo`;
      document.title = title;
      window.planDesktop?.updateTrayTooltip(title);
      return;
    }

    const todayTasks = tasks.filter(
      (t) => t.bucket === 'planned' && t.plannedDate === todayKey && t.status !== 'dropped'
    );
    if (todayTasks.length > 0) {
      const done = todayTasks.filter((t) => t.status === 'done').length;
      const title = `(${done}/${todayTasks.length}) 今日 · PlanTodo`;
      document.title = title;
      window.planDesktop?.updateTrayTooltip(title);
    } else {
      const title = 'PlanTodo · 日计';
      document.title = title;
      window.planDesktop?.updateTrayTooltip(title);
    }
  }, [now, tasks, timerRunning, timerTaskId, timerMode, timerPhase, timerTarget, timerElapsed]);

  return now;
}
