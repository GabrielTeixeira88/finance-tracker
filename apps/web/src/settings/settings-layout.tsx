import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router';

const SECTIONS = [
  { to: '/settings', key: 'preferences' },
  { to: '/settings/accounts', key: 'accounts' },
  { to: '/settings/categories', key: 'categories' },
  { to: '/settings/connections', key: 'connections' },
  { to: '/settings/backups', key: 'backups' },
] as const;

/** Settings: its sections on the left, and the one that is open beside them. */
export function SettingsLayout() {
  const { t } = useTranslation();

  return (
    <div className="grid max-w-[1320px] gap-x-8 gap-y-6 px-4 pt-4.5 pb-12 md:px-7 lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[264px_minmax(0,1fr)]">
      <nav
        aria-label={t('settings.title')}
        className="lg:sticky lg:top-[calc(var(--app-top-offset)+1.125rem)] lg:self-start"
      >
        <p aria-hidden className="mx-2 mt-0.5 mb-3.5 font-semibold text-[15px] max-lg:hidden">
          {t('settings.title')}
        </p>
        <ul className="flex flex-wrap gap-0.5 lg:flex-col">
          {SECTIONS.map(({ to, key }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/settings'}
                className={({ isActive }) =>
                  `block rounded-[10px] px-2.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-ink ${isActive ? 'bg-line' : 'hover:bg-line/60'}`
                }
              >
                <span className="block font-medium text-[13px]">
                  {t(`settings.sections.${key}.title`)}
                </span>
                <span aria-hidden className="block text-[11px] text-muted max-lg:hidden">
                  {t(`settings.sections.${key}.detail`)}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
