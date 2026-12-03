import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-zinc-200/90 bg-white px-5 dark:border-zinc-800/90 dark:bg-[#111114]">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="shrink-0 text-[15px] font-semibold tracking-[-0.015em] text-zinc-900 dark:text-zinc-100">
          {title}
        </h1>
        {subtitle && (
          <>
            <span className="hidden text-zinc-300 sm:inline dark:text-zinc-700">/</span>
            <p className="hidden truncate text-xs text-zinc-500 sm:block dark:text-zinc-400">
              {subtitle}
            </p>
          </>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}