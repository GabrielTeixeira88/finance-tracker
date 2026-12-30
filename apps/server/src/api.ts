import type { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { accountRoutes } from './accounts/routes.ts';
import { type BackupStore, backupRoutes } from './backup/routes.ts';
import { budgetRoutes } from './budgets/routes.ts';
import { cardRoutes } from './cards/routes.ts';
import { categoryRoutes } from './categories/routes.ts';
import { categoryRuleRoutes } from './category-rules/routes.ts';
import { handleError } from './errors.ts';
import { fixedBillRoutes } from './fixed-bills/routes.ts';
import { importRoutes } from './imports/routes.ts';
import { activityRoutes, assetRoutes, portfolioRoutes } from './investments/routes.ts';
import type { PluggyClient } from './pluggy/client.ts';
import { pluggyRoutes } from './pluggy/routes.ts';
import { reportRoutes } from './reports/routes.ts';
import { balanceRoutes, transactionRoutes } from './transactions/routes.ts';
import { transferRoutes } from './transfers/routes.ts';

export interface ApiDependencies {
  db: DatabaseSync;
  /** Talks to Pluggy, when its credentials are set. */
  pluggy?: PluggyClient | null;
  /** Lists and makes backups. Without it, the backups endpoints answer 503. */
  backups?: BackupStore | null;
}

/**
 * The API's routes, to mount at /api. Nothing here needs Node's own modules, apart from types,
 * so the online demo runs the same API in the browser.
 */
export function createApi({ db, pluggy = null, backups = null }: ApiDependencies) {
  const api = new Hono()
    .get('/health', (c) => {
      db.prepare('SELECT 1').get();
      return c.json({ status: 'ok' });
    })
    .route('/accounts', accountRoutes(db))
    .route('/cards', cardRoutes(db))
    .route('/categories', categoryRoutes(db))
    .route('/category-rules', categoryRuleRoutes(db))
    .route('/budgets', budgetRoutes(db))
    .route('/fixed-bills', fixedBillRoutes(db))
    .route('/transactions', transactionRoutes(db))
    .route('/assets', assetRoutes(db))
    .route('/activities', activityRoutes(db))
    .route('/portfolio', portfolioRoutes(db))
    .route('/transfers', transferRoutes(db))
    .route('/balances', balanceRoutes(db))
    .route('/reports', reportRoutes(db))
    .route('/imports', importRoutes(db))
    .route('/pluggy', pluggyRoutes(db, pluggy))
    .route('/backups', backupRoutes(backups));
  // Errors answer the same JSON wherever the API is mounted.
  api.onError(handleError);
  return api;
}
