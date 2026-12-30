import {
  type LucideIcon,
  Moon,
  PanelLeft,
  PanelLeftOpen,
  ScrollText,
  Settings,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';
import type { Messages } from '../i18n/locales/pt-BR.ts';
import { setTheme, useTheme } from '../theme.ts';

interface NavItem {
  to: string;
  label: `nav.${keyof Messages['nav']}`;
  icon: LucideIcon;
  /** The start of the addresses of pages opened from this one, which keep it selected. */
  parentOf?: string;
}

const PAGES: NavItem[] = [
  { to: '/', label: 'nav.overview', icon: TrendingUp, parentOf: '/budget' },
  { to: '/portfolio', label: 'nav.portfolio', icon: Wallet },
  { to: '/transactions', label: 'nav.transactions', icon: ScrollText },
];
const FOOTER: NavItem[] = [{ to: '/settings', label: 'nav.settings', icon: Settings }];

const ITEM =
  'group relative flex h-10 items-center gap-3 whitespace-nowrap rounded-[10px] px-2.5 text-[13px] transition-colors';
const IDLE = 'text-muted hover:bg-line/70 hover:text-ink';

/**
 * A page's name beside its icon when the wide-screen menu is folded. Screen readers
 * already have the name from the link's text, so this copy is hidden from them.
 */
function Tooltip({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-20 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-page text-xs shadow-md md:group-hover:block md:group-focus-visible:block"
    >
      {text}
    </span>
  );
}

interface MenuButtonProps {
  icon: LucideIcon;
  label: string;
  /** What pressing it does, for screen readers, when the label alone does not say it. */
  action?: string;
  folded: boolean;
  onClick: () => void;
}

/** A button that looks like the menu's links. */
function MenuButton({ icon: Icon, label, action, folded, onClick }: MenuButtonProps) {
  return (
    <button
      type="button"
      aria-label={action}
      onClick={onClick}
      className={`${ITEM} ${IDLE} w-full text-left`}
    >
      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
      <span className={folded ? 'md:sr-only' : ''}>{label}</span>
      {folded ? <Tooltip text={label} /> : null}
    </button>
  );
}

interface MainNavProps {
  id: string;
  /** Whether wide screens show icons only, without the page names. */
  folded: boolean;
  onToggleFolded: () => void;
  /** Called after a link is chosen, so the phone menu can close. */
  onNavigate: () => void;
}

export function MainNav({ id, folded, onToggleFolded, onNavigate }: MainNavProps) {
  const { t } = useTranslation();
  const { dark } = useTheme();
  const { pathname } = useLocation();
  // On phones the menu always shows names; it folds only from medium screens up.
  const name = folded ? 'md:sr-only' : '';

  function links(items: NavItem[]) {
    return items.map(({ to, label, icon: Icon, parentOf }) => (
      <li key={to}>
        <NavLink
          to={to}
          end={to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            `${ITEM} ${isActive || (parentOf && pathname.startsWith(parentOf)) ? 'bg-line text-ink' : IDLE}`
          }
        >
          <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
          <span className={name}>{t(label)}</span>
          {folded ? <Tooltip text={t(label)} /> : null}
        </NavLink>
      </li>
    ));
  }

  return (
    <nav id={id} aria-label={t('layout.mainMenu')} className="flex flex-1 flex-col gap-1 p-3">
      <ul className="flex flex-col gap-1">{links(PAGES)}</ul>
      <ul className="mt-auto flex flex-col gap-1 md:pt-4">
        <li>
          <MenuButton
            icon={dark ? Sun : Moon}
            label={t(dark ? 'layout.lightMode' : 'layout.darkMode')}
            action={t(dark ? 'layout.useLightMode' : 'layout.useDarkMode')}
            folded={folded}
            onClick={() => setTheme(dark ? 'light' : 'dark')}
          />
        </li>
        {links(FOOTER)}
        <li className="hidden border-line border-t pt-2 md:mt-1 md:block">
          <MenuButton
            icon={folded ? PanelLeftOpen : PanelLeft}
            label={t(folded ? 'layout.unfoldMenu' : 'layout.foldMenu')}
            folded={folded}
            onClick={onToggleFolded}
          />
        </li>
      </ul>
    </nav>
  );
}
