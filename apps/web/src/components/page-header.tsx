import type { ReactNode } from 'react';

export const APP_NAME = 'Finance Tracker';

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Buttons shown next to the title, such as "New account". */
  actions?: ReactNode;
}

/** The title block at the top of a page of forms and lists. It also sets the browser tab's title. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="mb-5 flex min-h-13 flex-wrap items-start justify-between gap-x-4 gap-y-2 border-line border-b pb-4">
      <title>{`${title} · ${APP_NAME}`}</title>
      <div>
        <h1 className="font-semibold text-lg">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}
