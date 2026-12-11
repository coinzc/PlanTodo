interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'accent' | 'amber' | 'danger';
  label?: string;
}

const STROKE_COLOR: Record<'accent' | 'amber' | 'danger', string> = {
  accent: 'var(--c-accent)',
  amber: 'var(--c-amber-bar)',
  danger: 'var(--c-danger)',
};

export function ProgressRing({
  percent,
  size = 64,
  strokeWidth = 5,
  tone = 'accent',
  label,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `完成进度 ${clamped}%`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--c-rule)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={STROKE_COLOR[tone]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-300"
        />
      </svg>
      <span className="num absolute text-body font-semibold text-ink">
        {clamped}%
      </span>
    </div>
  );
}
