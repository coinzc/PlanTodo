import { useEffect } from 'react';
import type { NavTab } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';
import { getLocalDateKey } from '@/utils/date';

const TAB_KEYS: Record<string, NavTab> = {
  '1': 'today',
  '2': 'tomorrow',
  '3': 'inbox',
  '4': 'review',
  '5': 'settings',
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function useKeyboardShortcuts(
  activeTab: NavTab,
  onChangeTab: (tab: NavTab) => void,
  onOpenClock: () => void,
  disabled = false,
  onOpenQuickCapture?: () => void,
  onOpenCommandPalette?: () => void
): void {
  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      // Command & History Search Palette (Ctrl+K / Cmd+K) works anywhere except inside open modal
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'k' &&
        onOpenCommandPalette
      ) {
        if (document.querySelector('[role="dialog"]')) return;
        e.preventDefault();
        onOpenCommandPalette();
        return;
      }

      // Undo shortcut (Ctrl+Z / Cmd+Z) works when not typing inside a text field
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z'
      ) {
        if (isEditableElement(e.target)) return;
        const undone = usePlanStore.getState().undo();
        if (undone) {
          e.preventDefault();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableElement(e.target)) return;
      if (
        document.querySelector(
          '[role="dialog"], [data-testid="actual-time-prompt"]'
        )
      ) {
        return;
      }

      // 1-5 tab switching
      const targetTab = TAB_KEYS[e.key];
      if (targetTab) {
        e.preventDefault();
        onChangeTab(targetTab);
        return;
      }

      // C opens fullscreen clock overlay
      if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        onOpenClock();
        return;
      }

      // Q opens global quick capture modal
      if (e.key.toLowerCase() === 'q' && onOpenQuickCapture) {
        e.preventDefault();
        onOpenQuickCapture();
        return;
      }

      // '/' or 'n' focuses the inline task composer on the current page
      if (e.key === '/' || e.key.toLowerCase() === 'n') {
        const input = document.querySelector<HTMLInputElement>(
          '[data-composer-input="true"]'
        );
        if (input) {
          e.preventDefault();
          input.focus();
        }
        return;
      }

      // Space toggles focus or break timer on Today
      if (e.code === 'Space' && activeTab === 'today') {
        const timer = useFocusTimerStore.getState();
        if (timer.phase === 'break') {
          e.preventDefault();
          timer.toggleRun();
          return;
        }
        const state = usePlanStore.getState();
        const todayKey = getLocalDateKey();
        const remaining = sortTasksByOrder(
          state.tasks.filter(
            (t) =>
              t.bucket === 'planned' &&
              t.plannedDate === todayKey &&
              t.status === 'todo'
          )
        ).sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));
        const activeTask =
          remaining.find((t) => t.id === state.dayPlans[todayKey]?.activeTaskId) ??
          remaining[0];
        if (!activeTask) return;

        e.preventDefault();
        const remainingMin = getRemainingEstimateMinutes(activeTask);
        const startMin = timer.preset === 'pomodoro' ? 25 : remainingMin;
        if (timer.taskId !== activeTask.id) {
          timer.startForTask(activeTask.id, startMin, timer.mode, timer.preset);
        } else {
          timer.toggleRun(activeTask.id, startMin);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    onChangeTab,
    onOpenClock,
    onOpenQuickCapture,
    onOpenCommandPalette,
    disabled,
  ]);
}
