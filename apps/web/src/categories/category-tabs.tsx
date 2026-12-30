import { Tags, WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

const TABS = [
  { to: '/settings/categories', label: 'categories.tabs.categories', icon: Tags },
  { to: '/settings/categories/rules', label: 'categories.tabs.rules', icon: WandSparkles },
] as const;

/** Switches between the categories and the rules that choose them. */
export function CategoryTabs() {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t('settings.sections.categories.title')}
      className="inline-flex gap-0.5 rounded-full border border-line bg-sunk p-0.75"
    >
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ink ${isActive ? 'bg-page font-medium shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`
          }
        >
          <Icon aria-hidden className="size-3.5" />
          {t(label)}
        </NavLink>
      ))}
    </nav>
  );
}
