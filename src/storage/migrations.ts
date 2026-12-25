import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  type ActualTimeSource,
  type DayPlan,
  type DayReview,
  type PlanData,
  type RoutineTemplate,
  type Subtask,
  type Task,
  type TaskBucket,
  type TaskKind,
  type TaskStatus,
  type TaskTier,
  type ThemeMode,
  type UnfinishedReason,
  type UserSettings,
  type WebDavSyncConfig,
} from '@/types/domain';
import { sanitizeDaysOfWeek } from '@/utils/routines';

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_BUCKETS = new Set<TaskBucket>(['inbox', 'planned']);
const VALID_TIERS = new Set<TaskTier>(['core', 'optional']);
const VALID_STATUSES = new Set<TaskStatus>(['todo', 'done', 'dropped']);
const VALID_THEMES = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_REASONS = new Set<UnfinishedReason>([
  'overestimated',
  'interrupted',
  'too_big',
  'priority_shift',
]);

export function isValidHHMM(value: unknown): value is string {
  return typeof value === 'string' && HHMM_RE.test(value);
}

export interface ValidationResult {
  ok: boolean;
  issues: string[];
}

export function detectSchemaVersion(raw: unknown): number {
  if (raw && typeof raw === 'object') {
    const maybe = raw as { schemaVersion?: unknown; data?: unknown };
    if (typeof maybe.schemaVersion === 'number' && maybe.data && typeof maybe.data === 'object') {
      return maybe.schemaVersion;
    }
  }
  return 1;
}

function unwrapPayload(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.schemaVersion === 'number' &&
    obj.data &&
    typeof obj.data === 'object' &&
    !Array.isArray(obj.data)
  ) {
    return obj.data as Record<string, unknown>;
  }
  return obj;
}

export function validatePlanData(raw: unknown): ValidationResult {
  const issues: string[] = [];
  const obj = unwrapPayload(raw);
  if (!obj) {
    return { ok: false, issues: ['根数据结构不是有效对象'] };
  }

  if (!Array.isArray(obj.tasks)) {
    issues.push('缺少 tasks 数组');
  } else {
    obj.tasks.forEach((item, idx) => {
      if (!item || typeof item !== 'object') {
        issues.push(`tasks[${idx}] 不是对象`);
        return;
      }
      const t = item as Record<string, unknown>;
      if (typeof t.id !== 'string' || !t.id) {
        issues.push(`tasks[${idx}] 缺少有效 id`);
      }
      if (typeof t.title !== 'string') {
        issues.push(`tasks[${idx}] 缺少有效 title`);
      }
      if (!VALID_BUCKETS.has(t.bucket as TaskBucket)) {
        issues.push(`tasks[${idx}] bucket 非法`);
      }
      if (!VALID_STATUSES.has(t.status as TaskStatus)) {
        issues.push(`tasks[${idx}] status 非法`);
      }
      if (typeof t.estimatedMinutes !== 'number' || !Number.isFinite(t.estimatedMinutes)) {
        issues.push(`tasks[${idx}] estimatedMinutes 非法`);
      }
    });
  }

  if (
    obj.dayPlans !== undefined &&
    (!obj.dayPlans || typeof obj.dayPlans !== 'object' || Array.isArray(obj.dayPlans))
  ) {
    issues.push('dayPlans 结构非法');
  }

  if (obj.reviews !== undefined && !Array.isArray(obj.reviews)) {
    issues.push('reviews 不是数组');
  }

  if (obj.routines !== undefined && !Array.isArray(obj.routines)) {
    issues.push('routines 不是数组');
  }

  return { ok: issues.length === 0, issues };
}

