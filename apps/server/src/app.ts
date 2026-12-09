import type { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { accountRoutes } from './accounts/routes.ts';
import { categoryRoutes } from './categories/routes.ts';
import { handleError, handleNotFound } from './errors.ts';
import { importRoutes } from './imports/routes.ts';
import { LOOPBACK_NAMES, refuseOtherSites } from './other-sites.ts';
import type { PluggyClient } from './pluggy/client.ts';
import { pluggyRoutes } from './pluggy/routes.ts';
import { reportRoutes } from './reports/routes.ts';
import { balanceRoutes, transactionRoutes } from './transactions/routes.ts';
import { transferRoutes } from './transfers/routes.ts';

export interface AppDependencies {
  db: DatabaseSync;
  /** Talks to Pluggy, when its credentials are set. */
  pluggy?: PluggyClient | null;
  /** The host names requests may use, or null for any. The loopback names by default. */
  hostNames?: readonly string[] | null;
}

export function createApp({ db, pluggy = null, hostNames = LOOPBACK_NAMES }: AppDependencies) {
  const app = new Hono()
    .basePath('/api')
    .use(refuseOtherSites(hostNames))
    .get('/health', (c) => {
      db.prepare('SELECT 1').get();
      return c.json({ status: 'ok' });
    })
    .route('/accounts', accountRoutes(db))
    .route('/categories', categoryRoutes(db))
    .route('/transactions', transactionRoutes(db))
    .route('/transfers', transferRoutes(db))
    .route('/balances', balanceRoutes(db))
    .route('/reports', reportRoutes(db))
    .route('/imports', importRoutes(db))
    .route('/pluggy', pluggyRoutes(db, pluggy));
  app.onError(handleError);
  app.notFound(handleNotFound);
  return app;
}

/** Route types for a typed client in the web app. */
export type App = ReturnType<typeof createApp>;
