export type TaskBucket = 'inbox' | 'planned';
export type TaskTier = 'core' | 'optional';
export type TaskStatus = 'todo' | 'done' | 'dropped';

export type UnfinishedReason =
  | 'overestimated'
  | 'interrupted'
  | 'too_big'
  | 'priority_shift';

export type ShutdownDecision = 'move_tomorrow' | 'to_inbox' | 'drop';

export type ThemeMode = 'light' | 'dark' | 'system';

export type NavTab = 'today' | 'tomorrow' | 'inbox' | 'review' | 'settings';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  bucket: TaskBucket;
  plannedDate: string | null; // YYYY-MM-DD (local timezone)
  tier: TaskTier;
  estimatedMinutes: number;
  actualMinutes: number;
  status: TaskStatus;
  subtasks: Subtask[];
  postponedCount: number;
  sortOrder?: number;
  createdAt: string;
  completedAt: string | null;
}

export interface RoutineTemplate {
  id: string;
  title: string;
  estimatedMinutes: number;
  defaultTier: TaskTier;
  createdAt: string;
}

export interface DayPlan {
  date: string; // YYYY-MM-DD
  budgetMinutes: number;
  activeTaskId: string | null;
  closedOut: boolean;
}

export interface DayReview {
  date: string;
  plannedMinutes: number;
  completedMinutes: number;
  actualCompletedMinutes?: number; // Logged focus minutes on completed tasks
  plannedCount: number;
  completedCount: number;
  corePlannedCount: number;
  coreCompletedCount: number;
  reasons: UnfinishedReason[];
  note: string;
  closedAt: string;
}

export interface UserSettings {
  defaultBudgetMinutes: number;
  dayStartHour: number;
  dayEndHour: number;
  checkinTimes: string[]; // HH:mm
  shutdownReminderTime: string; // HH:mm
  notificationsEnabled: boolean;
  theme: ThemeMode;
  autoBackupDir?: string | null;
}

export interface PlanData {
  tasks: Task[];
  dayPlans: Record<string, DayPlan>;
  reviews: DayReview[];
  routines: RoutineTemplate[];
  settings: UserSettings;
}

export interface BackupSnapshot {
  schemaVersion: 1;
  exportedAt: string;
  data: PlanData;
}

export const MAX_CORE_TASKS = 3;

export const DURATION_PRESETS = [15, 30, 60, 120] as const;

export const DEFAULT_SETTINGS: UserSettings = {
  defaultBudgetMinutes: 360, // 6h
  dayStartHour: 9,
  dayEndHour: 21,
  checkinTimes: ['13:00', '17:00'],
  shutdownReminderTime: '21:00',
  notificationsEnabled: false,
  theme: 'light',
  autoBackupDir: null,
};

export const UNFINISHED_REASON_LABELS: Record<UnfinishedReason, string> = {
  overestimated: '高估了时间',
  interrupted: '临时被打断',
  too_big: '任务太大难下手',
  priority_shift: '优先级变了',
};

export function createInitialPlanData(): PlanData {
  return {
    tasks: [],
    dayPlans: {},
    reviews: [],
    routines: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
