import { create } from 'zustand';
import {
  DEFAULT_SETTINGS,
  MAX_CORE_TASKS,
  createInitialPlanData,
  type ActualTimeSource,
  type DayPlan,
  type DayReview,
  type LocalSnapshotRecord,
  type PlanData,
  type RoutineTemplate,
  type ShutdownDecision,
  type Task,
  type TaskBucket,
  type TaskKind,
  type TaskTier,
  type UnfinishedReason,
  type UserSettings,
} from '@/types/domain';
import type { ParsedCalendarEvent } from '@/utils/icsParser';
import { defaultPlanRepository } from '@/storage/indexedDbAdapter';
import { isValidHHMM } from '@/storage/migrations';
import {
  parseBackup,
  serializeBackup,
  type PlanRepository,
} from '@/storage/repository';
import { buildDemoPlanData } from '@/storage/demoData';
import { addDays, createId, getLocalDateKey } from '@/utils/date';
import { getPendingMatchingRoutines, sanitizeDaysOfWeek } from '@/utils/routines';

export type ToastTone = 'info' | 'success' | 'warn';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

export interface UndoEntry {
  label: string;
  tasks: Task[];
  dayPlans: Record<string, DayPlan>;
  reviews: DayReview[];
}

export type MutationResult<T = void> =
  | ([T] extends [void] ? { ok: true } : { ok: true; data: T })
  | { ok: false; reason: 'CORE_LIMIT_REACHED' | 'NOT_FOUND' | 'INVALID' };

type TaskFinalizedListener = (taskId: string, flushMinutes: boolean) => void;
const taskFinalizedListeners = new Set<TaskFinalizedListener>();

export function onTaskFinalized(listener: TaskFinalizedListener): () => void {
  taskFinalizedListeners.add(listener);
  return () => taskFinalizedListeners.delete(listener);
}

function notifyTaskFinalized(taskId: string, flushMinutes: boolean): void {
  for (const listener of taskFinalizedListeners) {
    listener(taskId, flushMinutes);
  }
}

let activeRepository: PlanRepository = defaultPlanRepository;

export function setPlanRepository(repo: PlanRepository): void {
  activeRepository = repo;
}

function normalizeSortOrder(tasks: Task[]): Task[] {
  return tasks.map((t, index) =>
    typeof t.sortOrder === 'number' ? t : { ...t, sortOrder: index }
  );
}

