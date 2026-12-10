import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryPlanRepository } from '@/storage/indexedDbAdapter';
import { setPlanRepository, usePlanStore } from '@/store/usePlanStore';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';

describe('useFocusTimer', () => {
  beforeEach(() => {
    try {
      window.localStorage?.removeItem?.('plantodo_focus_timer_v1');
    } catch {
      // Node 26 jsdom without --localstorage-file
    }
    setPlanRepository(new MemoryPlanRepository());
    usePlanStore.getState().resetStoreForTests();
    useFocusTimerStore.getState().reset();
  });

  it('computes remaining estimate minutes without 60-minute truncation', () => {
    expect(getRemainingEstimateMinutes({ estimatedMinutes: 90, actualMinutes: 35 })).toBe(55);
    expect(getRemainingEstimateMinutes({ estimatedMinutes: 120, actualMinutes: 0 })).toBe(120);
    expect(getRemainingEstimateMinutes({ estimatedMinutes: 30, actualMinutes: 30 })).toBe(30);
  });

  it('automatically stops running timer when task is checked off from task list', () => {
    const store = usePlanStore.getState();
    const added = store.addTask({
      title: 'Deep work',
      bucket: 'planned',
      plannedDate: '2026-12-10',
      tier: 'core',
      estimatedMinutes: 90,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    useFocusTimerStore.getState().startForTask(added.data.id, 90, 'countdown');
    expect(useFocusTimerStore.getState().running).toBe(true);
    expect(useFocusTimerStore.getState().taskId).toBe(added.data.id);

    // Check off directly in store (as if clicking TaskRow checkbox)
    store.toggleTaskDone(added.data.id);
    expect(useFocusTimerStore.getState().running).toBe(false);
    expect(useFocusTimerStore.getState().taskId).toBeNull();
  });
});
