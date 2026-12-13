import { Menu, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { APP_NAME } from '../components/page-header.tsx';
import { MainNav } from './main-nav.tsx';

const MENU_ID = 'main-menu';

function AppName() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold">
      <Wallet aria-hidden className="size-5 text-accent-600 dark:text-accent-400" />
      {APP_NAME}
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
        className={`${menuOpen ? 'flex' : 'hidden'} flex-col border-paper-200 border-b bg-paper-50 md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:border-r md:border-b-0 dark:border-paper-800 dark:bg-paper-900/50`}
      >
        <div className="hidden h-14 items-center px-6 md:flex">
          <AppName />
        </div>
        <MainNav id={MENU_ID} onNavigate={() => setMenuOpen(false)} />
      </aside>

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