function normalizeTaskV2(rawTask: Record<string, unknown>, index: number): Task {
  const nowIso = new Date().toISOString();
  const bucket: TaskBucket = VALID_BUCKETS.has(rawTask.bucket as TaskBucket)
    ? (rawTask.bucket as TaskBucket)
    : 'inbox';
  const tier: TaskTier = VALID_TIERS.has(rawTask.tier as TaskTier)
    ? (rawTask.tier as TaskTier)
    : 'optional';
  const status: TaskStatus = VALID_STATUSES.has(rawTask.status as TaskStatus)
    ? (rawTask.status as TaskStatus)
    : 'todo';
  const plannedDate =
    bucket === 'planned' &&
    typeof rawTask.plannedDate === 'string' &&
    DATE_RE.test(rawTask.plannedDate)
      ? rawTask.plannedDate
      : null;

  const estimatedMinutes =
    typeof rawTask.estimatedMinutes === 'number' && Number.isFinite(rawTask.estimatedMinutes)
      ? Math.max(5, Math.min(720, Math.round(rawTask.estimatedMinutes)))
      : 30;
  const actualMinutes =
    typeof rawTask.actualMinutes === 'number' && Number.isFinite(rawTask.actualMinutes)
      ? Math.max(0, Math.round(rawTask.actualMinutes))
      : 0;

  const rawSubtasks = Array.isArray(rawTask.subtasks) ? rawTask.subtasks : [];
  const subtasks: Subtask[] = rawSubtasks
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, sIdx) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `sub_${index}_${sIdx}`,
      title: typeof s.title === 'string' ? s.title : '',
      done: Boolean(s.done),
    }))
    .filter((s) => s.title.trim().length > 0);

  let actualSource: ActualTimeSource | null = null;
  if (rawTask.actualSource === 'timer' || rawTask.actualSource === 'manual') {
    actualSource = rawTask.actualSource;
  } else if (actualMinutes > 0) {
    actualSource = 'timer';
  }

  const kind: TaskKind | undefined =
    rawTask.kind === 'event' ? 'event' : undefined;

  return {
    id: typeof rawTask.id === 'string' && rawTask.id ? rawTask.id : `task_migrated_${index}`,
    title: typeof rawTask.title === 'string' ? rawTask.title : '未命名任务',
    bucket: plannedDate ? bucket : 'inbox',
    plannedDate,
    tier: plannedDate && kind !== 'event' ? tier : 'optional',
    estimatedMinutes,
    actualMinutes,
    status,
    notes: typeof rawTask.notes === 'string' && rawTask.notes.trim() ? rawTask.notes : undefined,
    subtasks,
    postponedCount:
      typeof rawTask.postponedCount === 'number' && Number.isFinite(rawTask.postponedCount)
        ? Math.max(0, Math.round(rawTask.postponedCount))
        : 0,
    sortOrder:
      typeof rawTask.sortOrder === 'number' && Number.isFinite(rawTask.sortOrder)
        ? rawTask.sortOrder
        : index,
    scheduledStart:
      plannedDate && isValidHHMM(rawTask.scheduledStart) ? rawTask.scheduledStart : null,
    ...(kind ? { kind } : {}),
    actualSource,
    splitFromId:
      typeof rawTask.splitFromId === 'string' && rawTask.splitFromId
        ? rawTask.splitFromId
        : null,
    createdAt:
      typeof rawTask.createdAt === 'string' && rawTask.createdAt ? rawTask.createdAt : nowIso,
    completedAt:
      status === 'done'
        ? typeof rawTask.completedAt === 'string' && rawTask.completedAt
          ? rawTask.completedAt
          : nowIso
        : null,
  };
}

