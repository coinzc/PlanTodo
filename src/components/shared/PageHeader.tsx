import type { ReactNode } from 'react';

interface PageHeaderProps {
  dateKey?: string;
  title?: string;
  subtitle: string;
  actions?: ReactNode;
}

export function PageHeader({
  dateKey,
  title,
  subtitle,
  actions,
}: PageHeaderProps) {
  const dateDisplay = dateKey ? dateKey.slice(5).replace('-', '.') : null;

  return (
    <header className="flex items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {dateDisplay ? (
          <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <h1 className="num text-hero font-light tracking-[-0.025em] text-ink">
              {dateDisplay}
            </h1>
            <p className="text-title font-medium text-ink-2">{subtitle}</p>
          </div>
        ) : (
          <>
            <h1 className="text-h2 font-semibold text-ink">{title}</h1>
            <p className="mt-1 text-body-sm text-ink-3">{subtitle}</p>
          </>
        )}
      </div>
      {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
    </header>
  );
}
