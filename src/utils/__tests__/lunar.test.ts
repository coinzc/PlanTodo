import { describe, expect, it } from 'vitest';
import { formatChineseLunar, formatClockDateLine } from '../lunar';

describe('lunar date formatting', () => {
  it('formats 2026-12-10 as 冬月初二 and includes Gregorian date & weekday', () => {
    const date = new Date(2026, 11, 10, 12, 0, 0);
    expect(formatChineseLunar(date)).toBe('冬月初二');
    expect(formatClockDateLine(date)).toBe('2026年12月10日  冬月初二  星期四');
  });

  it('normalizes 一月 to 正月 on Chinese New Year 2026', () => {
    const cny2026 = new Date(2026, 1, 17, 12, 0, 0);
    expect(formatChineseLunar(cny2026)).toBe('正月初一');
    expect(formatClockDateLine(cny2026)).toContain('2026年2月17日');
    expect(formatClockDateLine(cny2026)).toContain('星期二');
  });

  it('normalizes 十二月 to 腊月', () => {
    const laYue = new Date(2027, 0, 20, 12, 0, 0);
    expect(formatChineseLunar(laYue)).toMatch(/^腊月/);
  });

  it('always returns a non-empty date line with weekday', () => {
    const date = new Date(2026, 5, 1, 9, 30, 0);
    const line = formatClockDateLine(date);
    expect(line).toContain('2026年6月1日');
    expect(line).toContain('星期一');
    expect(formatChineseLunar(date).length).toBeGreaterThan(0);
  });
});
