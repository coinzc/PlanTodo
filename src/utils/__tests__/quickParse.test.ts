import { describe, expect, it } from 'vitest';
import { parseQuickTaskInput } from '@/utils/quickParse';

describe('parseQuickTaskInput', () => {
  it('parses duration, schedule, core marker, and target hint together', () => {
    const res = parseQuickTaskInput('完成季度设计评审 45m @14:30 !core #今天');
    expect(res.title).toBe('完成季度设计评审');
    expect(res.estimatedMinutes).toBe(45);
    expect(res.scheduledStart).toBe('14:30');
    expect(res.asCore).toBe(true);
    expect(res.targetHint).toBe('today');
    expect(res.matchedTokens).toEqual({
      duration: '45m',
      schedule: '@14:30',
      core: '!core',
      target: '#今天',
    });
  });

  it('supports Chinese and compound durations and clock shorthand', () => {
    expect(parseQuickTaskInput('写周报 1h30m @9:00').estimatedMinutes).toBe(90);
    expect(parseQuickTaskInput('写周报 1h30m @9:00').scheduledStart).toBe('09:00');
    expect(parseQuickTaskInput('深度阅读 1.5h @15点半').estimatedMinutes).toBe(90);
    expect(parseQuickTaskInput('深度阅读 1.5h @15点半').scheduledStart).toBe('15:30');
    expect(parseQuickTaskInput('整理报销单 1小时30分 @16点15分 #明天')).toMatchObject({
      title: '整理报销单',
      estimatedMinutes: 90,
      scheduledStart: '16:15',
      targetHint: 'tomorrow',
    });
    expect(parseQuickTaskInput('晨会复盘 20分钟 !!')).toMatchObject({
      title: '晨会复盘',
      estimatedMinutes: 20,
      asCore: true,
    });
  });

  it('does not falsely match emails, invalid times, or out-of-range numbers', () => {
    const email = parseQuickTaskInput('发邮件给 alice@example.com 确认需求');
    expect(email.title).toBe('发邮件给 alice@example.com 确认需求');
    expect(email.scheduledStart).toBeNull();
    expect(email.estimatedMinutes).toBeNull();

    const invalidTime = parseQuickTaskInput('测试边界 @25:00 1000m');
    expect(invalidTime.scheduledStart).toBeNull();
    expect(invalidTime.estimatedMinutes).toBeNull();
    expect(invalidTime.title).toBe('测试边界 @25:00 1000m');
  });

  it('respects ignore options when user dismisses a parsed chip', () => {
    const res = parseQuickTaskInput('核对 30m 跑道图纸 @14:00', {
      ignore: { duration: true },
    });
    expect(res.estimatedMinutes).toBeNull();
    expect(res.scheduledStart).toBe('14:00');
    expect(res.title).toBe('核对 30m 跑道图纸');
  });

  it('falls back to raw input if stripping tokens would leave an empty title', () => {
    const res = parseQuickTaskInput('30m @14:00 !core');
    expect(res.title).toBe('30m @14:00 !core');
    expect(res.estimatedMinutes).toBeNull();
    expect(res.scheduledStart).toBeNull();
    expect(res.asCore).toBe(false);
  });

  it('detects #会议 / #日程 / #event tokens as fixed calendar events and overrides core', () => {
    const res = parseQuickTaskInput('产品需求评审 1h @14:00 #会议 !core #今天');
    expect(res.title).toBe('产品需求评审 !core');
    expect(res.isEvent).toBe(true);
    expect(res.asCore).toBe(false);
    expect(res.estimatedMinutes).toBe(60);
    expect(res.scheduledStart).toBe('14:00');
    expect(res.targetHint).toBe('today');
  });
});
