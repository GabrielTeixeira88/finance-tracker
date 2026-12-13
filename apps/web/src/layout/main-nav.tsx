import {
  ArrowLeftRight,
  FileUp,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  PanelLeft,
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

const ITEM =
  'group relative flex items-center gap-3 rounded-lg px-3 py-2 font-medium text-sm transition-colors';
const IDLE =
  'text-paper-600 hover:bg-paper-200/70 hover:text-paper-900 dark:text-paper-400 dark:hover:bg-paper-800/60 dark:hover:text-paper-100';

/**
 * A page's name beside its icon when the wide-screen menu shows icons only. Screen readers
 * already have the name from the link's text, so this copy is hidden from them.
 */
function Tooltip({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-20 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-paper-900 px-2 py-1 text-paper-50 text-xs shadow-md md:group-hover:block md:group-focus-visible:block dark:bg-paper-100 dark:text-paper-950"
    >
      {text}
    </span>
  );
}

interface MainNavProps {
  id: string;
  /** Whether wide screens show page names next to the icons, or icons only. */
  showNames: boolean;
  onToggleNames: () => void;
  /** Called after a link is chosen, so the phone menu can close. */
  onNavigate: () => void;
}

export function MainNav({ id, showNames, onToggleNames, onNavigate }: MainNavProps) {
  const { t } = useTranslation();
  // On phones the menu always shows names; the choice applies from medium screens up.
  const name = showNames ? '' : 'md:sr-only';
  const iconOnly = showNames ? '' : 'md:size-10 md:justify-center md:px-0';

  function links(items: NavItem[]) {
    return items.map(({ to, label, icon: Icon }) => (
      <li key={to}>
        <NavLink
          to={to}
          end={to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            `${ITEM} ${iconOnly} ${
              isActive
                ? 'bg-paper-300/70 text-paper-950 dark:bg-paper-800 dark:text-paper-50'
                : IDLE
            }`
          }
        >
          <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
          <span className={name}>{t(label)}</span>
          {showNames ? null : <Tooltip text={t(label)} />}
        </NavLink>
      </li>
    ));
  }

  return (
    <nav
      id={id}
      aria-label={t('layout.mainMenu')}
      className={`flex flex-1 flex-col gap-1 p-3 ${showNames ? '' : 'md:items-center'}`}
    >
      <ul className="flex flex-col gap-1">{links(PAGES)}</ul>
      <ul className="mt-auto flex flex-col gap-1 md:pt-4">
        {links(FOOTER)}
        <li className="hidden md:block">
          <button
            type="button"
            aria-pressed={showNames}
            onClick={onToggleNames}
            className={`${ITEM} ${iconOnly} ${IDLE} w-full text-left`}
          >
            <PanelLeft aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
            <span className={name}>{t('layout.showNames')}</span>
            {showNames ? null : <Tooltip text={t('layout.showNames')} />}
          </button>
        </li>
      </ul>
    </nav>
  );
}
