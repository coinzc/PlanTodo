import {
  calculateDayElapsedPercent,
  formatHM,
  formatTimeHHMM,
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
  const nowLabel = formatTimeHHMM(now);

  const checkpoints = checkinTimes
    .map((time) => ({
      time,
      percent: getCheckpointPercent(time, dayStartHour, dayEndHour),
    }))
    .filter((item): item is { time: string; percent: number } => item.percent !== null);

  const isLagging = pacing.level === 'lagging';

  const statusNode = (() => {
    switch (pacing.level) {
      case 'lagging':
        return (
          <span className="num text-ink font-semibold">
            落后 {pacing.lagPercent}%
          </span>
        );
      case 'ahead':
        return <span className="text-accent">领先</span>;
      case 'completed':
        return <span className="text-accent">已全部完成</span>;
      case 'empty':
        return <span className="text-ink-3">尚无计划</span>;
      default:
        return <span className="text-ink-3">节奏同步</span>;
    }
  })();

  return (
    <section className="mt-6" aria-label="白昼节拍尺">
      {/* Row 1: Start — Dual Tracks + Now Hairline — End */}
      <div className="flex items-center pt-5">
        <span className="num text-[11px] text-ink-3 shrink-0">
          {String(dayStartHour).padStart(2, '0')}:00
        </span>

        <div className="relative flex-1 mx-3">
          {/* Now vertical hairline spanning both tracks */}
          <div
            className="pointer-events-none absolute -top-[3px] -bottom-[3px] z-10 w-px bg-ink"
            style={{ left: `${pacing.elapsedPercent}%` }}
          >
            <span
              className="num absolute -top-4 whitespace-nowrap text-[10px] leading-none text-ink"
              style={{
                transform:
                  pacing.elapsedPercent < 10
                    ? 'translateX(0%)'
                    : pacing.elapsedPercent > 90
                      ? 'translateX(-100%)'
                      : 'translateX(-50%)',
              }}
            >
              {nowLabel}
            </span>
          </div>

          <div className="space-y-[3px]">
            {/* Top Track: Elapsed Day Time */}
            <div className="relative h-1 w-full rounded-full bg-rule overflow-hidden">
              <div
                className="h-full rounded-full bg-ink-3 transition-all duration-500"
                style={{ width: `${pacing.elapsedPercent}%` }}
              />
            </div>

            {/* Check-in tick notches */}
            {checkpoints.map((cp) => (
              <div
                key={cp.time}
                title={`核对节点 ${cp.time}`}
                className="pointer-events-none absolute top-[5px] h-1 w-px bg-rule-strong"
                style={{ left: `${cp.percent}%` }}
              />
            ))}

            {/* Bottom Track: Completed Plan Duration + Lag Hatch */}
            <div className="relative h-1 w-full rounded-full bg-rule overflow-hidden">
              {isLagging && (
                <div
                  className="hatch absolute inset-y-0 transition-all duration-500"
                  style={{
                    left: `${pacing.completionPercent}%`,
                    width: `${Math.max(
                      0,
                      pacing.elapsedPercent - pacing.completionPercent
                    )}%`,
                  }}
                />
              )}
              <div
                className="relative h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${pacing.completionPercent}%` }}
              />
            </div>
          </div>
        </div>

        <span className="num text-[11px] text-ink-3 shrink-0">
          {String(dayEndHour).padStart(2, '0')}:00
        </span>
      </div>

      {/* Row 2: Summary & Status */}
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
        <div className="text-ink-2">
          时间已过 <span className="num">{pacing.elapsedPercent}%</span> · 完成{' '}
          <span className="num">{pacing.completionPercent}%</span>
          {plannedMinutes > 0 && (
            <span className="num text-ink-3">
              （{formatHM(completedMinutes)} / {formatHM(plannedMinutes)}）
            </span>
          )}
        </div>
        <div>{statusNode}</div>
      </div>

      {isLagging && (
        <p className="mt-1 text-xs text-ink-3 leading-relaxed">
          {pacing.message}
        </p>
      )}
    </section>
  );
}