export function sortTasksByOrder(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

function nextSortOrder(tasks: Task[]): number {
  let max = -1;
  for (const t of tasks) {
    if (typeof t.sortOrder === 'number' && t.sortOrder > max) {
      max = t.sortOrder;
    }
  }
  return max + 1;
}

function extractPlanData(state: PlanStore): PlanData {
  return {
    tasks: state.tasks,
    dayPlans: state.dayPlans,
    reviews: state.reviews,
    routines: state.routines,
    settings: state.settings,
  };
}

function persistState(state: PlanStore): void {
  void activeRepository.save(extractPlanData(state));
}

function countCoreTasksForDate(
  tasks: Task[],
  dateKey: string,
  excludeTaskId?: string
): number {
  return tasks.filter(
    (t) =>
      t.id !== excludeTaskId &&
      t.bucket === 'planned' &&
      t.plannedDate === dateKey &&
      t.tier === 'core' &&
      t.kind !== 'event' &&
      t.status !== 'dropped'
  ).length;
}

function ensureDayPlan(
  dayPlans: Record<string, DayPlan>,
  dateKey: string,
  defaultBudgetMinutes: number
): DayPlan {
  return (
    dayPlans[dateKey] ?? {
      date: dateKey,
      budgetMinutes: defaultBudgetMinutes,
      activeTaskId: null,
      closedOut: false,
    }
  );
}

function buildReviewMetricsForDate(
  tasks: Task[],
  date: string
): Pick<
  DayReview,
  | 'plannedMinutes'
  | 'completedMinutes'
  | 'actualCompletedMinutes'
  | 'plannedCount'
  | 'completedCount'
  | 'corePlannedCount'
  | 'coreCompletedCount'
> {
  const dayTasks = tasks.filter(
    (t) =>
      t.bucket === 'planned' &&
      t.plannedDate === date &&
      t.kind !== 'event' &&
      t.status !== 'dropped'
  );
  const completedTasks = dayTasks.filter((t) => t.status === 'done');
  const coreTasks = dayTasks.filter((t) => t.tier === 'core');
  const coreCompleted = coreTasks.filter((t) => t.status === 'done');

  const plannedMinutes = dayTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const completedMinutes = completedTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const actualCompletedMinutes = completedTasks.reduce(
    (sum, t) => sum + (t.actualMinutes > 0 ? t.actualMinutes : 0),
    0
  );

  return {
    plannedMinutes,
    completedMinutes,
    actualCompletedMinutes: actualCompletedMinutes > 0 ? actualCompletedMinutes : undefined,
    plannedCount: dayTasks.length,
    completedCount: completedTasks.length,
    corePlannedCount: coreTasks.length,
    coreCompletedCount: coreCompleted.length,
  };
}

/**
 * If a closed-out day's tasks are modified after shutdown, keep its DayReview synchronized.
 */
function syncClosedReviewIfNeeded(
  reviews: DayReview[],
  dayPlans: Record<string, DayPlan>,
  tasks: Task[],
  dateKey: string | null | undefined
): DayReview[] {
  if (!dateKey || !dayPlans[dateKey]?.closedOut) return reviews;
  const idx = reviews.findIndex((r) => r.date === dateKey);
  if (idx === -1) return reviews;
  const fresh = buildReviewMetricsForDate(tasks, dateKey);
  const next = [...reviews];
  next[idx] = { ...next[idx], ...fresh };
  return next;
}

export interface AddTaskInput {
  title: string;
  bucket: TaskBucket;
  plannedDate?: string | null;
  tier?: TaskTier;
  estimatedMinutes?: number;
  scheduledStart?: string | null;
  kind?: TaskKind;
}

export interface AddRoutineInput {
  title: string;
  estimatedMinutes: number;
  defaultTier?: TaskTier;
  daysOfWeek?: number[];
  defaultScheduledStart?: string | null;
}

export interface ShutdownSubmission {
  date: string;
  decisions: Record<string, ShutdownDecision>;
  reasons: UnfinishedReason[];
  note: string;
}

export interface MultiDayShutdownSubmission {
  dates: string[];
  targetDate: string; // Typically today (catchup) or tomorrow
  decisions: Record<string, ShutdownDecision>;
  reasons: UnfinishedReason[];
  note: string;
}

const DEMO_FLAG_KEY = 'plantodo_demo_mode_v1';

function readDemoFlag(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(DEMO_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDemoFlag(flag: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (flag) {
      window.localStorage.setItem(DEMO_FLAG_KEY, '1');
    } else {
      window.localStorage.removeItem(DEMO_FLAG_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface PlanStore extends PlanData {
  hydrated: boolean;
  isDemoMode: boolean;
  toasts: ToastItem[];
  lastUndo: UndoEntry | null;
  snapshots: LocalSnapshotRecord[];
  pendingActualPromptTaskId: string | null;

  hydrate: () => Promise<void>;
  resetStoreForTests: (initial?: Partial<PlanData>) => void;

  addTask: (input: AddTaskInput) => MutationResult<Task>;
  updateTask: (
    taskId: string,
    patch: Partial<
      Pick<
        Task,
        'title' | 'notes' | 'estimatedMinutes' | 'tier' | 'plannedDate' | 'bucket' | 'kind'
      >
    >
  ) => MutationResult;
  importCalendarEvents: (events: ParsedCalendarEvent[]) => {
    addedCount: number;
    skippedCount: number;
  };
  swapCoreTask: (incomingTaskId: string, outgoingCoreTaskId: string) => MutationResult;
  reorderTask: (
    sourceId: string,
    targetId: string,
    targetTier?: TaskTier
  ) => MutationResult;
  toggleTaskDone: (taskId: string) => void;
  dropTask: (taskId: string) => void;
  splitTask: (taskId: string, childTitles: string[]) => MutationResult<Task[]>;
  deleteTask: (taskId: string) => void;
  moveTaskToDate: (
    taskId: string,
    dateKey: string,
    preferredTier?: TaskTier
  ) => MutationResult;
  moveTaskToInbox: (taskId: string) => void;

  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  deleteSubtask: (taskId: string, subtaskId: string) => void;

  setDayBudget: (dateKey: string, budgetMinutes: number) => void;
  setActiveTask: (dateKey: string, taskId: string | null) => void;
  scheduleTask: (taskId: string, scheduledStart: string | null) => MutationResult;
  addActualMinutes: (taskId: string, deltaMinutes: number) => void;
  setActualMinutes: (
    taskId: string,
    minutes: number,
    source?: ActualTimeSource
  ) => void;
  dismissActualPrompt: () => void;

  addRoutine: (input: AddRoutineInput) => MutationResult<RoutineTemplate>;
  updateRoutine: (
    routineId: string,
    patch: Partial<
      Pick<
        RoutineTemplate,
        'title' | 'estimatedMinutes' | 'defaultTier' | 'daysOfWeek' | 'defaultScheduledStart'
      >
    >
  ) => MutationResult;
  deleteRoutine: (routineId: string) => void;
  applyRoutineToDate: (
    routineId: string,
    dateKey: string,
    overrideTier?: TaskTier
  ) => MutationResult<Task>;
  applyMatchingRoutinesToDate: (dateKey: string) => {
    addedCount: number;
    totalMinutes: number;
  };

  completeShutdown: (submission: ShutdownSubmission) => DayReview;
  completeMultiDayShutdown: (submission: MultiDayShutdownSubmission) => DayReview[];
  updateReviewNote: (date: string, note: string) => void;
  getUnclosedPastDate: (todayKey?: string) => string | null;
  getUnclosedPastDates: (todayKey?: string) => string[];

  undo: () => boolean;
  updateSettings: (patch: Partial<UserSettings>) => void;
  loadDemoData: () => void;
  dismissDemoMode: () => void;
  clearAllData: () => Promise<void>;
  exportJson: () => string;
  importJson: (rawJson: string) => void;
  refreshSnapshots: () => Promise<void>;
  createManualSnapshot: () => Promise<void>;
  restoreFromSnapshot: (snapshotId: string) => Promise<boolean>;

  pushToast: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  dismissToast: (id: string) => void;
}

export const usePlanStore = create<PlanStore>((set, get) => ({
  ...createInitialPlanData(),
  hydrated: false,
  isDemoMode: readDemoFlag(),
  toasts: [],
  lastUndo: null,
  snapshots: [],
  pendingActualPromptTaskId: null,

  hydrate: async () => {
    const loadRes = activeRepository.loadWithRecovery
      ? await activeRepository.loadWithRecovery()
      : { data: await activeRepository.load() };
    const loaded = loadRes.data;
    const snapshots = (await activeRepository.listSnapshots?.()) ?? [];

    if (loaded) {
      set({
        tasks: normalizeSortOrder(Array.isArray(loaded.tasks) ? loaded.tasks : []),
        dayPlans: loaded.dayPlans ?? {},
        reviews: Array.isArray(loaded.reviews) ? loaded.reviews : [],
        routines: Array.isArray(loaded.routines) ? loaded.routines : [],
        settings: { ...DEFAULT_SETTINGS, ...(loaded.settings ?? {}) },
        snapshots,
        hydrated: true,
      });
    } else {
      set({ snapshots, hydrated: true });
    }

    if (loadRes.recoveredFromSnapshotAt) {
      const hhmm = new Date(loadRes.recoveredFromSnapshotAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      get().pushToast(`检测到本地数据异常，已从 ${hhmm} 的快照自动恢复`, 'warn');
    }
  },

  resetStoreForTests: (initial) => {
    const blank = createInitialPlanData();
    set({
      tasks: normalizeSortOrder(initial?.tasks ?? blank.tasks),
      dayPlans: initial?.dayPlans ?? blank.dayPlans,
      reviews: initial?.reviews ?? blank.reviews,
      routines: initial?.routines ?? blank.routines,
      settings: { ...DEFAULT_SETTINGS, ...(initial?.settings ?? {}) },
      hydrated: true,
      isDemoMode: false,
      toasts: [],
      lastUndo: null,
      snapshots: [],
      pendingActualPromptTaskId: null,
    });
  },

  addTask: (input) => {
    const title = input.title.trim();
    if (!title) return { ok: false, reason: 'INVALID' };

    const state = get();
    const bucket = input.bucket;
    const plannedDate = bucket === 'planned' ? (input.plannedDate ?? getLocalDateKey()) : null;
    const isEvent = bucket === 'planned' && input.kind === 'event';
    const tier: TaskTier =
      bucket === 'planned' && !isEvent ? (input.tier ?? 'optional') : 'optional';
    const estimatedMinutes = Math.max(5, Math.min(480, Math.round(input.estimatedMinutes ?? 30)));

    if (bucket === 'planned' && plannedDate && tier === 'core') {
      if (countCoreTasksForDate(state.tasks, plannedDate) >= MAX_CORE_TASKS) {
        return { ok: false, reason: 'CORE_LIMIT_REACHED' };
      }
    }

    const scheduledStart =
      bucket === 'planned' && isValidHHMM(input.scheduledStart)
        ? input.scheduledStart
        : undefined;

    const newTask: Task = {
      id: createId('task'),
      title,
      bucket,
      plannedDate,
      tier,
      estimatedMinutes,
      actualMinutes: 0,
      status: 'todo',
      subtasks: [],
      postponedCount: 0,
      sortOrder: nextSortOrder(state.tasks),
      ...(scheduledStart ? { scheduledStart } : {}),
      ...(isEvent ? { kind: 'event' as const } : {}),
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    const nextTasks = [...state.tasks, newTask];
    const nextDayPlans = { ...state.dayPlans };
    if (plannedDate) {
      const plan = ensureDayPlan(nextDayPlans, plannedDate, state.settings.defaultBudgetMinutes);
      nextDayPlans[plannedDate] = {
        ...plan,
        activeTaskId: isEvent ? plan.activeTaskId : (plan.activeTaskId ?? newTask.id),
      };
    }

    const nextReviews = syncClosedReviewIfNeeded(
      state.reviews,
      nextDayPlans,
      nextTasks,
      plannedDate
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
    });
    persistState(get());
    return { ok: true, data: newTask };
  },

  updateTask: (taskId, patch) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return { ok: false, reason: 'NOT_FOUND' };

    const nextBucket = patch.bucket ?? target.bucket;
    const nextDate =
      nextBucket === 'inbox' ? null : (patch.plannedDate ?? target.plannedDate);
    const nextKind: TaskKind | undefined =
      nextBucket === 'inbox'
        ? undefined
        : patch.kind !== undefined
          ? patch.kind === 'event'
            ? 'event'
            : undefined
          : target.kind;
    const nextTier =
      nextBucket === 'inbox' || nextKind === 'event'
        ? 'optional'
        : (patch.tier ?? target.tier);

    if (nextBucket === 'planned' && nextDate && nextTier === 'core') {
      if (countCoreTasksForDate(state.tasks, nextDate, taskId) >= MAX_CORE_TASKS) {
        return { ok: false, reason: 'CORE_LIMIT_REACHED' };
      }
    }

    const nextTitle =
      patch.title !== undefined ? patch.title.trim() || target.title : target.title;
    const nextNotes =
      patch.notes !== undefined
        ? patch.notes.trim() || undefined
        : target.notes;
    const nextEstimate =
      patch.estimatedMinutes !== undefined
        ? Math.max(5, Math.min(480, Math.round(patch.estimatedMinutes)))
        : target.estimatedMinutes;

    const nextTasks = state.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const updated: Task = {
        ...t,
        title: nextTitle,
        notes: nextNotes,
        bucket: nextBucket,
        plannedDate: nextDate,
        tier: nextTier,
        estimatedMinutes: nextEstimate,
      };
      if (nextKind === 'event') {
        updated.kind = 'event';
      } else {
        delete updated.kind;
      }
      return updated;
    });

    let nextReviews = syncClosedReviewIfNeeded(
      state.reviews,
      state.dayPlans,
      nextTasks,
      target.plannedDate
    );
    if (nextDate && nextDate !== target.plannedDate) {
      nextReviews = syncClosedReviewIfNeeded(
        nextReviews,
        state.dayPlans,
        nextTasks,
        nextDate
      );
    }

    set({ tasks: nextTasks, reviews: nextReviews });
    persistState(get());
    return { ok: true };
  },

  importCalendarEvents: (events) => {
    const state = get();
    const existingKeys = new Set(
      state.tasks
        .filter((t) => t.bucket === 'planned' && t.plannedDate && t.status !== 'dropped')
        .map(
          (t) =>
            `${t.plannedDate}|${t.scheduledStart ?? ''}|${t.title.trim().toLowerCase()}`
        )
    );

    let addedCount = 0;
    let skippedCount = 0;
    for (const ev of events) {
      const key = `${ev.dateKey}|${ev.startHHMM}|${ev.title.trim().toLowerCase()}`;
      if (existingKeys.has(key)) {
        skippedCount += 1;
        continue;
      }
      const res = get().addTask({
        title: ev.title,
        bucket: 'planned',
        plannedDate: ev.dateKey,
        tier: 'optional',
        estimatedMinutes: ev.durationMinutes,
        scheduledStart: ev.startHHMM,
        kind: 'event',
      });
      if (res.ok) {
        existingKeys.add(key);
        addedCount += 1;
      }
    }
    return { addedCount, skippedCount };
  },

  swapCoreTask: (incomingTaskId, outgoingCoreTaskId) => {
    const state = get();
    const incoming = state.tasks.find((t) => t.id === incomingTaskId);
    const outgoing = state.tasks.find((t) => t.id === outgoingCoreTaskId);
    if (!incoming || !outgoing || !outgoing.plannedDate) {
      return { ok: false, reason: 'NOT_FOUND' };
    }

    const targetDate = outgoing.plannedDate;
    const nextTasks = state.tasks.map((t) => {
      if (t.id === outgoingCoreTaskId) {
        return { ...t, tier: 'optional' as const };
      }
      if (t.id === incomingTaskId) {
        return {
          ...t,
          bucket: 'planned' as const,
          plannedDate: targetDate,
          tier: 'core' as const,
          status: t.status === 'dropped' ? ('todo' as const) : t.status,
        };
      }
      return t;
    });

    const nextReviews = syncClosedReviewIfNeeded(
      state.reviews,
      state.dayPlans,
      nextTasks,
      targetDate
    );

    set({ tasks: nextTasks, reviews: nextReviews });
    persistState(get());
    return { ok: true };
  },

  reorderTask: (sourceId, targetId, targetTier) => {
    if (sourceId === targetId) return { ok: true };
    const state = get();
    const source = state.tasks.find((t) => t.id === sourceId);
    const target = state.tasks.find((t) => t.id === targetId);
    if (!source || !target) return { ok: false, reason: 'NOT_FOUND' };

    const nextTier = targetTier ?? target.tier;
    if (
      source.bucket === 'planned' &&
      source.plannedDate &&
      nextTier === 'core' &&
      source.tier !== 'core' &&
      countCoreTasksForDate(state.tasks, source.plannedDate, sourceId) >= MAX_CORE_TASKS
    ) {
      return { ok: false, reason: 'CORE_LIMIT_REACHED' };
    }

    const ordered = sortTasksByOrder(state.tasks);
    const fromIdx = ordered.findIndex((t) => t.id === sourceId);
    const toIdx = ordered.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return { ok: false, reason: 'NOT_FOUND' };

    const [moved] = ordered.splice(fromIdx, 1);
    const updatedMoved: Task = { ...moved, tier: nextTier };
    ordered.splice(toIdx, 0, updatedMoved);

    const reindexed = ordered.map((t, idx) => ({ ...t, sortOrder: idx }));
    const nextReviews = syncClosedReviewIfNeeded(
      state.reviews,
      state.dayPlans,
      reindexed,
      source.plannedDate
    );

    set({ tasks: reindexed, reviews: nextReviews });
    persistState(get());
    return { ok: true };
  },

  toggleTaskDone: (taskId) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    const nextStatus = target.status === 'done' ? 'todo' : 'done';
    if (nextStatus === 'done') {
      // Flush and stop focus timer if it was running for this task
      notifyTaskFinalized(taskId, true);
    }

    const latest = get();
    const latestTarget = latest.tasks.find((t) => t.id === taskId) ?? target;
    const shouldAskActual =
      nextStatus === 'done' &&
      latest.settings.askActualOnComplete &&
      latestTarget.actualMinutes === 0 &&
      latestTarget.estimatedMinutes > 0;

    const undoSnapshot: UndoEntry = {
      label: nextStatus === 'done' ? `完成「${target.title}」` : `恢复「${target.title}」`,
      tasks: structuredClone(latest.tasks),
      dayPlans: structuredClone(latest.dayPlans),
      reviews: structuredClone(latest.reviews),
    };

    const nextTasks = latest.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status: nextStatus as Task['status'],
            completedAt: nextStatus === 'done' ? new Date().toISOString() : null,
          }
        : t
    );

    const nextDayPlans = { ...latest.dayPlans };
    if (nextStatus === 'done' && target.plannedDate) {
      const plan = nextDayPlans[target.plannedDate];
      if (plan && plan.activeTaskId === taskId) {
        const remaining = sortTasksByOrder(
          nextTasks.filter(
            (t) =>
              t.bucket === 'planned' &&
              t.plannedDate === target.plannedDate &&
              t.status === 'todo'
          )
        ).sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));
        nextDayPlans[target.plannedDate] = {
          ...plan,
          activeTaskId: remaining[0]?.id ?? null,
        };
      }
    }

    const nextReviews = syncClosedReviewIfNeeded(
      latest.reviews,
      nextDayPlans,
      nextTasks,
      target.plannedDate
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
      lastUndo: undoSnapshot,
      pendingActualPromptTaskId: shouldAskActual
        ? taskId
        : latest.pendingActualPromptTaskId === taskId
          ? null
          : latest.pendingActualPromptTaskId,
    });
    persistState(get());
    if (nextStatus === 'done') {
      get().pushToast(`已完成「${target.title}」`, 'success', {
        label: '撤销',
        onClick: () => {
          get().undo();
        },
      });
    }
  },

  dropTask: (taskId) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    notifyTaskFinalized(taskId, false);
    const latest = get();

    const undoSnapshot: UndoEntry = {
      label: `放弃「${target.title}」`,
      tasks: structuredClone(latest.tasks),
      dayPlans: structuredClone(latest.dayPlans),
      reviews: structuredClone(latest.reviews),
    };

    const nextTasks = latest.tasks.map((t) =>
      t.id === taskId ? { ...t, status: 'dropped' as const } : t
    );
    const nextDayPlans: Record<string, DayPlan> = {};
    for (const [date, plan] of Object.entries(latest.dayPlans)) {
      nextDayPlans[date] =
        plan.activeTaskId === taskId ? { ...plan, activeTaskId: null } : plan;
    }

    const nextReviews = syncClosedReviewIfNeeded(
      latest.reviews,
      nextDayPlans,
      nextTasks,
      target.plannedDate
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
      lastUndo: undoSnapshot,
    });
    persistState(get());

    get().pushToast(`已放弃「${target.title}」`, 'info', {
      label: '撤销',
      onClick: () => {
        get().undo();
      },
    });
  },

  splitTask: (taskId, childTitles) => {
    const state = get();
    const parent = state.tasks.find((t) => t.id === taskId);
    if (!parent) return { ok: false, reason: 'NOT_FOUND' };

    const validTitles = childTitles.map((s) => s.trim()).filter(Boolean).slice(0, 4);
    if (validTitles.length < 2) {
      return { ok: false, reason: 'INVALID' };
    }

    notifyTaskFinalized(taskId, false);
    const latest = get();

    const undoSnapshot: UndoEntry = {
      label: `拆分「${parent.title}」`,
      tasks: structuredClone(latest.tasks),
      dayPlans: structuredClone(latest.dayPlans),
      reviews: structuredClone(latest.reviews),
    };

    const rawEach = Math.round(parent.estimatedMinutes / validTitles.length / 5) * 5;
    const eachMinutes = Math.max(15, Math.min(240, rawEach || 15));
    const nowIso = new Date().toISOString();
    let orderCursor = nextSortOrder(latest.tasks);

    const children: Task[] = validTitles.map((title, idx) => ({
      id: createId('task'),
      title,
      bucket: parent.bucket,
      plannedDate: parent.plannedDate,
      tier: idx === 0 ? parent.tier : 'optional',
      estimatedMinutes: eachMinutes,
      actualMinutes: 0,
      status: 'todo',
      subtasks: [],
      postponedCount: 0,
      sortOrder: orderCursor++,
      scheduledStart: idx === 0 ? (parent.scheduledStart ?? null) : null,
      actualSource: null,
      splitFromId: parent.id,
      createdAt: nowIso,
      completedAt: null,
    }));

    const nextTasks = [
      ...latest.tasks.map((t) =>
        t.id === taskId
          ? { ...t, status: 'dropped' as const, scheduledStart: null }
          : t
      ),
      ...children,
    ];

    const nextDayPlans = { ...latest.dayPlans };
    if (parent.plannedDate && nextDayPlans[parent.plannedDate]?.activeTaskId === taskId) {
      nextDayPlans[parent.plannedDate] = {
        ...nextDayPlans[parent.plannedDate],
        activeTaskId: children[0].id,
      };
    }

    const nextReviews = syncClosedReviewIfNeeded(
      latest.reviews,
      nextDayPlans,
      nextTasks,
      parent.plannedDate
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
      lastUndo: undoSnapshot,
    });
    persistState(get());
    return { ok: true, data: children };
  },

  deleteTask: (taskId) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    notifyTaskFinalized(taskId, false);
    const latest = get();

    const undoSnapshot: UndoEntry = {
      label: `删除「${target.title}」`,
      tasks: structuredClone(latest.tasks),
      dayPlans: structuredClone(latest.dayPlans),
      reviews: structuredClone(latest.reviews),
    };

    const nextTasks = latest.tasks.filter((t) => t.id !== taskId);
    const nextDayPlans: Record<string, DayPlan> = {};
    for (const [date, plan] of Object.entries(latest.dayPlans)) {
      nextDayPlans[date] =
        plan.activeTaskId === taskId ? { ...plan, activeTaskId: null } : plan;
    }

    const nextReviews = syncClosedReviewIfNeeded(
      latest.reviews,
      nextDayPlans,
      nextTasks,
      target.plannedDate
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
      lastUndo: undoSnapshot,
    });
    persistState(get());

    get().pushToast(`已删除「${target.title}」`, 'info', {
      label: '撤销',
      onClick: () => {
        get().undo();
      },
    });
  },

  moveTaskToDate: (taskId, dateKey, preferredTier = 'optional') => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return { ok: false, reason: 'NOT_FOUND' };

    if (
      preferredTier === 'core' &&
      countCoreTasksForDate(state.tasks, dateKey, taskId) >= MAX_CORE_TASKS
    ) {
      return { ok: false, reason: 'CORE_LIMIT_REACHED' };
    }

    const nextDayPlans = { ...state.dayPlans };
    const plan = ensureDayPlan(nextDayPlans, dateKey, state.settings.defaultBudgetMinutes);
    nextDayPlans[dateKey] = {
      ...plan,
      activeTaskId: plan.activeTaskId ?? taskId,
    };

    const nextTasks = state.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            bucket: 'planned' as const,
            plannedDate: dateKey,
            tier: preferredTier,
            sortOrder: nextSortOrder(state.tasks),
            status: t.status === 'dropped' ? ('todo' as const) : t.status,
          }
        : t
    );

    let nextReviews = syncClosedReviewIfNeeded(
      state.reviews,
      nextDayPlans,
      nextTasks,
      target.plannedDate
    );
    nextReviews = syncClosedReviewIfNeeded(nextReviews, nextDayPlans, nextTasks, dateKey);

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
    });
    persistState(get());
    return { ok: true };
  },

  moveTaskToInbox: (taskId) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    notifyTaskFinalized(taskId, true);
    const latest = get();

    const nextTasks = latest.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            bucket: 'inbox' as const,
            plannedDate: null,
            tier: 'optional' as const,
            status: 'todo' as const,
            scheduledStart: null,
          }
        : t
    );

    const nextReviews = syncClosedReviewIfNeeded(
      latest.reviews,
      latest.dayPlans,
      nextTasks,
      target.plannedDate
    );

    set({ tasks: nextTasks, reviews: nextReviews });
    persistState(get());
  },

  addSubtask: (taskId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                { id: createId('sub'), title: trimmed, done: false },
              ],
            }
          : t
      ),
    }));
    persistState(get());
  },

  toggleSubtask: (taskId, subtaskId) => {
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === subtaskId ? { ...s, done: !s.done } : s
              ),
            }
          : t
      ),
    }));
    persistState(get());
  },

  deleteSubtask: (taskId, subtaskId) => {
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
            }
          : t
      ),
    }));
    persistState(get());
  },

  setDayBudget: (dateKey, budgetMinutes) => {
    const clamped = Math.max(60, Math.min(720, Math.round(budgetMinutes)));
    set((state) => {
      const existing = ensureDayPlan(
        state.dayPlans,
        dateKey,
        state.settings.defaultBudgetMinutes
      );
      return {
        dayPlans: {
          ...state.dayPlans,
          [dateKey]: { ...existing, budgetMinutes: clamped },
        },
      };
    });
    persistState(get());
  },

  setActiveTask: (dateKey, taskId) => {
    set((state) => {
      const existing = ensureDayPlan(
        state.dayPlans,
        dateKey,
        state.settings.defaultBudgetMinutes
      );
      return {
        dayPlans: {
          ...state.dayPlans,
          [dateKey]: { ...existing, activeTaskId: taskId },
        },
      };
    });
    persistState(get());
  },

  scheduleTask: (taskId, scheduledStart) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return { ok: false, reason: 'NOT_FOUND' };
    if (scheduledStart !== null && !isValidHHMM(scheduledStart)) {
      return { ok: false, reason: 'INVALID' };
    }

    const undoSnapshot: UndoEntry = {
      label: scheduledStart
        ? `安排「${target.title}」于 ${scheduledStart}`
        : `清除「${target.title}」时段`,
      tasks: structuredClone(state.tasks),
      dayPlans: structuredClone(state.dayPlans),
      reviews: structuredClone(state.reviews),
    };

    const nextTasks = state.tasks.map((t) =>
      t.id === taskId ? { ...t, scheduledStart } : t
    );
    set({
      tasks: nextTasks,
      lastUndo: undoSnapshot,
    });
    persistState(get());
    return { ok: true };
  },

  addActualMinutes: (taskId, deltaMinutes) => {
    if (deltaMinutes <= 0) return;
    set((state) => {
      const target = state.tasks.find((t) => t.id === taskId);
      const nextTasks = state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              actualMinutes: Math.max(0, t.actualMinutes + deltaMinutes),
              actualSource: 'timer' as const,
            }
          : t
      );
      const nextReviews = syncClosedReviewIfNeeded(
        state.reviews,
        state.dayPlans,
        nextTasks,
        target?.plannedDate
      );
      return { tasks: nextTasks, reviews: nextReviews };
    });
    persistState(get());
  },

  setActualMinutes: (taskId, minutes, source = 'manual') => {
    const clamped = Math.max(0, Math.min(720, Math.round(minutes)));
    set((state) => {
      const target = state.tasks.find((t) => t.id === taskId);
      if (!target) return state;
      const nextTasks = state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              actualMinutes: clamped,
              actualSource: clamped > 0 ? source : null,
            }
          : t
      );
      const nextReviews = syncClosedReviewIfNeeded(
        state.reviews,
        state.dayPlans,
        nextTasks,
        target.plannedDate
      );
      return {
        tasks: nextTasks,
        reviews: nextReviews,
        pendingActualPromptTaskId:
          state.pendingActualPromptTaskId === taskId
            ? null
            : state.pendingActualPromptTaskId,
      };
    });
    persistState(get());
  },

  dismissActualPrompt: () => {
    set({ pendingActualPromptTaskId: null });
  },

  addRoutine: (input) => {
    const title = input.title.trim();
    if (!title) return { ok: false, reason: 'INVALID' };
    const daysOfWeek = sanitizeDaysOfWeek(input.daysOfWeek);
    const defaultScheduledStart = isValidHHMM(input.defaultScheduledStart)
      ? input.defaultScheduledStart
      : undefined;
    const routine: RoutineTemplate = {
      id: createId('rtn'),
      title,
      estimatedMinutes: Math.max(5, Math.min(480, Math.round(input.estimatedMinutes))),
      defaultTier: input.defaultTier ?? 'optional',
      ...(daysOfWeek ? { daysOfWeek } : {}),
      ...(defaultScheduledStart ? { defaultScheduledStart } : {}),
      createdAt: new Date().toISOString(),
    };
    set((state) => ({
      routines: [...state.routines, routine],
    }));
    persistState(get());
    return { ok: true, data: routine };
  },

  updateRoutine: (routineId, patch) => {
    const state = get();
    const target = state.routines.find((r) => r.id === routineId);
    if (!target) return { ok: false, reason: 'NOT_FOUND' };
    const nextTitle =
      patch.title !== undefined ? patch.title.trim() || target.title : target.title;
    const nextMinutes =
      patch.estimatedMinutes !== undefined
        ? Math.max(5, Math.min(480, Math.round(patch.estimatedMinutes)))
        : target.estimatedMinutes;
    const nextDays =
      patch.daysOfWeek !== undefined
        ? sanitizeDaysOfWeek(patch.daysOfWeek)
        : target.daysOfWeek;
    const nextSlot =
      patch.defaultScheduledStart !== undefined
        ? isValidHHMM(patch.defaultScheduledStart)
          ? patch.defaultScheduledStart
          : undefined
        : target.defaultScheduledStart;
    set({
      routines: state.routines.map((r) => {
        if (r.id !== routineId) return r;
        const updated: RoutineTemplate = {
          id: r.id,
          title: nextTitle,
          estimatedMinutes: nextMinutes,
          defaultTier: patch.defaultTier ?? r.defaultTier,
          createdAt: r.createdAt,
        };
        if (nextDays) updated.daysOfWeek = nextDays;
        if (nextSlot) updated.defaultScheduledStart = nextSlot;
        return updated;
      }),
    });
    persistState(get());
    return { ok: true };
  },

  deleteRoutine: (routineId) => {
    set((state) => ({
      routines: state.routines.filter((r) => r.id !== routineId),
    }));
    persistState(get());
  },

  applyRoutineToDate: (routineId, dateKey, overrideTier) => {
    const state = get();
    const routine = state.routines.find((r) => r.id === routineId);
    if (!routine) return { ok: false, reason: 'NOT_FOUND' };
    return get().addTask({
      title: routine.title,
      bucket: 'planned',
      plannedDate: dateKey,
      tier: overrideTier ?? routine.defaultTier,
      estimatedMinutes: routine.estimatedMinutes,
      scheduledStart: routine.defaultScheduledStart,
    });
  },

  applyMatchingRoutinesToDate: (dateKey) => {
    const state = get();
    const pending = getPendingMatchingRoutines(state.routines, state.tasks, dateKey);
    let addedCount = 0;
    let totalMinutes = 0;
    for (const rtn of pending) {
      let res = get().applyRoutineToDate(rtn.id, dateKey, rtn.defaultTier);
      if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
        res = get().applyRoutineToDate(rtn.id, dateKey, 'optional');
      }
      if (res.ok) {
        addedCount += 1;
        totalMinutes += rtn.estimatedMinutes;
      }
    }
    return { addedCount, totalMinutes };
  },

  completeShutdown: ({ date, decisions, reasons, note }) => {
    const reviews = get().completeMultiDayShutdown({
      dates: [date],
      targetDate: addDays(date, 1),
      decisions,
      reasons,
      note,
    });
    return reviews[0];
  },

  completeMultiDayShutdown: ({ dates, targetDate, decisions, reasons, note }) => {
    const state = get();
    const dateSet = new Set(dates);
    const sortedDates = [...dateSet].sort();
    const closedAt = new Date().toISOString();

    // Stop any running timer on tasks being triaged
    for (const t of state.tasks) {
      if (t.bucket === 'planned' && t.plannedDate && dateSet.has(t.plannedDate) && t.status === 'todo') {
        notifyTaskFinalized(t.id, true);
      }
    }

    const latest = get();
    const generatedReviews: DayReview[] = sortedDates.map((d, idx) => {
      const metrics = buildReviewMetricsForDate(latest.tasks, d);
      const isPrimaryDate = idx === sortedDates.length - 1;
      return {
        date: d,
        ...metrics,
        reasons: isPrimaryDate ? reasons : [],
        note: isPrimaryDate ? note.trim() : '',
        closedAt,
      };
    });

    let targetCoreCount = countCoreTasksForDate(latest.tasks, targetDate);

    const nextTasks = latest.tasks.map((t) => {
      if (
        t.bucket !== 'planned' ||
        !t.plannedDate ||
        !dateSet.has(t.plannedDate) ||
        t.kind === 'event' ||
        t.status !== 'todo'
      ) {
        return t;
      }
      const decision = decisions[t.id] ?? 'move_tomorrow';
      if (decision === 'move_tomorrow') {
        let nextTier: TaskTier = t.tier;
        if (nextTier === 'core') {
          if (targetCoreCount < MAX_CORE_TASKS) {
            targetCoreCount += 1;
          } else {
            nextTier = 'optional';
          }
        }
        return {
          ...t,
          plannedDate: targetDate,
          tier: nextTier,
          postponedCount: t.postponedCount + 1,
          scheduledStart: null,
        };
      }
      if (decision === 'to_inbox') {
        return {
          ...t,
          bucket: 'inbox' as const,
          plannedDate: null,
          tier: 'optional' as const,
          scheduledStart: null,
        };
      }
      return {
        ...t,
        status: 'dropped' as const,
      };
    });

    const nextDayPlans = { ...latest.dayPlans };
    for (const d of sortedDates) {
      const closedPlan = ensureDayPlan(
        nextDayPlans,
        d,
        latest.settings.defaultBudgetMinutes
      );
      nextDayPlans[d] = {
        ...closedPlan,
        closedOut: true,
        activeTaskId: null,
      };
    }

    if (!nextDayPlans[targetDate]) {
      nextDayPlans[targetDate] = ensureDayPlan(
        nextDayPlans,
        targetDate,
        latest.settings.defaultBudgetMinutes
      );
    }

    const filteredReviews = latest.reviews.filter((r) => !dateSet.has(r.date));
    const nextReviews = [...filteredReviews, ...generatedReviews].sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
    });
    persistState(get());
    return generatedReviews;
  },

  updateReviewNote: (date, note) => {
    set((state) => ({
      reviews: state.reviews.map((r) =>
        r.date === date ? { ...r, note: note.trim() } : r
      ),
    }));
    persistState(get());
  },

  getUnclosedPastDates: (todayKey = getLocalDateKey()) => {
    const state = get();
    const candidateDates = new Set<string>();
    for (const task of state.tasks) {
      if (
        task.bucket === 'planned' &&
        task.plannedDate &&
        task.plannedDate < todayKey &&
        task.kind !== 'event' &&
        task.status === 'todo'
      ) {
        const plan = state.dayPlans[task.plannedDate];
        if (!plan?.closedOut) {
          candidateDates.add(task.plannedDate);
        }
      }
    }
    return Array.from(candidateDates).sort();
  },

  getUnclosedPastDate: (todayKey = getLocalDateKey()) => {
    const sorted = get().getUnclosedPastDates(todayKey);
    return sorted.length > 0 ? sorted[sorted.length - 1] : null;
  },

  undo: () => {
    const entry = get().lastUndo;
    if (!entry) return false;
    set({
      tasks: entry.tasks,
      dayPlans: entry.dayPlans,
      reviews: entry.reviews,
      lastUndo: null,
    });
    persistState(get());
    get().pushToast(`已撤销：${entry.label}`, 'info');
    return true;
  },

  updateSettings: (patch) => {
    set((state) => ({
      settings: { ...state.settings, ...patch },
    }));
    persistState(get());
  },

  loadDemoData: () => {
    const current = extractPlanData(get());
    if ((current.tasks.length > 0 || current.reviews.length > 0) && !get().isDemoMode) {
      void activeRepository
        .createSnapshot?.(current, 'before_clear')
        .then(() => get().refreshSnapshots());
    }
    const demo = buildDemoPlanData();
    const currentTheme = get().settings.theme;
    const currentBackupDir = get().settings.autoBackupDir ?? null;
    writeDemoFlag(true);
    set({
      ...demo,
      settings: {
        ...demo.settings,
        theme: currentTheme,
        autoBackupDir: currentBackupDir,
      },
      hydrated: true,
      isDemoMode: true,
      lastUndo: null,
    });
    persistState(get());
  },

  dismissDemoMode: () => {
    writeDemoFlag(false);
    set({ isDemoMode: false });
  },

  clearAllData: async () => {
    const current = extractPlanData(get());
    if ((current.tasks.length > 0 || current.reviews.length > 0) && !get().isDemoMode) {
      await activeRepository.createSnapshot?.(current, 'before_clear');
    }
    const currentTheme = get().settings.theme;
    const currentBackupDir = get().settings.autoBackupDir ?? null;
    const blank = createInitialPlanData();
    const snapshots = (await activeRepository.listSnapshots?.()) ?? [];
    writeDemoFlag(false);
    set({
      ...blank,
      settings: {
        ...blank.settings,
        theme: currentTheme,
        autoBackupDir: currentBackupDir,
      },
      snapshots,
      hydrated: true,
      isDemoMode: false,
      lastUndo: null,
    });
    await activeRepository.clear();
  },

  exportJson: () => serializeBackup(extractPlanData(get())),

  importJson: (rawJson) => {
    const parsed = parseBackup(rawJson);
    const current = extractPlanData(get());
    if (current.tasks.length > 0 || current.reviews.length > 0) {
      void activeRepository
        .createSnapshot?.(current, 'before_import')
        .then(() => get().refreshSnapshots());
    }
    writeDemoFlag(false);
    set({
      tasks: normalizeSortOrder(parsed.tasks),
      dayPlans: parsed.dayPlans,
      reviews: parsed.reviews,
      routines: parsed.routines,
      settings: parsed.settings,
      hydrated: true,
      isDemoMode: false,
      lastUndo: null,
    });
    persistState(get());
  },

  refreshSnapshots: async () => {
    const snapshots = (await activeRepository.listSnapshots?.()) ?? [];
    set({ snapshots });
  },

  createManualSnapshot: async () => {
    const current = extractPlanData(get());
    await activeRepository.createSnapshot?.(current, 'manual');
    await get().refreshSnapshots();
  },

  restoreFromSnapshot: async (snapshotId) => {
    if (!activeRepository.restoreSnapshot) return false;
    const restored = await activeRepository.restoreSnapshot(snapshotId);
    if (!restored) return false;
    writeDemoFlag(false);
    set({
      tasks: normalizeSortOrder(restored.tasks),
      dayPlans: restored.dayPlans,
      reviews: restored.reviews,
      routines: restored.routines,
      settings: { ...DEFAULT_SETTINGS, ...(restored.settings ?? {}) },
      isDemoMode: false,
      lastUndo: null,
    });
    await get().refreshSnapshots();
    return true;
  },

  pushToast: (message, tone = 'info', action) => {
    const id = createId('toast');
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, message, tone, action }],
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, action ? 5500 : 4200);
    }
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));
