import { describe, expect, it } from 'vitest';
import {
  addDays,
  calculateDayElapsedPercent,
  formatHM,
  formatMinutes,
  formatSecondsClock,
  getCheckpointPercent,
  getLocalDateKey,
} from '@/utils/date';

describe('date utilities', () => {
  it('formats local date key without UTC shift', () => {
    const earlyMorning = new Date(2026, 11, 8, 0, 15, 0); // Dec 8, 00:15 local
    expect(getLocalDateKey(earlyMorning)).toBe('2026-12-08');
  });

  it('adds and subtracts days accurately across month boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('computes daytime elapsed percent cleanly at boundaries', () => {
    expect(calculateDayElapsedPercent(new Date(2026, 11, 8, 8, 30), 9, 21)).toBe(0);
    expect(calculateDayElapsedPercent(new Date(2026, 11, 8, 15, 0), 9, 21)).toBe(50);
    expect(calculateDayElapsedPercent(new Date(2026, 11, 8, 22, 0), 9, 21)).toBe(100);
  });

  it('places check-in notches within active window and ignores out-of-range', () => {
    expect(getCheckpointPercent('15:00', 9, 21)).toBe(50);
    expect(getCheckpointPercent('08:00', 9, 21)).toBeNull();
    expect(getCheckpointPercent('22:00', 9, 21)).toBeNull();
  });

  it('formats minutes and clock seconds readably', () => {
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(90)).toBe('1h 30m');
    expect(formatSecondsClock(125)).toBe('02:05');
    expect(formatSecondsClock(3661)).toBe('01:01:01');
  });

  it('formats ledger h:mm durations accurately', () => {
    expect(formatHM(45)).toBe('0:45');
    expect(formatHM(90)).toBe('1:30');
    expect(formatHM(120)).toBe('2:00');
    expect(formatHM(0)).toBe('0:00');
    expect(formatHM(-15)).toBe('0:00');
    expect(formatHM(59.6)).toBe('1:00');
  });
});
