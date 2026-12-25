import { getLocalDateKey, parseLocalDateKey } from '@/utils/date';

export interface ParsedCalendarEvent {
  uid: string;
  title: string;
  dateKey: string; // YYYY-MM-DD (local)
  startHHMM: string; // HH:mm (local)
  durationMinutes: number;
}

/**
 * Unfolds RFC 5545 folded lines (CRLF/LF followed by a single space or tab).
 */
function unfoldIcsLines(raw: string): string[] {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

/**
 * Parses an ICS datetime value (UTC `Z`, floating local, or TZID-qualified local).
 * Returns null for all-day DATE values (e.g. `20261225`) so they don't clutter hourly timelines.
 */
function parseIcsDateTime(rawValue: string, params: string): Date | null {
  const value = rawValue.trim();
  if (/VALUE=DATE\b/i.test(params) && !/VALUE=DATE-TIME/i.test(params)) {
    return null;
  }
  // Matches YYYYMMDDTHHMMSS(Z?)
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  const isUtc = Boolean(match[7]);

  if (isUtc) {
    return new Date(Date.UTC(year, month, day, hour, minute, second));
  }
  return new Date(year, month, day, hour, minute, second);
}

/**
 * Parses RFC 5545 DURATION strings like `PT1H30M`, `PT45M`, `PT2H`.
 */
function parseIcsDurationMinutes(raw: string): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(
    raw.trim()
  );
  if (!m) return null;
  const days = m[1] ? Number(m[1]) : 0;
  const hours = m[2] ? Number(m[2]) : 0;
  const mins = m[3] ? Number(m[3]) : 0;
  const total = days * 1440 + hours * 60 + mins;
  return total > 0 ? total : null;
}

/**
 * Extracts timed VEVENTs within [startDateKey, endDateKey] (inclusive) from raw .ics text.
 */
export function parseIcsEvents(
  icsText: string,
  startDateKey: string,
  endDateKey: string
): ParsedCalendarEvent[] {
  const lines = unfoldIcsLines(icsText);
  const events: ParsedCalendarEvent[] = [];

  let inEvent = false;
  let uid = '';
  let summary = '';
  let dtStart: Date | null = null;
  let dtEnd: Date | null = null;
  let durationMin: number | null = null;
  let status = '';
  let index = 0;

  const flushEvent = () => {
    if (!inEvent) return;
    if (status.toUpperCase() === 'CANCELLED') return;
    if (!summary || !dtStart) return;

    const dateKey = getLocalDateKey(dtStart);
    if (dateKey < startDateKey || dateKey > endDateKey) return;

    let mins = 30;
    if (dtEnd && dtEnd.getTime() > dtStart.getTime()) {
      mins = Math.round((dtEnd.getTime() - dtStart.getTime()) / 60000);
    } else if (durationMin !== null) {
      mins = durationMin;
    }

    // Clamp to reasonable single-day block bounds (10m..480m)
    const clampedMinutes = Math.max(10, Math.min(480, mins));
    const hh = String(dtStart.getHours()).padStart(2, '0');
    const mm = String(dtStart.getMinutes()).padStart(2, '0');

    events.push({
      uid: uid || `ics_${dateKey}_${hh}${mm}_${index++}`,
      title: summary,
      dateKey,
      startHHMM: `${hh}:${mm}`,
      durationMinutes: clampedMinutes,
    });
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      summary = '';
      dtStart = null;
      dtEnd = null;
      durationMin = null;
      status = '';
      continue;
    }

    if (trimmed === 'END:VEVENT') {
      flushEvent();
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const rawKey = trimmed.slice(0, colonIdx);
    const rawVal = trimmed.slice(colonIdx + 1);
    const semiIdx = rawKey.indexOf(';');
    const propName = (semiIdx === -1 ? rawKey : rawKey.slice(0, semiIdx)).toUpperCase();
    const params = semiIdx === -1 ? '' : rawKey.slice(semiIdx + 1);

    if (propName === 'UID') {
      uid = rawVal.trim();
    } else if (propName === 'SUMMARY') {
      summary = unescapeIcsText(rawVal);
    } else if (propName === 'DTSTART') {
      dtStart = parseIcsDateTime(rawVal, params);
    } else if (propName === 'DTEND') {
      dtEnd = parseIcsDateTime(rawVal, params);
    } else if (propName === 'DURATION') {
      durationMin = parseIcsDurationMinutes(rawVal);
    } else if (propName === 'STATUS') {
      status = rawVal.trim();
    }
  }

  // Sort chronologically by dateKey + startHHMM
  events.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    return a.startHHMM.localeCompare(b.startHHMM);
  });

  // Deduplicate identical uid + dateKey + startHHMM
  const seen = new Set<string>();
  return events.filter((ev) => {
    const key = `${ev.dateKey}|${ev.startHHMM}|${ev.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(parseLocalDateKey(ev.dateKey));
  });
}
