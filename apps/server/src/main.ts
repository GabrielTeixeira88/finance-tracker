import { homedir } from 'node:os';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const { host, port } = loadConfig(process.env, {
  platform: process.platform,
  homedir: homedir(),
  cwd: process.cwd(),
});

serve({ fetch: createApp().fetch, hostname: host, port }, (info) => {
  console.log(`API listening on http://${host}:${info.port}`);
});
