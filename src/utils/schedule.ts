import type { Task, TaskTier } from '@/types/domain';
import { isValidHHMM } from '@/storage/migrations';

export interface TimelineBlock {
  taskId: string;
  title: string;
  tier: TaskTier;
  start: number; // minutes since 00:00
  end: number; // minutes since 00:00
  durationMinutes: number;
  kind: 'scheduled' | 'projected' | 'done' | 'event';
  overflow: boolean;
  scheduledStart: string | null;
}

export interface DayProjection {
  blocks: TimelineBlock[];
  projectedFinish: number | null; // minutes since 00:00, null when no todo focus tasks remain
  overflowMinutes: number;
  remainingMinutes: number;
  eventMinutes: number;
}

export function parseHHMMToMinutes(hhmm: string | null | undefined): number | null {
  if (!isValidHHMM(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatProjectedClock(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  if (rounded >= 1440) {
    return `次日 ${formatMinutesToHHMM(rounded)}`;
  }
  return formatMinutesToHHMM(rounded);
}

export function snapMinutesToGrid(
  minutes: number,
  step = 15,
  min = 0,
  max = 23 * 60 + 45
): number {
  const snapped = Math.round(minutes / step) * step;
  return Math.max(min, Math.min(max, snapped));
}

function getRemainingTaskMinutes(task: Task, bias: number): number {
  const adjustedEstimate = Math.round(task.estimatedMinutes * bias);
  return Math.max(5, adjustedEstimate - Math.max(0, task.actualMinutes));
}

interface Interval {
  start: number;
  end: number;
}

function findEarliestFreeSlot(
  occupied: Interval[],
  earliestStart: number,
  duration: number
): number {
  const sorted = [...occupied]
    .filter((iv) => iv.end > earliestStart)
    .sort((a, b) => a.start - b.start);

  let candidate = earliestStart;
  for (const iv of sorted) {
    if (candidate + duration <= iv.start) {
      return candidate;
    }
    if (iv.end > candidate) {
      candidate = iv.end;
    }
  }
  return candidate;
}

/**
 * Projects a day's tasks onto a timeline:
 * - Scheduled tasks stay pinned at their `scheduledStart`.
 * - Unscheduled todo tasks fill free gaps starting from `max(nowMin, dayStartMin)`
 *   in priority order (Core tasks first, preserving list sortOrder).
 * - Blocks extending past `dayEndMin` are flagged with `overflow: true`.
 */
export function projectDay(
  tasks: Task[],
  nowMin: number,
  dayStartMin: number,
  dayEndMin: number,
  bias = 1
): DayProjection {
  const safeBias = Number.isFinite(bias) ? Math.max(0.7, Math.min(2.0, bias)) : 1;
  const activeTasks = tasks.filter((t) => t.status !== 'dropped');

  const blocks: TimelineBlock[] = [];
  const occupied: Interval[] = [];
  let remainingMinutes = 0;
  let overdueCarryMinutes = 0;
  let eventMinutes = 0;

  const cursorStart = Math.max(nowMin, dayStartMin);

  // 0. Fixed calendar events / meetings occupy timeline intervals so focus tasks route around them
  for (const task of activeTasks) {
    if (task.kind !== 'event') continue;
    eventMinutes += task.estimatedMinutes;
    const schedMin = parseHHMMToMinutes(task.scheduledStart);
    if (schedMin === null) continue;
    const dur = Math.max(10, task.estimatedMinutes);
    const end = schedMin + dur;
    blocks.push({
      taskId: task.id,
      title: task.title,
      tier: 'optional',
      start: schedMin,
      end,
      durationMinutes: dur,
      kind: 'event',
      overflow: end > dayEndMin,
      scheduledStart: task.scheduledStart ?? null,
    });
    if (end > cursorStart) {
      occupied.push({ start: Math.max(schedMin, cursorStart), end });
    }
  }

  // 1. Done focus tasks that had an explicit scheduledStart stay visible as faded blocks
  const focusTasks = activeTasks.filter((t) => t.kind !== 'event');
  for (const task of focusTasks) {
    if (task.status !== 'done') continue;
    const schedMin = parseHHMMToMinutes(task.scheduledStart);
    if (schedMin === null) continue;
    const dur = Math.max(
      10,
      task.actualMinutes > 0 ? task.actualMinutes : task.estimatedMinutes
    );
    blocks.push({
      taskId: task.id,
      title: task.title,
      tier: task.tier,
      start: schedMin,
      end: schedMin + dur,
      durationMinutes: dur,
      kind: 'done',
      overflow: schedMin + dur > dayEndMin,
      scheduledStart: task.scheduledStart ?? null,
    });
  }

  // 2. Scheduled todo focus tasks are pinned at their user-chosen start time
  const todoTasks = focusTasks.filter((t) => t.status === 'todo');
  const scheduledTodos = todoTasks
    .map((task) => ({
      task,
      schedMin: parseHHMMToMinutes(task.scheduledStart),
    }))
    .filter((x): x is { task: Task; schedMin: number } => x.schedMin !== null)
    .sort((a, b) => a.schedMin - b.schedMin);

  for (const { task, schedMin } of scheduledTodos) {
    const dur = getRemainingTaskMinutes(task, safeBias);
    remainingMinutes += dur;
    const end = schedMin + dur;

    blocks.push({
      taskId: task.id,
      title: task.title,
      tier: task.tier,
      start: schedMin,
      end,
      durationMinutes: dur,
      kind: 'scheduled',
      overflow: end > dayEndMin,
      scheduledStart: task.scheduledStart ?? null,
    });

    if (end > cursorStart) {
      occupied.push({ start: Math.max(schedMin, cursorStart), end });
    } else {
      // Overdue scheduled block still needs time after cursorStart to finish
      overdueCarryMinutes += dur;
    }
  }

  // Reserve overdue carry time right after cursorStart so projectedFinish stays realistic
  const unscheduledCursor = cursorStart + overdueCarryMinutes;

  // 3. Unscheduled todo tasks: Core first, then Optional, preserving sortOrder
  const unscheduledTodos = todoTasks
    .filter((t) => parseHHMMToMinutes(t.scheduledStart) === null)
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier === 'core' ? -1 : 1;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });

  for (const task of unscheduledTodos) {
    const dur = getRemainingTaskMinutes(task, safeBias);
    remainingMinutes += dur;
    const slotStart = findEarliestFreeSlot(occupied, unscheduledCursor, dur);
    const slotEnd = slotStart + dur;
    occupied.push({ start: slotStart, end: slotEnd });

    blocks.push({
      taskId: task.id,
      title: task.title,
      tier: task.tier,
      start: slotStart,
      end: slotEnd,
      durationMinutes: dur,
      kind: 'projected',
      overflow: slotEnd > dayEndMin,
      scheduledStart: null,
    });
  }

  blocks.sort((a, b) => (a.start !== b.start ? a.start - b.start : a.end - b.end));

  if (todoTasks.length === 0) {
    return {
      blocks,
      projectedFinish: null,
      overflowMinutes: 0,
      remainingMinutes: 0,
      eventMinutes,
    };
  }

  const maxTodoEnd = blocks
    .filter((b) => b.kind === 'scheduled' || b.kind === 'projected')
    .reduce((max, b) => (b.end > max ? b.end : max), unscheduledCursor);
  const projectedFinish = Math.max(nowMin, maxTodoEnd);
  const overflowMinutes = Math.max(0, projectedFinish - dayEndMin);

  return {
    blocks,
    projectedFinish,
    overflowMinutes,
    remainingMinutes,
    eventMinutes,
  };
}
