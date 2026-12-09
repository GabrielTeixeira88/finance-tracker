import type { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { createApi } from './api.ts';
import { backupStore } from './backup/backups.ts';
import { handleError, handleNotFound } from './errors.ts';
import { LOOPBACK_NAMES, refuseOtherSites } from './other-sites.ts';
import type { PluggyClient } from './pluggy/client.ts';
import { pageHeaders, webAppRoutes } from './web-app.ts';

export interface AppDependencies {
  db: DatabaseSync;
  /** Talks to Pluggy, when its credentials are set. */
  pluggy?: PluggyClient | null;
  /** The host names requests may use, or null for any. The loopback names by default. */
  hostNames?: readonly string[] | null;
  /** The folder of the built web app, to serve it too. Only the API without it. */
  webDir?: string | null;
  /** The data folder, whose backups folder holds the backups. No backups without it. */
  dataDir?: string | null;
}

export function createApp({
  db,
  pluggy = null,
  hostNames = LOOPBACK_NAMES,
  webDir = null,
  dataDir = null,
}: AppDependencies) {
  const backups = dataDir === null ? null : backupStore(db, dataDir);
  const api = createApi({ db, pluggy, backups });
  const app = new Hono()
    .use(refuseOtherSites(hostNames))
    .use(pageHeaders)
    .route('/api', api)
    // An unknown API path answers JSON, never the web app's page.
    .all('/api/*', handleNotFound);
  if (webDir) app.route('/', webAppRoutes(webDir));
  app.onError(handleError);
  app.notFound(handleNotFound);
  return app;
}

/** Route types for a typed client in the web app. */
export type App = ReturnType<typeof createApp>;
