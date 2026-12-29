import type { DatabaseSync } from 'node:sqlite';
import { createApi } from '@finance-tracker/server/api';
import { addFunctions } from '@finance-tracker/server/functions';
import { migrate, parseMigrations } from '@finance-tracker/server/migrate';
import { createApi as createClient, type Send } from '@finance-tracker/web/api-client';
import { Hono } from 'hono';
import { seedDemo } from './seed.ts';
import { openWasmDatabase } from './sqlite.ts';

/** The server's migrations, bundled as text, since the browser has no folder to read. */
const MIGRATION_FILES = import.meta.glob<string>('../../server/src/db/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const MIGRATIONS = parseMigrations(
  Object.entries(MIGRATION_FILES).map(([path, sql]) => ({
    fileName: path.slice(path.lastIndexOf('/') + 1),
    sql,
  })),
);

/**
 * The server's real API, running in this browser tab on an in-memory database filled with
 * invented data up to `today`. It answers the web app's requests in place of the network, and
 * every change stays in the tab until it is closed or reloaded.
 */
export async function startDemoApi(today: string): Promise<Send> {
  // WasmDatabase has every part of DatabaseSync that migrations and the API use.
  const db = (await openWasmDatabase()) as unknown as DatabaseSync;
  addFunctions(db);
  migrate(db, MIGRATIONS);
  const app = new Hono().route('/api', createApi({ db }));
  const send: Send = async (path, init) => app.request(path, init);
  await seedDemo(createClient(send), today);
  return send;
}
