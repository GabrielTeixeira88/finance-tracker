import type { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { handleError, handleNotFound } from './errors.ts';

export interface AppDependencies {
  db: DatabaseSync;
}

export function createApp({ db }: AppDependencies) {
  const app = new Hono().basePath('/api').get('/health', (c) => {
    db.prepare('SELECT 1').get();
    return c.json({ status: 'ok' });
  });
  app.onError(handleError);
  app.notFound(handleNotFound);
  return app;
}

/** Route types for a typed client in the web app. */
export type App = ReturnType<typeof createApp>;
