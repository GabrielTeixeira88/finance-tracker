import type { LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router';

interface LinkTabsProps {
  /** Names the group for screen readers. */
  label: string;
  tabs: { to: string; label: string; icon: LucideIcon }[];
}

/** Switches between pages that belong together. */
export function LinkTabs({ label, tabs }: LinkTabsProps) {
  return (
    <nav
      aria-label={label}
      className="inline-flex gap-0.5 rounded-full border border-line bg-sunk p-0.75"
    >
      {tabs.map(({ to, label: name, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ink ${isActive ? 'bg-page font-medium shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`
          }
        >
          <Icon aria-hidden className="size-3.5" />
          {name}
        </NavLink>
      ))}
    </nav>
  );
}
