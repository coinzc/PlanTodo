import { formatHM } from '@/utils/date';

interface TotalsRowProps {
  label: string;
  value: number;
  budget?: number;
}

export function TotalsRow({ label, value, budget }: TotalsRowProps) {
  const isOver = budget !== undefined && value > budget;

  return (
    <div className="mt-2 pt-3 border-t-[3px] border-double border-rule-strong">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[13px] text-ink-2">{label}</span>
        <div className="num text-[15px] text-right">
          <span className={isOver ? 'text-danger font-medium' : 'text-ink'}>
            {formatHM(value)}
          </span>
          {budget !== undefined && (
            <span className="text-ink-3"> / {formatHM(budget)}</span>
          )}
        </div>
      </div>
      {isOver && budget !== undefined && (
        <p className="num mt-1 text-right text-[12px] text-danger">
          超出 {formatHM(value - budget)}
        </p>
      )}
    </div>
  );
}
