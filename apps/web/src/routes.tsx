import type { RouteObject } from 'react-router';
import { AccountsPage } from './accounts/accounts-page.tsx';
import { CategoriesPage } from './categories/categories-page.tsx';
import { ConnectionsPage } from './connections/connections-page.tsx';
import { ImportPage } from './imports/import-page.tsx';
import { AppLayout } from './layout/app-layout.tsx';
import { NarrowPage } from './layout/narrow-page.tsx';
import { NotFoundPage } from './layout/not-found-page.tsx';
import { OverviewPage } from './overview/overview-page.tsx';
import { SettingsPage } from './settings/settings-page.tsx';
import { TransactionsPage } from './transactions/transactions-page.tsx';

/** Every page of the app. Paths stay in English; the menu shows translated names. */
export const routes: RouteObject[] = [
  {
    path: '/',
    Component: AppLayout,
    children: [
      {
        Component: NarrowPage,
        children: [
          { index: true, Component: OverviewPage },
          { path: 'transactions', Component: TransactionsPage },
          { path: 'import', Component: ImportPage },
          { path: 'connections', Component: ConnectionsPage },
          { path: 'accounts', Component: AccountsPage },
          { path: 'categories', Component: CategoriesPage },
          { path: 'settings', Component: SettingsPage },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
];
