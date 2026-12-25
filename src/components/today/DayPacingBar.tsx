import {
  calculateDayElapsedPercent,
  formatHM,
  formatTimeHHMM,
  getCheckpointPercent,
} from '@/utils/date';
import { getPacingStatus } from '@/utils/metrics';
import { StatusChip } from '@/components/shared/StatusChip';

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

  const statusChip = (() => {
    switch (pacing.level) {
      case 'lagging':
        return (
          <StatusChip tone="amber" className="num">
            落后 {pacing.lagPercent}%
          </StatusChip>
        );
      case 'ahead':
        return <StatusChip tone="accent">领先</StatusChip>;
      case 'completed':
        return <StatusChip tone="accent">已全部完成</StatusChip>;
      case 'empty':
        return <StatusChip tone="neutral">尚无计划</StatusChip>;
      default:
        return <StatusChip tone="neutral">节奏同步</StatusChip>;
    }
  })();

  return (
    <section aria-label="白昼节拍尺">
      {/* Row 1: Start — Dual Tracks + Now Hairline — End */}
      <div className="flex items-center pt-5">
        <span className="num text-caption text-ink-3 shrink-0">
          {String(dayStartHour).padStart(2, '0')}:00
        </span>

        <div className="relative flex-1 mx-3">
          {/* Now vertical hairline spanning both tracks */}
          <div
            className="pointer-events-none absolute -top-1 -bottom-1 z-10 w-px bg-ink"
            style={{ left: `${pacing.elapsedPercent}%` }}
          >
            <span
              className="num absolute -top-5 whitespace-nowrap text-caption font-medium text-ink"
              style={{
                transform:
                  pacing.elapsedPercent < 12
                    ? 'translateX(0%)'
                    : pacing.elapsedPercent > 88
                      ? 'translateX(-100%)'
                      : 'translateX(-50%)',
              }}
            >
              {nowLabel}
            </span>
          </div>

          <div className="space-y-1.5">
            {/* Top Track: Elapsed Day Time */}
            <div className="relative h-2 w-full rounded-full bg-rule overflow-hidden">
              <div
                className="h-full rounded-full bg-ink-3/70 transition-all duration-500"
                style={{ width: `${pacing.elapsedPercent}%` }}
              />
            </div>

            {/* Check-in tick notches (interactive hover tooltip) */}
            {checkpoints.map((cp) => (
              <div
                key={cp.time}
                title={`核对节点 ${cp.time}`}
                className="group/cp absolute top-0 bottom-0 z-10 w-3 -ml-1.5 flex items-center justify-center cursor-help"
                style={{ left: `${cp.percent}%` }}
              >
                <span className="h-2.5 w-[2px] rounded-full bg-ink-3/60 group-hover/cp:bg-ink transition-colors" />
              </div>
            ))}

            {/* Bottom Track: Completed Plan Duration + Amber Lag Hatch */}
            <div className="relative h-2 w-full rounded-full bg-rule overflow-hidden">
              {isLagging && (
                <div
                  className="hatch-amber absolute inset-y-0 transition-all duration-500"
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

        <span className="num text-caption text-ink-3 shrink-0">
          {String(dayEndHour).padStart(2, '0')}:00
        </span>
      </div>

      {/* Row 2: Summary & Semantic Status Chip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-body-sm">
        <div className="text-ink-2">
          时间已过 <span className="num font-medium text-ink">{pacing.elapsedPercent}%</span> · 完成{' '}
          <span className="num font-medium text-ink">{pacing.completionPercent}%</span>
          {plannedMinutes > 0 && (
            <span className="num text-ink-3">
              （{formatHM(completedMinutes)} / {formatHM(plannedMinutes)}）
            </span>
          )}
        </div>
        <div>{statusChip}</div>
      </div>

      {isLagging && (
        <p className="mt-1.5 text-caption text-amber leading-relaxed">
          {pacing.message}
        </p>
      )}
    </section>
  );
}
