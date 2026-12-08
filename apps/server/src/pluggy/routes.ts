import type { PluggyStatus } from '@finance-tracker/core';
import { Hono } from 'hono';
import type { PluggyClient } from './client.ts';

/** Sync with Pluggy. With no client, the server has no credentials and says so. */
export function pluggyRoutes(pluggy: PluggyClient | null) {
  return new Hono().get('/status', (c) => c.json<PluggyStatus>({ configured: pluggy !== null }));
}
