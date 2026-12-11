import type { ReactNode } from 'react';

export type StatusTone = 'accent' | 'amber' | 'danger' | 'neutral';

interface StatusChipProps {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASS: Record<StatusTone, string> = {
  accent: 'bg-accent-tint text-accent',
  amber: 'bg-amber-tint text-amber',
  danger: 'bg-danger-tint text-danger',
  neutral: 'bg-sunken text-ink-2',
};

export function StatusChip({
  tone = 'neutral',
  children,
  className = '',
}: StatusChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-caption font-medium whitespace-nowrap ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
