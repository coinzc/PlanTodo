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
      <div className="mx-auto w-full max-w-[1080px] px-5 py-8 md:px-10 md:py-12">
        {children}
      </div>
    );
  }

  if (rail) {
    return (
      <div className="mx-auto w-full max-w-[720px] xl:max-w-[1080px] px-5 py-8 md:px-10 md:py-12 xl:grid xl:grid-cols-[minmax(0,680px)_320px] xl:gap-10 xl:items-start">
        <div className="min-w-0">{children}</div>
        <aside
          aria-label="情境侧栏"
          className="hidden xl:block sticky top-10 self-start space-y-4"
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
