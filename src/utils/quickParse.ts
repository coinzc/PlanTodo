export type QuickTargetHint = 'today' | 'tomorrow' | 'inbox';
export type QuickParseTokenKind = 'duration' | 'schedule' | 'core' | 'target' | 'event';

export interface QuickParseOptions {
  ignore?: Partial<Record<QuickParseTokenKind, boolean>>;
}

export interface ParsedTaskDraft {
  title: string;
  estimatedMinutes: number | null;
  scheduledStart: string | null;
  asCore: boolean;
  isEvent: boolean;
  targetHint: QuickTargetHint | null;
  matchedTokens: Partial<Record<QuickParseTokenKind, string>>;
}

const MIN_ESTIMATE = 5;
const MAX_ESTIMATE = 480;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function clampMinutes(mins: number): number | null {
  if (!Number.isFinite(mins)) return null;
  const rounded = Math.round(mins);
  if (rounded < MIN_ESTIMATE || rounded > MAX_ESTIMATE) return null;
  return rounded;
}

/**
 * Parses lightweight inline tokens from a task capture input without interfering
 * with ordinary titles or email addresses.
 *
 * Supported tokens (whitespace-delimited or at start/end):
 * - Duration: `15m`, `45min`, `1.5h`, `1h30m`, `30分钟`, `1小时`, `1小时30分`, `1小时半`
 * - Schedule: `@14:00`, `@9:30`, `@14点`, `@14点半`, `@14点30`
 * - Core tier: `!core`, `!!`, `#核心`
 * - Target: `#今天` / `#今日` / `#tod` / `#today`, `#明天` / `#明日` / `#tmr` / `#tomorrow`, `#收集箱` / `#inbox`
 */
export function parseQuickTaskInput(
  raw: string,
  options?: QuickParseOptions
): ParsedTaskDraft {
  const ignore = options?.ignore ?? {};
  const trimmedRaw = raw.trim();
  if (!trimmedRaw) {
    return {
      title: '',
      estimatedMinutes: null,
      scheduledStart: null,
      asCore: false,
      isEvent: false,
      targetHint: null,
      matchedTokens: {},
    };
  }

  let working = ` ${trimmedRaw} `;
  let estimatedMinutes: number | null = null;
  let scheduledStart: string | null = null;
  let asCore = false;
  let isEvent = false;
  let targetHint: QuickTargetHint | null = null;
  const matchedTokens: Partial<Record<QuickParseTokenKind, string>> = {};

  // 1. Target hint (#今天 / #明天 / #收集箱 / #tod / #tmr / #inbox)
  if (!ignore.target) {
    const targetRe =
      /(?<=\s)(#今天|#今日|#tod|#today|#明天|#明日|#tmr|#tomorrow|#收集箱|#inbox)(?=\s)/i;
    const match = working.match(targetRe);
    if (match) {
      const token = match[1];
      const lower = token.toLowerCase();
      if (lower === '#今天' || lower === '#今日' || lower === '#tod' || lower === '#today') {
        targetHint = 'today';
      } else if (
        lower === '#明天' ||
        lower === '#明日' ||
        lower === '#tmr' ||
        lower === '#tomorrow'
      ) {
        targetHint = 'tomorrow';
      } else {
        targetHint = 'inbox';
      }
      matchedTokens.target = token;
      working = working.replace(targetRe, ' ');
    }
  }

  // 2. Event / Meeting marker (#会议 / #日程 / #event / #meeting)
  if (!ignore.event) {
    const eventRe = /(?<=\s)(#会议|#日程|#event|#meeting)(?=\s)/i;
    const match = working.match(eventRe);
    if (match) {
      isEvent = true;
      matchedTokens.event = match[1];
      working = working.replace(eventRe, ' ');
    }
  }

  // 2b. Core marker (!core / !! / #核心)
  if (!ignore.core && !isEvent) {
    const coreRe = /(?<=\s)(!core|!!|#核心)(?=\s)/i;
    const match = working.match(coreRe);
    if (match) {
      asCore = true;
      matchedTokens.core = match[1];
      working = working.replace(coreRe, ' ');
    }
  }

  // 3. Scheduled start (@14:00 / @9:30 / @14点 / @14点半 / @14点30分)
  if (!ignore.schedule) {
    const schedRe = /(?<=\s)(@(\d{1,2})(?::(\d{2})|点(?:(半)|(\d{1,2})分?)?))(?=\s)/;
    const match = working.match(schedRe);
    if (match) {
      const fullToken = match[1];
      const hasColonOrDian = fullToken.includes(':') || fullToken.includes('点');
      if (hasColonOrDian) {
        const hour = Number(match[2]);
        let minute = 0;
        if (match[3] !== undefined) {
          minute = Number(match[3]);
        } else if (match[4] === '半') {
          minute = 30;
        } else if (match[5] !== undefined) {
          minute = Number(match[5]);
        }
        if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
          scheduledStart = `${pad2(hour)}:${pad2(minute)}`;
          matchedTokens.schedule = fullToken;
          working = working.replace(schedRe, ' ');
        }
      }
    }
  }

  // 4. Duration (compound first, then hours, then minutes)
  if (!ignore.duration) {
    const patterns: Array<{ re: RegExp; toMinutes: (m: RegExpMatchArray) => number }> = [
      {
        // e.g. 1h30m, 1h30, 2h15m
        re: /(?<=\s)((\d+)h(\d{1,2})m?)(?=\s)/i,
        toMinutes: (m) => Number(m[2]) * 60 + Number(m[3]),
      },
      {
        // e.g. 1小时30分, 1小时30分钟, 1小时半
        re: /(?<=\s)((\d+)小时(?:(半)|(\d{1,2})分钟?))(?=\s)/,
        toMinutes: (m) => Number(m[2]) * 60 + (m[3] === '半' ? 30 : Number(m[4] ?? 0)),
      },
      {
        // e.g. 1.5h, 2h, 1.5hr, 2hours
        re: /(?<=\s)((\d+(?:\.\d+)?)h(?:rs?|ours?)?)(?=\s)/i,
        toMinutes: (m) => Number(m[2]) * 60,
      },
      {
        // e.g. 1.5小时, 2小时
        re: /(?<=\s)((\d+(?:\.\d+)?)小时)(?=\s)/,
        toMinutes: (m) => Number(m[2]) * 60,
      },
      {
        // e.g. 15m, 45min, 30mins, 30分钟, 30分
        re: /(?<=\s)((\d+)(?:mins?|m|分钟|分))(?=\s)/i,
        toMinutes: (m) => Number(m[2]),
      },
    ];

    for (const { re, toMinutes } of patterns) {
      const match = working.match(re);
      if (!match) continue;
      const clamped = clampMinutes(toMinutes(match));
      if (clamped !== null) {
        estimatedMinutes = clamped;
        matchedTokens.duration = match[1];
        working = working.replace(re, ' ');
        break;
      }
    }
  }

  const cleanedTitle = working.replace(/\s+/g, ' ').trim();
  const hasAnyMatch = Object.keys(matchedTokens).length > 0;

  // Never collapse the entire input into an empty title
  if (!cleanedTitle && hasAnyMatch) {
    return {
      title: trimmedRaw,
      estimatedMinutes: null,
      scheduledStart: null,
      asCore: false,
      isEvent: false,
      targetHint: null,
      matchedTokens: {},
    };
  }

  return {
    title: cleanedTitle,
    estimatedMinutes,
    scheduledStart,
    asCore,
    isEvent,
    targetHint,
    matchedTokens,
  };
}
