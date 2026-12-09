import { formatHM } from '@/utils/date';

interface SectionHeaderProps {
  label: string;
  count?: string;
  total?: number;
}

export function SectionHeader({ label, count, total }: SectionHeaderProps) {
  return (
    <div className="flex items-center mt-8 mb-1">
      <h2 className="text-[12px] font-semibold text-ink-2">{label}</h2>
      {count !== undefined && (
        <span className="num ml-2 text-[12px] text-ink-3">{count}</span>
      )}
      <span aria-hidden className="mx-3 h-px flex-1 bg-rule" />
      {total !== undefined && (
        <span className="num text-[12px] text-ink-3">{formatHM(total)}</span>
      )}
    </div>
  );
}
