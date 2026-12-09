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
    <header className="flex items-end justify-between gap-4 pb-6 mb-2 border-b border-rule">
      <div className="min-w-0">
        {dateDisplay ? (
          <h1 className="num text-[40px] font-light leading-none tracking-[-0.02em] text-ink">
            {dateDisplay}
          </h1>
        ) : (
          <h1 className="text-[22px] font-semibold leading-tight text-ink">
            {title}
          </h1>
        )}
        <p className="mt-1.5 text-[13px] text-ink-2">{subtitle}</p>
      </div>
      {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
    </header>
  );
}
