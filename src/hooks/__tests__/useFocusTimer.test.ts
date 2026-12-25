import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryPlanRepository } from '@/storage/indexedDbAdapter';
import { setPlanRepository, usePlanStore } from '@/store/usePlanStore';
import {
  getRemainingEstimateMinutes,
  useFocusTimerStore,
} from '@/hooks/useFocusTimer';

describe('useFocusTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T10:00:00.000Z'));
    try {
      window.localStorage?.removeItem?.('plantodo_focus_timer_v1');
    } catch {
      // Node 26 jsdom without --localstorage-file
    }
    setPlanRepository(new MemoryPlanRepository());
    usePlanStore.getState().resetStoreForTests();
    useFocusTimerStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.planDesktop;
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

  it('keeps Pomodoro 25m preset active and bound to the task instead of reverting to remaining estimate', () => {
    const timer = useFocusTimerStore.getState();
    timer.selectPreset('pomodoro', 'task_1', 55);
    expect(useFocusTimerStore.getState().preset).toBe('pomodoro');
    expect(useFocusTimerStore.getState().taskId).toBe('task_1');
    expect(useFocusTimerStore.getState().targetSeconds).toBe(25 * 60);

    // Starting focus for a different task while pomodoro preset is selected preserves 25m
    useFocusTimerStore.getState().startForTask('task_2', 90, 'countdown', 'pomodoro');
    expect(useFocusTimerStore.getState().targetSeconds).toBe(25 * 60);
    expect(useFocusTimerStore.getState().preset).toBe('pomodoro');
    expect(useFocusTimerStore.getState().running).toBe(true);
  });

  it('transitions to ringing on countdown completion, notifies desktop, and supports +5m extension', () => {
    const notifySpy = vi.fn();
    window.planDesktop = {
      isDesktop: true,
      getState: vi.fn(),
      toggleAlwaysOnTop: vi.fn(),
      toggleMiniMode: vi.fn(),
      toggleFullScreen: vi.fn(),
      setFullScreen: vi.fn(),
      syncTheme: vi.fn(),
      updateTrayTooltip: vi.fn(),
      notify: notifySpy,
      chooseBackupDir: vi.fn(),
      writeAutoBackup: vi.fn(),
      quit: vi.fn(),
      onStateChanged: vi.fn(() => () => {}),
    };

    const store = usePlanStore.getState();
    const added = store.addTask({
      title: '完成接口联调',
      bucket: 'planned',
      plannedDate: '2026-12-25',
      tier: 'core',
      estimatedMinutes: 25,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    useFocusTimerStore.getState().startForTask(added.data.id, 10, 'countdown', 'remaining');
    vi.advanceTimersByTime(10 * 60 * 1000);
    useFocusTimerStore.getState().tick();

    expect(useFocusTimerStore.getState().phase).toBe('ringing');
    expect(useFocusTimerStore.getState().running).toBe(false);
    expect(notifySpy).toHaveBeenCalledTimes(1);
    expect(notifySpy.mock.calls[0][1]).toContain('完成接口联调');
    expect(usePlanStore.getState().tasks.find((t) => t.id === added.data.id)?.actualMinutes).toBe(10);

    // Extend by 5 minutes and finish extension
    useFocusTimerStore.getState().extendMinutes(5, added.data.id);
    expect(useFocusTimerStore.getState().phase).toBe('focus');
    expect(useFocusTimerStore.getState().running).toBe(true);
    expect(useFocusTimerStore.getState().targetSeconds).toBe(5 * 60);

    vi.advanceTimersByTime(5 * 60 * 1000);
    useFocusTimerStore.getState().tick();
    expect(useFocusTimerStore.getState().phase).toBe('ringing');
    expect(usePlanStore.getState().tasks.find((t) => t.id === added.data.id)?.actualMinutes).toBe(15);
  });

  it('isolates break timer so break minutes never pollute task actualMinutes', () => {
    const store = usePlanStore.getState();
    const added = store.addTask({
      title: '撰写文档',
      bucket: 'planned',
      plannedDate: '2026-12-25',
      tier: 'core',
      estimatedMinutes: 30,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    useFocusTimerStore.getState().startForTask(added.data.id, 5, 'countdown', 'remaining');
    vi.advanceTimersByTime(5 * 60 * 1000);
    useFocusTimerStore.getState().tick();
    expect(usePlanStore.getState().tasks.find((t) => t.id === added.data.id)?.actualMinutes).toBe(5);

    // Start 5m break, advance 2m and pause, then resume and complete break
    useFocusTimerStore.getState().startBreak(5);
    expect(useFocusTimerStore.getState().phase).toBe('break');
    vi.advanceTimersByTime(2 * 60 * 1000);
    useFocusTimerStore.getState().pause();
    expect(usePlanStore.getState().tasks.find((t) => t.id === added.data.id)?.actualMinutes).toBe(5);

    useFocusTimerStore.getState().toggleRun();
    vi.advanceTimersByTime(3 * 60 * 1000);
    useFocusTimerStore.getState().tick();
    expect(useFocusTimerStore.getState().phase).toBe('focus');
    expect(useFocusTimerStore.getState().running).toBe(false);
    expect(usePlanStore.getState().tasks.find((t) => t.id === added.data.id)?.actualMinutes).toBe(5);
  });
});
