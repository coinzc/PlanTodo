import { formatHM } from '@/utils/date';

interface TotalsRowProps {
  label: string;
  value: number;
  budget?: number;
}

export function TotalsRow({ label, value, budget }: TotalsRowProps) {
  const isOver = budget !== undefined && value > budget;

  return (
    <div className="mt-3 pt-3 border-t-[3px] border-double border-rule-strong">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-body-sm font-medium text-ink-2">{label}</span>
        <div className="num text-title text-right">
          <span className={isOver ? 'text-danger font-semibold' : 'text-ink font-medium'}>
            {formatHM(value)}
          </span>
          {budget !== undefined && (
            <span className="text-ink-3 font-normal"> / {formatHM(budget)}</span>
          )}
        </div>
      </div>
      {isOver && budget !== undefined && (
        <p className="num mt-1 text-right text-caption font-medium text-danger">
          超出预算 {formatHM(value - budget)}
        </p>
      )}
    </div>
  );
}
