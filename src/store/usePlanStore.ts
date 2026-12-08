import { create } from 'zustand';
import {
  DEFAULT_SETTINGS,
  MAX_CORE_TASKS,
  createInitialPlanData,
  type DayPlan,
  type DayReview,
  type PlanData,
  type ShutdownDecision,
  type Task,
  type TaskBucket,
  type TaskTier,
  type UnfinishedReason,
  type UserSettings,
} from '@/types/domain';
import { defaultPlanRepository } from '@/storage/indexedDbAdapter';
import {
  parseBackup,
  serializeBackup,
  type PlanRepository,
} from '@/storage/repository';
import { buildDemoPlanData } from '@/storage/demoData';
import { addDays, createId, getLocalDateKey } from '@/utils/date';

export type ToastTone = 'info' | 'success' | 'warn';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

export type MutationResult<T = void> =
  | ({ ok: true } & (T extends void ? Record<string, never> : { data: T }))
  | { ok: false; reason: 'CORE_LIMIT_REACHED' | 'NOT_FOUND' | 'INVALID' };

let activeRepository: PlanRepository = defaultPlanRepository;

export function setPlanRepository(repo: PlanRepository): void {
  activeRepository = repo;
}

function extractPlanData(state: PlanStore): PlanData {
  return {
    tasks: state.tasks,
    dayPlans: state.dayPlans,
    reviews: state.reviews,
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

export interface AddTaskInput {
  title: string;
  bucket: TaskBucket;
  plannedDate?: string | null;
  tier?: TaskTier;
  estimatedMinutes?: number;
}

export interface ShutdownSubmission {
  date: string;
  decisions: Record<string, ShutdownDecision>;
  reasons: UnfinishedReason[];
  note: string;
}

export interface PlanStore extends PlanData {
  hydrated: boolean;
  toasts: ToastItem[];

  hydrate: () => Promise<void>;
  resetStoreForTests: (initial?: PlanData) => void;

  addTask: (input: AddTaskInput) => MutationResult<Task>;
  updateTask: (
    taskId: string,
    patch: Partial<Pick<Task, 'title' | 'estimatedMinutes' | 'tier' | 'plannedDate' | 'bucket'>>
  ) => MutationResult;
  swapCoreTask: (incomingTaskId: string, outgoingCoreTaskId: string) => MutationResult;
  toggleTaskDone: (taskId: string) => void;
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
  addActualMinutes: (taskId: string, deltaMinutes: number) => void;

  completeShutdown: (submission: ShutdownSubmission) => DayReview;
  getUnclosedPastDate: (todayKey?: string) => string | null;

  updateSettings: (patch: Partial<UserSettings>) => void;
  loadDemoData: () => void;
  clearAllData: () => Promise<void>;
  exportJson: () => string;
  importJson: (rawJson: string) => void;

  pushToast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
}

export const usePlanStore = create<PlanStore>((set, get) => ({
  ...createInitialPlanData(),
  hydrated: false,
  toasts: [],

  hydrate: async () => {
    const loaded = await activeRepository.load();
    if (loaded) {
      set({
        tasks: Array.isArray(loaded.tasks) ? loaded.tasks : [],
        dayPlans: loaded.dayPlans ?? {},
        reviews: Array.isArray(loaded.reviews) ? loaded.reviews : [],
        settings: { ...DEFAULT_SETTINGS, ...(loaded.settings ?? {}) },
        hydrated: true,
      });
    } else {
      set({ hydrated: true });
    }
  },

  resetStoreForTests: (initial) => {
    const base = initial ?? createInitialPlanData();
    set({
      tasks: base.tasks,
      dayPlans: base.dayPlans,
      reviews: base.reviews,
      settings: { ...DEFAULT_SETTINGS, ...base.settings },
      hydrated: true,
      toasts: [],
    });
  },

  addTask: (input) => {
    const title = input.title.trim();
    if (!title) return { ok: false, reason: 'INVALID' };

    const state = get();
    const bucket = input.bucket;
    const plannedDate = bucket === 'planned' ? (input.plannedDate ?? getLocalDateKey()) : null;
    const tier: TaskTier = bucket === 'planned' ? (input.tier ?? 'optional') : 'optional';
    const estimatedMinutes = Math.max(5, Math.min(480, Math.round(input.estimatedMinutes ?? 30)));

    if (bucket === 'planned' && plannedDate && tier === 'core') {
      if (countCoreTasksForDate(state.tasks, plannedDate) >= MAX_CORE_TASKS) {
        return { ok: false, reason: 'CORE_LIMIT_REACHED' };
      }
    }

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
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    const nextDayPlans = { ...state.dayPlans };
    if (plannedDate) {
      const plan = ensureDayPlan(nextDayPlans, plannedDate, state.settings.defaultBudgetMinutes);
      nextDayPlans[plannedDate] = {
        ...plan,
        activeTaskId: plan.activeTaskId ?? newTask.id,
      };
    }

    set({
      tasks: [...state.tasks, newTask],
      dayPlans: nextDayPlans,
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
    const nextTier = nextBucket === 'inbox' ? 'optional' : (patch.tier ?? target.tier);

    if (nextBucket === 'planned' && nextDate && nextTier === 'core') {
      if (countCoreTasksForDate(state.tasks, nextDate, taskId) >= MAX_CORE_TASKS) {
        return { ok: false, reason: 'CORE_LIMIT_REACHED' };
      }
    }

    const nextTitle =
      patch.title !== undefined ? patch.title.trim() || target.title : target.title;
    const nextEstimate =
      patch.estimatedMinutes !== undefined
        ? Math.max(5, Math.min(480, Math.round(patch.estimatedMinutes)))
        : target.estimatedMinutes;

    set({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              title: nextTitle,
              bucket: nextBucket,
              plannedDate: nextDate,
              tier: nextTier,
              estimatedMinutes: nextEstimate,
            }
          : t
      ),
    });
    persistState(get());
    return { ok: true };
  },

  swapCoreTask: (incomingTaskId, outgoingCoreTaskId) => {
    const state = get();
    const incoming = state.tasks.find((t) => t.id === incomingTaskId);
    const outgoing = state.tasks.find((t) => t.id === outgoingCoreTaskId);
    if (!incoming || !outgoing || !outgoing.plannedDate) {
      return { ok: false, reason: 'NOT_FOUND' };
    }

    const targetDate = outgoing.plannedDate;
    set({
      tasks: state.tasks.map((t) => {
        if (t.id === outgoingCoreTaskId) {
          return { ...t, tier: 'optional' };
        }
        if (t.id === incomingTaskId) {
          return {
            ...t,
            bucket: 'planned',
            plannedDate: targetDate,
            tier: 'core',
            status: t.status === 'dropped' ? 'todo' : t.status,
          };
        }
        return t;
      }),
    });
    persistState(get());
    return { ok: true };
  },

  toggleTaskDone: (taskId) => {
    const state = get();
    const target = state.tasks.find((t) => t.id === taskId);
    if (!target) return;

    const nextStatus = target.status === 'done' ? 'todo' : 'done';
    const nextTasks = state.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status: nextStatus as Task['status'],
            completedAt: nextStatus === 'done' ? new Date().toISOString() : null,
          }
        : t
    );

    const nextDayPlans = { ...state.dayPlans };
    if (nextStatus === 'done' && target.plannedDate) {
      const plan = nextDayPlans[target.plannedDate];
      if (plan && plan.activeTaskId === taskId) {
        // Automatically focus the next remaining core task, then optional task
        const remaining = nextTasks
          .filter(
            (t) =>
              t.bucket === 'planned' &&
              t.plannedDate === target.plannedDate &&
              t.status === 'todo'
          )
          .sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1));
        nextDayPlans[target.plannedDate] = {
          ...plan,
          activeTaskId: remaining[0]?.id ?? null,
        };
      }
    }

    set({ tasks: nextTasks, dayPlans: nextDayPlans });
    persistState(get());
  },

  deleteTask: (taskId) => {
    const state = get();
    const nextTasks = state.tasks.filter((t) => t.id !== taskId);
    const nextDayPlans: Record<string, DayPlan> = {};
    for (const [date, plan] of Object.entries(state.dayPlans)) {
      nextDayPlans[date] =
        plan.activeTaskId === taskId ? { ...plan, activeTaskId: null } : plan;
    }
    set({ tasks: nextTasks, dayPlans: nextDayPlans });
    persistState(get());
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

    set({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              bucket: 'planned',
              plannedDate: dateKey,
              tier: preferredTier,
              status: t.status === 'dropped' ? 'todo' : t.status,
            }
          : t
      ),
      dayPlans: nextDayPlans,
    });
    persistState(get());
    return { ok: true };
  },

  moveTaskToInbox: (taskId) => {
    const state = get();
    set({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              bucket: 'inbox',
              plannedDate: null,
              tier: 'optional',
              status: 'todo',
            }
          : t
      ),
    });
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

  addActualMinutes: (taskId, deltaMinutes) => {
    if (deltaMinutes <= 0) return;
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? { ...t, actualMinutes: Math.max(0, t.actualMinutes + deltaMinutes) }
          : t
      ),
    }));
    persistState(get());
  },

  completeShutdown: ({ date, decisions, reasons, note }) => {
    const state = get();
    const nextDayKey = addDays(date, 1);

    const dayTasks = state.tasks.filter(
      (t) => t.bucket === 'planned' && t.plannedDate === date && t.status !== 'dropped'
    );
    const plannedMinutes = dayTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
    const completedTasks = dayTasks.filter((t) => t.status === 'done');
    const completedMinutes = completedTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
    const coreTasks = dayTasks.filter((t) => t.tier === 'core');
    const coreCompleted = coreTasks.filter((t) => t.status === 'done');

    const review: DayReview = {
      date,
      plannedMinutes,
      completedMinutes,
      plannedCount: dayTasks.length,
      completedCount: completedTasks.length,
      corePlannedCount: coreTasks.length,
      coreCompletedCount: coreCompleted.length,
      reasons,
      note: note.trim(),
      closedAt: new Date().toISOString(),
    };

    // Track how many core tasks already exist in tomorrow so moved tasks never violate MAX_CORE_TASKS
    let tomorrowCoreCount = countCoreTasksForDate(state.tasks, nextDayKey);

    const nextTasks = state.tasks.map((t) => {
      if (t.bucket !== 'planned' || t.plannedDate !== date || t.status !== 'todo') {
        return t;
      }
      const decision = decisions[t.id] ?? 'move_tomorrow';
      if (decision === 'move_tomorrow') {
        let nextTier: TaskTier = t.tier;
        if (nextTier === 'core') {
          if (tomorrowCoreCount < MAX_CORE_TASKS) {
            tomorrowCoreCount += 1;
          } else {
            nextTier = 'optional';
          }
        }
        return {
          ...t,
          plannedDate: nextDayKey,
          tier: nextTier,
          postponedCount: t.postponedCount + 1,
        };
      }
      if (decision === 'to_inbox') {
        return {
          ...t,
          bucket: 'inbox' as const,
          plannedDate: null,
          tier: 'optional' as const,
        };
      }
      return {
        ...t,
        status: 'dropped' as const,
      };
    });

    const nextDayPlans = { ...state.dayPlans };
    const closedPlan = ensureDayPlan(
      nextDayPlans,
      date,
      state.settings.defaultBudgetMinutes
    );
    nextDayPlans[date] = {
      ...closedPlan,
      closedOut: true,
      activeTaskId: null,
    };

    if (!nextDayPlans[nextDayKey]) {
      nextDayPlans[nextDayKey] = ensureDayPlan(
        nextDayPlans,
        nextDayKey,
        state.settings.defaultBudgetMinutes
      );
    }

    const filteredReviews = state.reviews.filter((r) => r.date !== date);
    const nextReviews = [...filteredReviews, review].sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    set({
      tasks: nextTasks,
      dayPlans: nextDayPlans,
      reviews: nextReviews,
    });
    persistState(get());
    return review;
  },

  getUnclosedPastDate: (todayKey = getLocalDateKey()) => {
    const state = get();
    const candidateDates = new Set<string>();
    for (const task of state.tasks) {
      if (
        task.bucket === 'planned' &&
        task.plannedDate &&
        task.plannedDate < todayKey &&
        task.status === 'todo'
      ) {
        const plan = state.dayPlans[task.plannedDate];
        if (!plan?.closedOut) {
          candidateDates.add(task.plannedDate);
        }
      }
    }
    const sorted = Array.from(candidateDates).sort();
    return sorted.length > 0 ? sorted[sorted.length - 1] : null;
  },

  updateSettings: (patch) => {
    set((state) => ({
      settings: { ...state.settings, ...patch },
    }));
    persistState(get());
  },

  loadDemoData: () => {
    const demo = buildDemoPlanData();
    const currentTheme = get().settings.theme;
    set({
      ...demo,
      settings: { ...demo.settings, theme: currentTheme },
      hydrated: true,
    });
    persistState(get());
  },

  clearAllData: async () => {
    const currentTheme = get().settings.theme;
    const blank = createInitialPlanData();
    set({
      ...blank,
      settings: { ...blank.settings, theme: currentTheme },
      hydrated: true,
    });
    await activeRepository.clear();
  },

  exportJson: () => serializeBackup(extractPlanData(get())),

  importJson: (rawJson) => {
    const parsed = parseBackup(rawJson);
    set({
      tasks: parsed.tasks,
      dayPlans: parsed.dayPlans,
      reviews: parsed.reviews,
      settings: parsed.settings,
      hydrated: true,
    });
    persistState(get());
  },

  pushToast: (message, tone = 'info') => {
    const id = createId('toast');
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, message, tone }],
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    }
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));