function normalizeSettingsV2(rawSettings: unknown): UserSettings {
  const s =
    rawSettings && typeof rawSettings === 'object' && !Array.isArray(rawSettings)
      ? (rawSettings as Record<string, unknown>)
      : {};

  const dayStartHour =
    typeof s.dayStartHour === 'number' && Number.isFinite(s.dayStartHour)
      ? Math.max(0, Math.min(22, Math.round(s.dayStartHour)))
      : DEFAULT_SETTINGS.dayStartHour;
  const dayEndHour =
    typeof s.dayEndHour === 'number' && Number.isFinite(s.dayEndHour)
      ? Math.max(dayStartHour + 1, Math.min(24, Math.round(s.dayEndHour)))
      : Math.max(dayStartHour + 1, DEFAULT_SETTINGS.dayEndHour);

  const checkinTimes = Array.isArray(s.checkinTimes)
    ? s.checkinTimes.filter(isValidHHMM).slice(0, 4)
    : DEFAULT_SETTINGS.checkinTimes;

  return {
    defaultBudgetMinutes:
      typeof s.defaultBudgetMinutes === 'number' && Number.isFinite(s.defaultBudgetMinutes)
        ? Math.max(60, Math.min(720, Math.round(s.defaultBudgetMinutes)))
        : DEFAULT_SETTINGS.defaultBudgetMinutes,
    dayStartHour,
    dayEndHour,
    checkinTimes: checkinTimes.length > 0 ? checkinTimes : [...DEFAULT_SETTINGS.checkinTimes],
    shutdownReminderTime: isValidHHMM(s.shutdownReminderTime)
      ? s.shutdownReminderTime
      : DEFAULT_SETTINGS.shutdownReminderTime,
    notificationsEnabled:
      typeof s.notificationsEnabled === 'boolean'
        ? s.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
    theme: VALID_THEMES.has(s.theme as ThemeMode)
      ? (s.theme as ThemeMode)
      : DEFAULT_SETTINGS.theme,
    autoBackupDir: typeof s.autoBackupDir === 'string' ? s.autoBackupDir : null,
    ...(typeof s.lastSyncExportedAt === 'string' && s.lastSyncExportedAt
      ? { lastSyncExportedAt: s.lastSyncExportedAt }
      : {}),
    ...(typeof s.icsFeedUrl === 'string' && s.icsFeedUrl.trim()
      ? { icsFeedUrl: s.icsFeedUrl.trim() }
      : {}),
    ...(s.webdavSync && typeof s.webdavSync === 'object' && !Array.isArray(s.webdavSync)
      ? {
          webdavSync: {
            enabled: Boolean((s.webdavSync as Record<string, unknown>).enabled),
            url:
              typeof (s.webdavSync as Record<string, unknown>).url === 'string'
                ? ((s.webdavSync as Record<string, unknown>).url as string).trim()
                : '',
            username:
              typeof (s.webdavSync as Record<string, unknown>).username === 'string'
                ? ((s.webdavSync as Record<string, unknown>).username as string)
                : '',
            password:
              typeof (s.webdavSync as Record<string, unknown>).password === 'string'
                ? ((s.webdavSync as Record<string, unknown>).password as string)
                : '',
            lastSyncedAt:
              typeof (s.webdavSync as Record<string, unknown>).lastSyncedAt === 'string'
                ? ((s.webdavSync as Record<string, unknown>).lastSyncedAt as string)
                : null,
          } satisfies WebDavSyncConfig,
        }
      : {}),
    askActualOnComplete:
      typeof s.askActualOnComplete === 'boolean'
        ? s.askActualOnComplete
        : DEFAULT_SETTINGS.askActualOnComplete,
    useEstimationBias:
      typeof s.useEstimationBias === 'boolean'
        ? s.useEstimationBias
        : DEFAULT_SETTINGS.useEstimationBias,
    autoCheckUpdates:
      typeof s.autoCheckUpdates === 'boolean'
        ? s.autoCheckUpdates
        : DEFAULT_SETTINGS.autoCheckUpdates,
  };
}

function normalizeDayPlans(rawDayPlans: unknown, defaultBudget: number): Record<string, DayPlan> {
  if (!rawDayPlans || typeof rawDayPlans !== 'object' || Array.isArray(rawDayPlans)) {
    return {};
  }
  const out: Record<string, DayPlan> = {};
  for (const [key, val] of Object.entries(rawDayPlans as Record<string, unknown>)) {
    if (!DATE_RE.test(key) || !val || typeof val !== 'object') continue;
    const p = val as Record<string, unknown>;
    out[key] = {
      date: key,
      budgetMinutes:
        typeof p.budgetMinutes === 'number' && Number.isFinite(p.budgetMinutes)
          ? Math.max(60, Math.min(720, Math.round(p.budgetMinutes)))
          : defaultBudget,
      activeTaskId: typeof p.activeTaskId === 'string' ? p.activeTaskId : null,
      closedOut: Boolean(p.closedOut),
    };
  }
  return out;
}

