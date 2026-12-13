export type TaskBucket = 'inbox' | 'planned';
export type TaskTier = 'core' | 'optional';
export type TaskStatus = 'todo' | 'done' | 'dropped';
export type ActualTimeSource = 'timer' | 'manual';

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
  scheduledStart?: string | null; // HH:mm optional timeblock on timeline (v2)
  actualSource?: ActualTimeSource | null; // How actualMinutes was recorded (v2)
  splitFromId?: string | null; // Parent task ID if split via postpone advice (v2)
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
  actualCompletedMinutes?: number; // Logged focus/manual minutes on completed tasks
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
  askActualOnComplete: boolean; // v2: prompt quick actual time if 0 on completion
  useEstimationBias: boolean; // v2: show bias-adjusted capacity & finish projection
  autoCheckUpdates?: boolean; // v2: desktop auto-check GitHub releases
}

export interface PlanData {
  tasks: Task[];
  dayPlans: Record<string, DayPlan>;
  reviews: DayReview[];
  routines: RoutineTemplate[];
  settings: UserSettings;
}

export const CURRENT_SCHEMA_VERSION = 2;

export interface BackupSnapshot {
  schemaVersion: 1 | 2;
  exportedAt: string;
  data: PlanData;
}

export type LocalSnapshotReason =
  | 'migration'
  | 'before_import'
  | 'before_clear'
  | 'manual';

export interface LocalSnapshotRecord {
  id: string;
  reason: LocalSnapshotReason;
  schemaVersion: number;
  createdAt: string;
  taskCount: number;
  reviewCount: number;
  data: PlanData;
}

export const MAX_LOCAL_SNAPSHOTS = 5;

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
  askActualOnComplete: true,
  useEstimationBias: true,
  autoCheckUpdates: true,
};

export const UNFINISHED_REASON_LABELS: Record<UnfinishedReason, string> = {
  overestimated: '高估了时间',
  interrupted: '临时被打断',
  too_big: '任务太大难下手',
  priority_shift: '优先级变了',
};

export const SNAPSHOT_REASON_LABELS: Record<LocalSnapshotReason, string> = {
  migration: '版本升级前备份',
  before_import: '导入恢复前备份',
  before_clear: '清空数据前备份',
  manual: '手动快照',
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
