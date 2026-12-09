import { homedir } from 'node:os';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { keepDailyBackups } from './backup/backups.ts';
import { loadConfig } from './config.ts';
import { openAppDatabase } from './db/setup.ts';
import { createPluggyClient } from './pluggy/client.ts';
import { findBuiltWebApp } from './web-app.ts';

const config = loadConfig(process.env, {
  platform: process.platform,
  homedir: homedir(),
  cwd: process.cwd(),
});

const { db, schemaVersion, backup } = openAppDatabase(config.dataDir);
console.log(`Data folder: ${config.dataDir} (schema version ${schemaVersion})`);
if (backup) console.log(`Backup before updating the database: ${backup.fileName}`);
keepDailyBackups(db, config.dataDir);

const pluggy = config.pluggy ? createPluggyClient(config.pluggy) : null;
console.log(`Pluggy sync: ${pluggy ? 'on' : 'off (no credentials)'}`);

const webDir = config.serveWebApp ? findBuiltWebApp() : null;
if (config.serveWebApp && !webDir) {
  console.log('Web app: not built, so only the API is served. `pnpm start` builds it first.');
}

const app = createApp({
  db,
  pluggy,
  hostNames: config.hostNames,
  webDir,
  dataDir: config.dataDir,
});
serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  const url = `http://${config.host.includes(':') ? `[${config.host}]` : config.host}:${info.port}`;
  console.log(webDir ? `Finance Tracker is running: open ${url}` : `API listening on ${url}/api`);
});

// Queries are synchronous, so none can be half-done when a signal arrives.
function shutDown() {
  db.close();
  process.exit(0);
}
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
