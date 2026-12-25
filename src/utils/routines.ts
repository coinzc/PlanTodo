import type { RoutineTemplate, Task } from '@/types/domain';
import { parseLocalDateKey } from '@/utils/date';

export const WORKDAY_DAYS = [1, 2, 3, 4, 5] as const;
export const WEEKEND_DAYS = [0, 6] as const;

// Display order: Mon..Sun for intuitive Chinese calendar UX
export const WEEKDAY_ORDER: Array<{ day: number; short: string }> = [
  { day: 1, short: '一' },
  { day: 2, short: '二' },
  { day: 3, short: '三' },
  { day: 4, short: '四' },
  { day: 5, short: '五' },
  { day: 6, short: '六' },
  { day: 0, short: '日' },
];

const DAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * Normalizes an array of weekday indices (0=Sun..6=Sat).
 * Returns undefined when empty or covering all 7 days (representing "every day").
 */
export function sanitizeDaysOfWeek(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6) {
      set.add(item);
    }
  }
  if (set.size === 0 || set.size === 7) return undefined;
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Returns true if the routine template applies to the given YYYY-MM-DD dateKey.
 * Templates with omitted or empty daysOfWeek match every day.
 */
export function doesRoutineMatchDate(
  routine: RoutineTemplate,
  dateKey: string
): boolean {
  if (!routine.daysOfWeek || routine.daysOfWeek.length === 0) return true;
  const day = parseLocalDateKey(dateKey).getDay();
  return routine.daysOfWeek.includes(day);
}

/**
 * Formats weekday cadence into a concise Chinese label.
 */
export function formatRoutineCadence(daysOfWeek?: number[]): string {
  const clean = sanitizeDaysOfWeek(daysOfWeek);
  if (!clean) return '每天';
  if (clean.length === 5 && WORKDAY_DAYS.every((d) => clean.includes(d))) {
    return '工作日';
  }
  if (clean.length === 2 && WEEKEND_DAYS.every((d) => clean.includes(d))) {
    return '周末';
  }
  // Order Mon..Sun for readability
  const ordered = WEEKDAY_ORDER.filter((w) => clean.includes(w.day)).map(
    (w) => DAY_LABELS[w.day]
  );
  return `周${ordered.join('·')}`;
}

/**
 * Returns matching routines for `dateKey` that are not already present on that day's active task list.
 */
export function getPendingMatchingRoutines(
  routines: RoutineTemplate[],
  allTasks: Task[],
  dateKey: string
): RoutineTemplate[] {
  const existingTitles = new Set(
    allTasks
      .filter(
        (t) =>
          t.bucket === 'planned' &&
          t.plannedDate === dateKey &&
          t.status !== 'dropped'
      )
      .map((t) => t.title.trim().toLowerCase())
  );

  return routines.filter(
    (r) =>
      doesRoutineMatchDate(r, dateKey) &&
      !existingTitles.has(r.title.trim().toLowerCase())
  );
}
