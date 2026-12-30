import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { APP_NAME } from '../components/page-header.tsx';

interface TopBarProps {
  title: string;
  /** The page this one was opened from, for an arrow that goes back to it. */
  back?: { to: string; label: string };
  /** Links to the pages beside this one. They take the title's place, which is still read out. */
  tabs?: ReactNode;
  /** Buttons at the right end, such as "New transaction". */
  actions?: ReactNode;
}

/**
 * The strip at the top of a main page, which stays in view while the page scrolls. It also sets
 * the browser tab's title.
 */
export function TopBar({ title, back, tabs, actions }: TopBarProps) {
  return (
    <header className="sticky top-(--app-top-offset) z-10 flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-page/90 px-4 backdrop-blur-sm md:px-7">
      <title>{`${title} · ${APP_NAME}`}</title>
      <div className="flex items-center gap-1.5">
        {back && (
          <Link
            to={back.to}
            aria-label={back.label}
            className="-ml-2 grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
          >
            <ChevronLeft aria-hidden className="size-4.5" />
          </Link>
        )}
        <h1 className={tabs ? 'sr-only' : 'font-semibold text-lg'}>{title}</h1>
        {tabs}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}
