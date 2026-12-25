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

  it('supports undo after deleting a task', () => {
    const store = usePlanStore.getState();
    const added = store.addTask({ title: 'Accidental delete', bucket: 'inbox', estimatedMinutes: 30 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    store.deleteTask(added.data.id);
    expect(usePlanStore.getState().tasks).toHaveLength(0);
    expect(usePlanStore.getState().toasts.some((t) => t.action?.label === '撤销')).toBe(true);

    const undone = usePlanStore.getState().undo();
    expect(undone).toBe(true);
    expect(usePlanStore.getState().tasks).toHaveLength(1);
    expect(usePlanStore.getState().tasks[0].title).toBe('Accidental delete');
  });

  it('reorders tasks and enforces core limit when dragging across tiers', () => {
    const store = usePlanStore.getState();
    const date = '2026-12-10';
    const c1 = store.addTask({ title: 'C1', bucket: 'planned', plannedDate: date, tier: 'core' });
    const c2 = store.addTask({ title: 'C2', bucket: 'planned', plannedDate: date, tier: 'core' });
    const c3 = store.addTask({ title: 'C3', bucket: 'planned', plannedDate: date, tier: 'core' });
    const o1 = store.addTask({ title: 'O1', bucket: 'planned', plannedDate: date, tier: 'optional' });

    if (c1.ok && c2.ok && c3.ok && o1.ok) {
      const reorderWithin = store.reorderTask(c3.data.id, c1.data.id, 'core');
      expect(reorderWithin.ok).toBe(true);
      const afterOrder = usePlanStore
        .getState()
        .tasks.filter((t) => t.tier === 'core')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((t) => t.title);
      expect(afterOrder).toEqual(['C3', 'C1', 'C2']);

      // Dragging optional into full 3/3 core must fail with CORE_LIMIT_REACHED
      const blocked = store.reorderTask(o1.data.id, c1.data.id, 'core');
      expect(blocked.ok).toBe(false);
      if (!blocked.ok) expect(blocked.reason).toBe('CORE_LIMIT_REACHED');
    }
  });

  it('supports multi-day catchup shutdown, closed review auto-sync, and routine templates', () => {
    const store = usePlanStore.getState();
    const d1 = '2026-12-07';
    const d2 = '2026-12-08';
    const today = '2026-12-09';

    const t1 = store.addTask({ title: 'Sat task', bucket: 'planned', plannedDate: d1, tier: 'core', estimatedMinutes: 60 });
    const t2 = store.addTask({ title: 'Sun task', bucket: 'planned', plannedDate: d2, tier: 'optional', estimatedMinutes: 30 });
    expect(usePlanStore.getState().getUnclosedPastDates(today)).toEqual([d1, d2]);

    if (t1.ok && t2.ok) {
      store.completeMultiDayShutdown({
        dates: [d1, d2],
        targetDate: today,
        decisions: {
          [t1.data.id]: 'move_tomorrow',
          [t2.data.id]: 'drop',
        },
        reasons: ['interrupted'],
        note: '周末补收尾',
      });
      expect(usePlanStore.getState().getUnclosedPastDates(today)).toEqual([]);
      expect(usePlanStore.getState().tasks.find((t) => t.id === t1.data.id)?.plannedDate).toBe(today);
      // Multi-day catchup should only attach reasons/note to the latest date instead of duplicating across all days
      const revD1 = usePlanStore.getState().reviews.find((r) => r.date === d1);
      const revD2 = usePlanStore.getState().reviews.find((r) => r.date === d2);
      expect(revD1?.reasons).toEqual([]);
      expect(revD1?.note).toBe('');
      expect(revD2?.reasons).toEqual(['interrupted']);
      expect(revD2?.note).toBe('周末补收尾');
    }

    // Closed-out review auto-sync (adding & completing a task after today is closed out)
    store.completeShutdown({ date: today, decisions: {}, reasons: [], note: '' });
    const postCloseTask = store.addTask({ title: 'Late evening item', bucket: 'planned', plannedDate: today, tier: 'core', estimatedMinutes: 60 });
    if (postCloseTask.ok) {
      store.toggleTaskDone(postCloseTask.data.id);
      const rev = usePlanStore.getState().reviews.find((r) => r.date === today);
      expect(rev?.completedCount).toBe(1);
    }

    // Routine templates
    const rtn = store.addRoutine({ title: '晨间阅读', estimatedMinutes: 30, defaultTier: 'optional' });
    expect(rtn.ok).toBe(true);
    if (rtn.ok) {
      expect(store.updateRoutine(rtn.data.id, { title: '晨间深度阅读', estimatedMinutes: 45 }).ok).toBe(true);
      const applied = store.applyRoutineToDate(rtn.data.id, '2026-12-10');
      expect(applied.ok).toBe(true);
      expect(
        usePlanStore.getState().tasks.some((t) => t.plannedDate === '2026-12-10' && t.title === '晨间深度阅读' && t.estimatedMinutes === 45)
      ).toBe(true);
    }
  });

  it('tracks scheduledStart with undo and prompts/records actualMinutes source on completion', () => {
    const store = usePlanStore.getState();
    const res = store.addTask({
      title: '完成无计时任务',
      bucket: 'planned',
      plannedDate: '2026-12-13',
      tier: 'core',
      estimatedMinutes: 30,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const id = res.data.id;
    expect(store.scheduleTask(id, '14:30').ok).toBe(true);
    expect(usePlanStore.getState().tasks.find((t) => t.id === id)?.scheduledStart).toBe('14:30');

    store.undo();
    expect(usePlanStore.getState().tasks.find((t) => t.id === id)?.scheduledStart).toBeUndefined();

    // Completing with actualMinutes === 0 sets pendingActualPromptTaskId
    store.toggleTaskDone(id);
    expect(usePlanStore.getState().pendingActualPromptTaskId).toBe(id);

    store.setActualMinutes(id, 45, 'manual');
    const updated = usePlanStore.getState().tasks.find((t) => t.id === id);
    expect(updated?.actualMinutes).toBe(45);
    expect(updated?.actualSource).toBe('manual');
    expect(usePlanStore.getState().pendingActualPromptTaskId).toBeNull();

    // Split postponed task into smaller actionable steps and verify undo
    const big = store.addTask({
      title: '完成季度大汇报',
      bucket: 'planned',
      plannedDate: '2026-12-13',
      tier: 'core',
      estimatedMinutes: 90,
    });
    expect(big.ok).toBe(true);
    if (!big.ok) return;

    const splitRes = store.splitTask(big.data.id, ['拉取季度核心指标数据', '撰写 3 页结论摘要']);
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok) return;

    expect(splitRes.data).toHaveLength(2);
    expect(splitRes.data[0].splitFromId).toBe(big.data.id);
    expect(splitRes.data[0].tier).toBe('core');
    expect(splitRes.data[1].tier).toBe('optional');
    expect(usePlanStore.getState().tasks.find((t) => t.id === big.data.id)?.status).toBe('dropped');

    store.undo();
    expect(usePlanStore.getState().tasks.find((t) => t.id === big.data.id)?.status).toBe('todo');
    expect(usePlanStore.getState().tasks.filter((t) => t.splitFromId === big.data.id)).toHaveLength(0);
  });

  it('batch-applies weekday-matching routines with defaultScheduledStart idempotently and reschedules without postponing', () => {
    const store = usePlanStore.getState();
    // 2026-12-21 is Monday (1), 2026-12-26 is Saturday (6)
    const monday = '2026-12-21';
    const saturday = '2026-12-26';

    const r1 = store.addRoutine({
      title: '工作日晨间同步',
      estimatedMinutes: 30,
      defaultTier: 'optional',
      daysOfWeek: [1, 2, 3, 4, 5],
      defaultScheduledStart: '09:30',
    });
    const r2 = store.addRoutine({
      title: '周末整理复盘',
      estimatedMinutes: 45,
      defaultTier: 'optional',
      daysOfWeek: [0, 6],
    });
    expect(r1.ok && r2.ok).toBe(true);

    const firstBatch = store.applyMatchingRoutinesToDate(monday);
    expect(firstBatch.addedCount).toBe(1);
    expect(firstBatch.totalMinutes).toBe(30);

    const mondayTasks = usePlanStore
      .getState()
      .tasks.filter((t) => t.plannedDate === monday);
    expect(mondayTasks).toHaveLength(1);
    expect(mondayTasks[0].title).toBe('工作日晨间同步');
    expect(mondayTasks[0].scheduledStart).toBe('09:30');

    // Second click on same day should be idempotent (no duplicates)
    const secondBatch = store.applyMatchingRoutinesToDate(monday);
    expect(secondBatch.addedCount).toBe(0);

    // Voluntary reschedule to Saturday must NOT increment postponedCount
    const moveRes = store.moveTaskToDate(mondayTasks[0].id, saturday, 'optional');
    expect(moveRes.ok).toBe(true);
    const moved = usePlanStore.getState().tasks.find((t) => t.id === mondayTasks[0].id);
    expect(moved?.plannedDate).toBe(saturday);
    expect(moved?.postponedCount).toBe(0);
  });
});
