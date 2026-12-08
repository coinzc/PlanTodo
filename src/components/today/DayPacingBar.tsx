import { AlertTriangle, CheckCircle2, Compass } from 'lucide-react';
import {
  calculateDayElapsedPercent,
  formatMinutes,
  getCheckpointPercent,
} from '@/utils/date';
import { getPacingStatus } from '@/utils/metrics';

interface DayPacingBarProps {
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
  checkinTimes: string[];
  completedMinutes: number;
  plannedMinutes: number;
}

export function DayPacingBar({
  now,
  dayStartHour,
  dayEndHour,
  checkinTimes,
  completedMinutes,
  plannedMinutes,
}: DayPacingBarProps) {
  const elapsedPercent = calculateDayElapsedPercent(now, dayStartHour, dayEndHour);
  const pacing = getPacingStatus(elapsedPercent, completedMinutes, plannedMinutes);

  const checkpoints = checkinTimes
    .map((time) => ({
      time,
      percent: getCheckpointPercent(time, dayStartHour, dayEndHour),
    }))
    .filter((item): item is { time: string; percent: number } => item.percent !== null);

  const isLagging = pacing.level === 'lagging';

  return (
    <section
      className="paper-card rounded-2xl p-5"
      aria-label="白昼节拍尺"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ink-muted)' }}
          >
            白昼节拍尺
          </span>
          <span
            className="font-numeric text-xs"
            style={{ color: 'var(--ink-muted)' }}
          >
            {String(dayStartHour).padStart(2, '0')}:00 – {String(dayEndHour).padStart(2, '0')}:00
          </span>
        </div>

        <div className="font-numeric flex items-center gap-3 text-xs">
          <span style={{ color: 'var(--ink-secondary)' }}>
            时间流逝 <strong>{pacing.elapsedPercent}%</strong>
          </span>
          <span
            style={{
              color: isLagging ? 'var(--signal-warn)' : 'var(--accent-primary)',
            }}
          >
            计划完成 <strong>{pacing.completionPercent}%</strong>
            {plannedMinutes > 0 && (
              <span className="ml-1 opacity-80">
                ({formatMinutes(completedMinutes)} / {formatMinutes(plannedMinutes)})
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Dual-Track Horizon Ruler */}
      <div className="mt-4 space-y-2.5">
        {/* Track 1: Time Elapsed */}
        <div className="relative">
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${pacing.elapsedPercent}%`,
                backgroundColor: 'var(--border-strong)',
              }}
            />
          </div>
          {/* Scheduled Check-in Notches */}
          {checkpoints.map((cp) => (
            <div
              key={cp.time}
              title={`核对节点 ${cp.time}`}
              className="absolute top-0 h-2 w-0.5"
              style={{
                left: `${cp.percent}%`,
                backgroundColor: 'var(--ink-muted)',
                opacity: 0.45,
              }}
            />
          ))}
        </div>

        {/* Track 2: Plan Progress + Lag Delta Highlight */}
        <div
          className="relative h-3 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          {/* Lag Gap Warning Zone */}
          {isLagging && (
            <div
              className="absolute inset-y-0 transition-all duration-500"
              style={{
                left: `${pacing.completionPercent}%`,
                width: `${Math.max(0, pacing.elapsedPercent - pacing.completionPercent)}%`,
                backgroundColor: 'var(--signal-warn-soft)',
                borderRight: '2px solid var(--signal-warn)',
              }}
            />
          )}

          {/* Actual Completed Fill */}
          <div
            className="relative h-full rounded-full transition-all duration-500"
            style={{
              width: `${pacing.completionPercent}%`,
              backgroundColor: isLagging
                ? 'var(--signal-warn)'
                : 'var(--accent-primary)',
            }}
          />
        </div>
      </div>

      {/* Calm Actionable Status Callout */}
      <div
        className="mt-3.5 flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed"
        style={{
          backgroundColor: isLagging
            ? 'var(--signal-warn-soft)'
            : pacing.level === 'completed'
              ? 'var(--signal-ok-soft)'
              : 'var(--bg-surface-subtle)',
          color: isLagging
            ? 'var(--signal-warn)'
            : pacing.level === 'completed'
              ? 'var(--signal-ok)'
              : 'var(--ink-secondary)',
        }}
      >
        {isLagging ? (
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        ) : pacing.level === 'completed' ? (
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        ) : (
          <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        )}
        <span>{pacing.message}</span>
      </div>
    </section>
  );
}
