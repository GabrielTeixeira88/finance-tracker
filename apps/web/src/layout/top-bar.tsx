import type { ReactNode } from 'react';
import { APP_NAME } from '../components/page-header.tsx';

interface TopBarProps {
  title: string;
  /** Buttons at the right end, such as "New transaction". */
  actions?: ReactNode;
}

/**
 * The strip at the top of a main page, which stays in view while the page scrolls. It also sets
 * the browser tab's title.
 */
export function TopBar({ title, actions }: TopBarProps) {
  return (
    <header className="sticky top-(--app-top-offset) z-10 flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-page/90 px-4 backdrop-blur-sm md:px-7">
      <title>{`${title} · ${APP_NAME}`}</title>
      <h1 className="font-semibold text-lg">{title}</h1>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}
