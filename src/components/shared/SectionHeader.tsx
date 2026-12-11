import { formatHM } from '@/utils/date';

interface SectionHeaderProps {
  label: string;
  count?: string;
  total?: number;
}

export function SectionHeader({ label, count, total }: SectionHeaderProps) {
  return (
    <div className="flex items-baseline justify-between gap-3 mt-8 mb-2">
      <div className="flex items-baseline gap-2">
        <h2 className="text-title font-semibold text-ink">{label}</h2>
        {count !== undefined && (
          <span className="num text-caption text-ink-3">{count}</span>
        )}
      </div>
      {total !== undefined && (
        <span className="num text-body-sm text-ink-3">{formatHM(total)}</span>
      )}
    </div>
  );
}
