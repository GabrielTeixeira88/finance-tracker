import { Menu, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { APP_NAME } from '../components/page-header.tsx';
import { MainNav } from './main-nav.tsx';
import { useSidebarNames } from './sidebar-preference.ts';

const MENU_ID = 'main-menu';

/** The app's badge and name, linking to the overview. With `iconOnly`, wide screens show the badge alone. */
function AppName({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-semibold">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-600 text-white dark:bg-accent-400 dark:text-paper-950">
        <Wallet aria-hidden className="size-5" strokeWidth={1.75} />
      </span>
      <span className={iconOnly ? 'md:sr-only' : ''}>{APP_NAME}</span>
    </Link>
  );
}

/**
 * The frame around every page: a sidebar on wide screens, and a top bar with a menu button on
 * phones.
 */
export function AppLayout() {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showNames, toggleNames] = useSidebarNames();
  const MenuIcon = menuOpen ? X : Menu;

  return (
    <div className="min-h-dvh md:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10 focus:rounded-md focus:bg-paper-50 focus:px-3 focus:py-2 focus:shadow dark:focus:bg-paper-800"
      >
        {t('layout.skipToContent')}
      </a>

      <header className="flex h-14 items-center justify-between border-paper-200 border-b px-4 md:hidden dark:border-paper-800">
        <AppName />
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls={MENU_ID}
          onClick={() => setMenuOpen((open) => !open)}
          className="rounded-md p-2 text-paper-600 hover:bg-paper-100 dark:text-paper-400 dark:hover:bg-paper-800"
        >
          <MenuIcon aria-hidden className="size-5" />
          <span className="sr-only">{t('layout.menu')}</span>
        </button>
      </header>

      <aside
        className={`${menuOpen ? 'flex' : 'hidden'} flex-col border-paper-200 border-b bg-paper-50 md:sticky md:top-(--app-top-offset) md:flex md:h-[calc(100dvh-var(--app-top-offset))] md:shrink-0 md:border-r md:border-b-0 dark:border-paper-800 dark:bg-paper-950 ${showNames ? 'md:w-60' : 'md:w-16'}`}
      >
        <div
          className={`hidden h-16 items-center md:flex ${showNames ? 'px-5' : 'justify-center'}`}
        >
          <AppName iconOnly={!showNames} />
        </div>
        <MainNav
          id={MENU_ID}
          showNames={showNames}
          onToggleNames={toggleNames}
          onNavigate={() => setMenuOpen(false)}
        />
      </aside>

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
