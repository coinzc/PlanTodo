import type { ReactNode } from 'react';

interface PageLayoutProps {
  children: ReactNode;
  rail?: ReactNode;
  width?: 'default' | 'wide';
}

export function PageLayout({
  children,
  rail,
  width = 'default',
}: PageLayoutProps) {
  if (width === 'wide') {
    return (
      <div className="mx-auto w-full max-w-[1140px] px-5 py-8 md:px-10 md:py-10">
        {children}
      </div>
    );
  }

  if (rail) {
    return (
      <div className="mx-auto w-full max-w-[720px] lg:max-w-[1080px] px-5 py-8 md:px-8 lg:px-8 xl:px-10 md:py-10 lg:grid lg:grid-cols-[minmax(0,1fr)_292px] xl:grid-cols-[minmax(0,680px)_320px] lg:gap-7 xl:gap-10 lg:items-start">
        <div className="min-w-0">{children}</div>
        <aside
          aria-label="情境侧栏"
          className="hidden lg:block sticky top-10 self-start space-y-4"
        >
          {rail}
        </aside>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[720px] px-5 py-8 md:px-10 md:py-12">
      {children}
    </div>
  );
}
