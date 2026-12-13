import type { ReactNode } from 'react';

export const APP_NAME = 'Finance Tracker';

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Buttons shown next to the title, such as "New account". */
  actions?: ReactNode;
  /** Keeps the title for screen readers and the tab only, for a page that leads with figures. */
  hideTitle?: boolean;
}

/** The title block at the top of every page. It also sets the browser tab's title. */
export function PageHeader({ title, description, actions, hideTitle = false }: PageHeaderProps) {
  if (hideTitle) {
    return (
      <>
        <title>{`${title} · ${APP_NAME}`}</title>
        <h1 className="sr-only">{title}</h1>
      </>
    );
  }
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <title>{`${title} · ${APP_NAME}`}</title>
      <div>
        <h1 className="font-semibold text-2xl tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-paper-600 dark:text-paper-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}