function normalizeReviews(rawReviews: unknown): DayReview[] {
  if (!Array.isArray(rawReviews)) return [];
  const nowIso = new Date().toISOString();
  return rawReviews
    .filter((r): r is Record<string, unknown> =>
      Boolean(r && typeof r === 'object' && typeof (r as { date?: unknown }).date === 'string')
    )
    .filter((r) => DATE_RE.test(r.date as string))
    .map((r) => {
      const reasons = Array.isArray(r.reasons)
        ? r.reasons.filter((x): x is UnfinishedReason =>
            VALID_REASONS.has(x as UnfinishedReason)
          )
        : [];
      const actual =
        typeof r.actualCompletedMinutes === 'number' &&
        Number.isFinite(r.actualCompletedMinutes) &&
        r.actualCompletedMinutes > 0
          ? Math.round(r.actualCompletedMinutes)
          : undefined;
      return {
        date: r.date as string,
        plannedMinutes:
          typeof r.plannedMinutes === 'number' ? Math.max(0, Math.round(r.plannedMinutes)) : 0,
        completedMinutes:
          typeof r.completedMinutes === 'number'
            ? Math.max(0, Math.round(r.completedMinutes))
            : 0,
        actualCompletedMinutes: actual,
        plannedCount:
          typeof r.plannedCount === 'number' ? Math.max(0, Math.round(r.plannedCount)) : 0,
        completedCount:
          typeof r.completedCount === 'number' ? Math.max(0, Math.round(r.completedCount)) : 0,
        corePlannedCount:
          typeof r.corePlannedCount === 'number'
            ? Math.max(0, Math.round(r.corePlannedCount))
            : 0,
        coreCompletedCount:
          typeof r.coreCompletedCount === 'number'
            ? Math.max(0, Math.round(r.coreCompletedCount))
            : 0,
        reasons,
        note: typeof r.note === 'string' ? r.note : '',
        closedAt: typeof r.closedAt === 'string' && r.closedAt ? r.closedAt : nowIso,
      };
    });
}

function normalizeRoutines(rawRoutines: unknown): RoutineTemplate[] {
  if (!Array.isArray(rawRoutines)) return [];
  const nowIso = new Date().toISOString();
  return rawRoutines
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r, idx) => {
      const daysOfWeek = sanitizeDaysOfWeek(r.daysOfWeek);
      const defaultScheduledStart = isValidHHMM(r.defaultScheduledStart)
        ? r.defaultScheduledStart
        : undefined;
      return {
        id: typeof r.id === 'string' && r.id ? r.id : `rtn_${idx}`,
        title: typeof r.title === 'string' ? r.title.trim() : '',
        estimatedMinutes:
          typeof r.estimatedMinutes === 'number' && Number.isFinite(r.estimatedMinutes)
            ? Math.max(5, Math.min(480, Math.round(r.estimatedMinutes)))
            : 30,
        defaultTier: VALID_TIERS.has(r.defaultTier as TaskTier)
          ? (r.defaultTier as TaskTier)
          : 'optional',
        ...(daysOfWeek ? { daysOfWeek } : {}),
        ...(defaultScheduledStart ? { defaultScheduledStart } : {}),
        createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : nowIso,
      };
    })
    .filter((r) => r.title.length > 0);
}

/**
 * Migrates raw v1, v2, or v3 PlanData (or BackupSnapshot envelope) to the current schema (v3).
 * Throws an Error if structural validation fails.
 */
export function migrate(raw: unknown, fromVersion?: number): PlanData {
  const version = fromVersion ?? detectSchemaVersion(raw);
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(`数据版本 (v${version}) 高于当前客户端支持版本 (v${CURRENT_SCHEMA_VERSION})。`);
  }

  const check = validatePlanData(raw);
  if (!check.ok) {
    throw new Error(`数据校验失败：${check.issues.slice(0, 3).join('；')}`);
  }

  const payload = unwrapPayload(raw)!;
  const settings = normalizeSettingsV2(payload.settings);
  const rawTasks = payload.tasks as Array<Record<string, unknown>>;
  const tasks = rawTasks.map((t, idx) => normalizeTaskV2(t, idx));
  const dayPlans = normalizeDayPlans(payload.dayPlans, settings.defaultBudgetMinutes);
  const reviews = normalizeReviews(payload.reviews);
  const routines = normalizeRoutines(payload.routines);

  return {
    tasks,
    dayPlans,
    reviews,
    routines,
    settings,
  };
}
