import type { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';

export interface AppDependencies {
  db: DatabaseSync;
}

export function createApp({ db }: AppDependencies) {
  return new Hono().basePath('/api').get('/health', (c) => {
    db.prepare('SELECT 1').get();
    return c.json({ status: 'ok' });
  });
}

/** Route types for a typed client in the web app. */
export type App = ReturnType<typeof createApp>;
