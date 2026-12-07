import { Hono } from 'hono';

export function createApp() {
  return new Hono().basePath('/api').get('/health', (c) => c.json({ status: 'ok' }));
}

/** Route types for a typed client in the web app. */
export type App = ReturnType<typeof createApp>;
