import { homedir } from 'node:os';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openAppDatabase } from './db/setup.ts';

const config = loadConfig(process.env, {
  platform: process.platform,
  homedir: homedir(),
  cwd: process.cwd(),
});

const { db, schemaVersion } = openAppDatabase(config.dataDir);
console.log(`Data folder: ${config.dataDir} (schema version ${schemaVersion})`);

serve({ fetch: createApp({ db }).fetch, hostname: config.host, port: config.port }, (info) => {
  console.log(`API listening on http://${config.host}:${info.port}`);
});

// Queries are synchronous, so none can be half-done when a signal arrives.
function shutDown() {
  db.close();
  process.exit(0);
}
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
