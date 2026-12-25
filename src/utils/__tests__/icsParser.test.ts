import { describe, expect, it } from 'vitest';
import { parseIcsEvents } from '@/utils/icsParser';

describe('parseIcsEvents', () => {
  it('parses timed VEVENTs with folded lines, TZID, DURATION, and filters cancelled/all-day/out-of-range', () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:evt-1',
      'SUMMARY:季度产品路线',
      ' 评审会议',
      'DTSTART;TZID=Asia/Shanghai:20261225T140000',
      'DTEND;TZID=Asia/Shanghai:20261225T153000',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:evt-2',
      'SUMMARY:1对1 沟通\\, 同步进展',
      'DTSTART:20261226T100000',
      'DURATION:PT45M',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:evt-allday',
      'SUMMARY:圣诞节全天假期',
      'DTSTART;VALUE=DATE:20261225',
      'DTEND;VALUE=DATE:20261226',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:evt-cancelled',
      'SUMMARY:已取消的会议',
      'STATUS:CANCELLED',
      'DTSTART:20261225T110000',
      'DTEND:20261225T120000',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:evt-out-of-range',
      'SUMMARY:下个月评审',
      'DTSTART:20270115T090000',
      'DTEND:20270115T100000',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const events = parseIcsEvents(sampleIcs, '2026-12-25', '2026-12-31');
    expect(events).toHaveLength(2);

    expect(events[0]).toMatchObject({
      uid: 'evt-1',
      title: '季度产品路线评审会议',
      dateKey: '2026-12-25',
      startHHMM: '14:00',
      durationMinutes: 90,
    });

    expect(events[1]).toMatchObject({
      uid: 'evt-2',
      title: '1对1 沟通, 同步进展',
      dateKey: '2026-12-26',
      startHHMM: '10:00',
      durationMinutes: 45,
    });
  });
});
