import type { MiddlewareHandler } from 'hono';
import { AppError } from './errors.ts';

/** The names a browser on this computer uses for a server listening on loopback. */
export const LOOPBACK_NAMES: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

/** Methods that only read, which a page on another site cannot use to change anything. */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * The host names the server answers to while listening on `host`: the loopback names when it
 * listens on loopback, or null, meaning any name, when it listens on another address.
 */
export function allowedHostNames(host: string): readonly string[] | null {
  const name = host.includes(':') ? `[${host}]` : host;
  const loopback = LOOPBACK_NAMES.includes(name) || /^127(\.\d{1,3}){3}$/.test(name);
  if (!loopback) return null;
  return LOOPBACK_NAMES.includes(name) ? LOOPBACK_NAMES : [...LOOPBACK_NAMES, name];
}

/**
 * Keeps pages on other sites from using the API through the person's browser.
 *
 * - A request must name one of `hostNames`, unless that is null. Otherwise a site could point
 *   its own name at 127.0.0.1 (DNS rebinding) and read the answers as its own.
 * - A request that changes something must not come from another origin. Browsers send some
 *   cross-site POSTs without asking the server first, and they always say where these come
 *   from in the `Origin` header.
 */
export function refuseOtherSites(hostNames: readonly string[] | null): MiddlewareHandler {
  return async (c, next) => {
    const url = new URL(c.req.url);
    if (hostNames && !hostNames.includes(url.hostname)) {
      throw new AppError(403, 'unknown_host', 'The server does not answer to that host name');
    }
    const origin = c.req.header('origin');
    if (!READ_METHODS.has(c.req.method) && origin !== undefined && origin !== url.origin) {
      throw new AppError(403, 'other_site', 'Changes from other sites are refused');
    }
    await next();
  };
}
