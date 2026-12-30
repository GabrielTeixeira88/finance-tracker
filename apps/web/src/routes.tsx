import { Navigate, type RouteObject } from 'react-router';
import { AccountsPage } from './accounts/accounts-page.tsx';
import { BudgetPage } from './budget/budget-page.tsx';
import { EditBudgetPage } from './budget/edit-budget-page.tsx';
import { BillPage } from './cards/bill-page.tsx';
import { CategoriesPage } from './categories/categories-page.tsx';
import { RulesPage } from './category-rules/rules-page.tsx';
import { ConnectionsPage } from './connections/connections-page.tsx';
import { ImportPage } from './imports/import-page.tsx';
import { AppLayout } from './layout/app-layout.tsx';
import { NarrowPage } from './layout/narrow-page.tsx';
import { NotFoundPage } from './layout/not-found-page.tsx';
import { OverviewPage } from './overview/overview-page.tsx';
import { ActivitiesPage } from './portfolio/activities-page.tsx';
import { PortfolioPage } from './portfolio/portfolio-page.tsx';
import { BackupsPage } from './settings/backups-page.tsx';
import { PreferencesPage } from './settings/preferences-page.tsx';
import { SettingsLayout } from './settings/settings-layout.tsx';
import { TransactionsPage } from './transactions/transactions-page.tsx';

/** Every page of the app. Paths stay in English; the menu shows translated names. */
export const routes: RouteObject[] = [
  {
    path: '/',
    Component: AppLayout,
    children: [
      { index: true, Component: OverviewPage },
      { path: 'budget', Component: BudgetPage },
      { path: 'budget/edit', Component: EditBudgetPage },
      { path: 'portfolio', Component: PortfolioPage },
      { path: 'transactions', Component: TransactionsPage },
      { path: 'transactions/bill', Component: BillPage },
      { path: 'transactions/investments', Component: ActivitiesPage },
      { path: 'import', Component: ImportPage },
      {
        path: 'settings',
        Component: SettingsLayout,
        children: [
          { index: true, Component: PreferencesPage },
          { path: 'accounts', Component: AccountsPage },
          { path: 'categories', Component: CategoriesPage },
          { path: 'categories/rules', Component: RulesPage },
          { path: 'connections', Component: ConnectionsPage },
          { path: 'backups', Component: BackupsPage },
        ],
      },
      // Where these pages were before they moved into the settings.
      { path: 'accounts', element: <Navigate to="/settings/accounts" replace /> },
      { path: 'categories', element: <Navigate to="/settings/categories" replace /> },
      { path: 'connections', element: <Navigate to="/settings/connections" replace /> },
      {
        Component: NarrowPage,
        children: [{ path: '*', Component: NotFoundPage }],
      },
    ],
  },
];
