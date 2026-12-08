import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryPlanRepository } from '@/storage/indexedDbAdapter';
import { setPlanRepository, usePlanStore } from '@/store/usePlanStore';

describe('usePlanStore core domain rules', () => {
  beforeEach(() => {
    setPlanRepository(new MemoryPlanRepository());
    usePlanStore.getState().resetStoreForTests();
  });

  it('enforces hard cap of 3 core tasks per day and supports atomic swap', () => {
    const store = usePlanStore.getState();
    const date = '2026-12-09';

    const r1 = store.addTask({ title: 'Core 1', bucket: 'planned', plannedDate: date, tier: 'core' });
    const r2 = store.addTask({ title: 'Core 2', bucket: 'planned', plannedDate: date, tier: 'core' });
    const r3 = store.addTask({ title: 'Core 3', bucket: 'planned', plannedDate: date, tier: 'core' });
    const r4 = store.addTask({ title: 'Core 4', bucket: 'planned', plannedDate: date, tier: 'core' });

    expect(r1.ok && r2.ok && r3.ok).toBe(true);
    expect(r4.ok).toBe(false);
    if (!r4.ok) {
      expect(r4.reason).toBe('CORE_LIMIT_REACHED');
    }

    const opt = store.addTask({ title: 'Optional 1', bucket: 'planned', plannedDate: date, tier: 'optional' });
    expect(opt.ok).toBe(true);
    if (opt.ok && r1.ok) {
      const swapRes = store.swapCoreTask(opt.data.id, r1.data.id);
      expect(swapRes.ok).toBe(true);

      const tasks = usePlanStore.getState().tasks;
      expect(tasks.find((t) => t.id === r1.data.id)?.tier).toBe('optional');
      expect(tasks.find((t) => t.id === opt.data.id)?.tier).toBe('core');
    }
  });

  it('auto-advances active focus task when current task is completed', () => {
    const store = usePlanStore.getState();
    const date = '2026-12-08';

    const t1 = store.addTask({ title: 'First', bucket: 'planned', plannedDate: date, tier: 'core' });
    const t2 = store.addTask({ title: 'Second', bucket: 'planned', plannedDate: date, tier: 'core' });
    expect(t1.ok && t2.ok).toBe(true);

    if (t1.ok && t2.ok) {
      expect(usePlanStore.getState().dayPlans[date].activeTaskId).toBe(t1.data.id);
      store.toggleTaskDone(t1.data.id);
      expect(usePlanStore.getState().dayPlans[date].activeTaskId).toBe(t2.data.id);
    }
  });

  it('executes shutdown triage atomically and detects unclosed past days', () => {
    const store = usePlanStore.getState();
    const yesterday = '2026-12-07';
    const today = '2026-12-08';

    const doneTask = store.addTask({ title: 'Done yesterday', bucket: 'planned', plannedDate: yesterday, tier: 'core', estimatedMinutes: 60 });
    const moveTask = store.addTask({ title: 'Move me', bucket: 'planned', plannedDate: yesterday, tier: 'core', estimatedMinutes: 90 });
    const inboxTask = store.addTask({ title: 'Back to inbox', bucket: 'planned', plannedDate: yesterday, tier: 'optional', estimatedMinutes: 30 });
    const dropTask = store.addTask({ title: 'Drop me', bucket: 'planned', plannedDate: yesterday, tier: 'optional', estimatedMinutes: 30 });

    if (doneTask.ok) store.toggleTaskDone(doneTask.data.id);

    // Before shutdown, yesterday is detected as unclosed
    expect(usePlanStore.getState().getUnclosedPastDate(today)).toBe(yesterday);

    if (moveTask.ok && inboxTask.ok && dropTask.ok) {
      const review = store.completeShutdown({
        date: yesterday,
        decisions: {
          [moveTask.data.id]: 'move_tomorrow',
          [inboxTask.data.id]: 'to_inbox',
          [dropTask.data.id]: 'drop',
        },
        reasons: ['overestimated'],
        note: '高估了时间',
      });

      expect(review.completedCount).toBe(1);
      expect(review.plannedCount).toBe(4);
      expect(usePlanStore.getState().dayPlans[yesterday].closedOut).toBe(true);
      expect(usePlanStore.getState().getUnclosedPastDate(today)).toBeNull();

      const updatedTasks = usePlanStore.getState().tasks;
      const moved = updatedTasks.find((t) => t.id === moveTask.data.id);
      expect(moved?.plannedDate).toBe(today);
      expect(moved?.postponedCount).toBe(1);

      const boxed = updatedTasks.find((t) => t.id === inboxTask.data.id);
      expect(boxed?.bucket).toBe('inbox');
      expect(boxed?.plannedDate).toBeNull();

      const dropped = updatedTasks.find((t) => t.id === dropTask.data.id);
      expect(dropped?.status).toBe('dropped');
    }
  });

  it('round-trips JSON export and import safely and rejects invalid JSON', () => {
    const store = usePlanStore.getState();
    const t = store.addTask({ title: 'Persisted item', bucket: 'inbox', estimatedMinutes: 45 });
    expect(t.ok).toBe(true);

    const json = store.exportJson();
    store.resetStoreForTests();
    expect(usePlanStore.getState().tasks).toHaveLength(0);

    store.importJson(json);
    expect(usePlanStore.getState().tasks).toHaveLength(1);
    expect(usePlanStore.getState().tasks[0].title).toBe('Persisted item');

    expect(() => store.importJson('{ invalid json')).toThrow();
  });
});
