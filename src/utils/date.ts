const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Returns local timezone date key YYYY-MM-DD (never UTC-shifted).
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(dateKey: string, offsetDays: number): string {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + offsetDays);
  return getLocalDateKey(date);
}

export function getTomorrowDateKey(now: Date = new Date()): string {
  return addDays(getLocalDateKey(now), 1);
}

export function formatFriendlyDate(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = WEEKDAY_ZH[date.getDay()];
  return `${month}月${day}日 · ${weekday}`;
}

export function formatShortDate(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function formatTimeHHMM(date: Date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) {
    return `${rounded}m`;
  }
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (m === 0) {
    return `${h}h`;
  }
  return `${h}h ${m}m`;
}

export function formatHM(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const mm = String(rounded % 60).padStart(2, '0');
  return `${h}:${mm}`;
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Calculates how much of the user's configured daytime active window has elapsed (0..100).
 */
export function calculateDayElapsedPercent(
  now: Date,
  startHour: number,
  endHour: number
): number {
  const safeStart = Math.max(0, Math.min(23, startHour));
  const safeEnd = Math.max(safeStart + 1, Math.min(24, endHour));

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = safeStart * 60;
  const endMinutes = safeEnd * 60;

  if (currentMinutes <= startMinutes) return 0;
  if (currentMinutes >= endMinutes) return 100;

  const ratio = (currentMinutes - startMinutes) / (endMinutes - startMinutes);
  return Math.round(ratio * 100);
}

/**
 * Converts a checkpoint "HH:mm" into a percentage position along the daytime bar.
 */
export function getCheckpointPercent(
  timeHHMM: string,
  startHour: number,
  endHour: number
): number | null {
  const [h, m] = timeHHMM.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const startMinutes = startHour * 60;
  const endMinutes = Math.max(startHour + 1, endHour) * 60;
  const target = h * 60 + m;
  if (target <= startMinutes || target >= endMinutes) return null;
  return Math.round(((target - startMinutes) / (endMinutes - startMinutes)) * 100);
}
