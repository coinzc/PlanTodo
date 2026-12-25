import { Clock, X } from 'lucide-react';
import {
  WEEKDAY_ORDER,
  WEEKEND_DAYS,
  WORKDAY_DAYS,
  sanitizeDaysOfWeek,
} from '@/utils/routines';

interface RoutineCadencePickerProps {
  daysOfWeek?: number[];
  scheduledStart?: string | null;
  onChangeDays: (days: number[] | undefined) => void;
  onChangeScheduledStart: (slot: string | null) => void;
}

export function RoutineCadencePicker({
  daysOfWeek,
  scheduledStart,
  onChangeDays,
  onChangeScheduledStart,
}: RoutineCadencePickerProps) {
  const cleanDays = sanitizeDaysOfWeek(daysOfWeek);
  const isEveryday = !cleanDays;
  const isWorkdays =
    Boolean(cleanDays) &&
    cleanDays!.length === 5 &&
    WORKDAY_DAYS.every((d) => cleanDays!.includes(d));
  const isWeekend =
    Boolean(cleanDays) &&
    cleanDays!.length === 2 &&
    WEEKEND_DAYS.every((d) => cleanDays!.includes(d));

  const toggleDay = (day: number) => {
    const base = cleanDays ? [...cleanDays] : [0, 1, 2, 3, 4, 5, 6];
    const next = base.includes(day)
      ? base.filter((d) => d !== day)
      : [...base, day];
    // Prevent empty selection by keeping everyday when all unchecked or all checked
    if (next.length === 0 || next.length === 7) {
      onChangeDays(undefined);
    } else {
      onChangeDays(sanitizeDaysOfWeek(next));
    }
  };

  return (
    <div className="space-y-2 text-caption">
      {/* Quick Presets + 7 Weekday Chips */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onChangeDays(undefined)}
          className={`rounded-[4px] px-1.5 py-0.5 transition-colors cursor-pointer ${
            isEveryday
              ? 'bg-accent text-on-accent font-medium'
              : 'bg-sunken text-ink-3 hover:text-ink'
          }`}
        >
          每天
        </button>
        <button
          type="button"
          onClick={() => onChangeDays([...WORKDAY_DAYS])}
          className={`rounded-[4px] px-1.5 py-0.5 transition-colors cursor-pointer ${
            isWorkdays
              ? 'bg-accent text-on-accent font-medium'
              : 'bg-sunken text-ink-3 hover:text-ink'
          }`}
        >
          工作日
        </button>
        <button
          type="button"
          onClick={() => onChangeDays([...WEEKEND_DAYS])}
          className={`rounded-[4px] px-1.5 py-0.5 transition-colors cursor-pointer ${
            isWeekend
              ? 'bg-accent text-on-accent font-medium'
              : 'bg-sunken text-ink-3 hover:text-ink'
          }`}
        >
          周末
        </button>
      </div>

      <div className="flex items-center gap-1">
        {WEEKDAY_ORDER.map(({ day, short }) => {
          const selected = isEveryday || Boolean(cleanDays?.includes(day));
          return (
            <button
              key={day}
              type="button"
              onClick={() => toggleDay(day)}
              aria-pressed={selected}
              className={`h-6 w-6 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer ${
                selected
                  ? 'bg-accent-tint text-accent border border-accent/35'
                  : 'bg-sunken/70 text-ink-3 border border-transparent hover:text-ink'
              }`}
            >
              {short}
            </button>
          );
        })}
      </div>

      {/* Optional Default Time Slot */}
      <div className="flex items-center gap-1.5 text-ink-3">
        <Clock className="h-3 w-3 shrink-0" />
        <span className="shrink-0">默认时段</span>
        <input
          type="time"
          aria-label="例行默认时段"
          value={scheduledStart ?? ''}
          onChange={(e) => onChangeScheduledStart(e.target.value || null)}
          className="field num h-6 py-0 px-1.5 text-[11px] w-auto"
        />
        {scheduledStart && (
          <button
            type="button"
            onClick={() => onChangeScheduledStart(null)}
            aria-label="清除默认时段"
            className="text-ink-3 hover:text-danger cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
