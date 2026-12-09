import {
  ArrowLeftRight,
  FileUp,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  PlugZap,
  Settings,
  Tags,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import type { Messages } from '../i18n/locales/pt-BR.ts';

interface NavItem {
  to: string;
  label: `nav.${keyof Messages['nav']}`;
  icon: LucideIcon;
}

const PAGES: NavItem[] = [
  { to: '/', label: 'nav.overview', icon: LayoutDashboard },
  { to: '/transactions', label: 'nav.transactions', icon: ArrowLeftRight },
  { to: '/import', label: 'nav.import', icon: FileUp },
  { to: '/connections', label: 'nav.connections', icon: PlugZap },
  { to: '/accounts', label: 'nav.accounts', icon: Landmark },
  { to: '/categories', label: 'nav.categories', icon: Tags },
];
const FOOTER: NavItem[] = [{ to: '/settings', label: 'nav.settings', icon: Settings }];

interface MainNavProps {
  id: string;
  /** Called after a link is chosen, so the phone menu can close. */
  onNavigate: () => void;
}

export function MainNav({ id, onNavigate }: MainNavProps) {
  const { t } = useTranslation();

  function links(items: NavItem[]) {
    return items.map(({ to, label, icon: Icon }) => (
      <li key={to}>
        <NavLink
          to={to}
          end={to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-md px-3 py-2 font-medium text-sm transition-colors ${
              isActive
                ? 'bg-white text-accent-700 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-accent-300 dark:ring-zinc-700'
                : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100'
            }`
          }
        >
          <Icon aria-hidden className="size-4 shrink-0" />
          {t(label)}
        </NavLink>
      </li>
    ));
  }

  return (
    <nav id={id} aria-label={t('layout.mainMenu')} className="flex flex-1 flex-col gap-1 p-3">
      <ul className="flex flex-col gap-1">{links(PAGES)}</ul>
      <ul className="mt-auto flex flex-col gap-1 md:pt-4">{links(FOOTER)}</ul>
    </nav>
  );
}
