import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type MiddlewareHandler } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { handleNotFound } from './errors.ts';

/** Where `pnpm build` puts the web app. */
const BUILT_WEB_DIR = join(import.meta.dirname, '..', '..', 'web', 'dist');

/** The folder of the built web app, or null when it has not been built. */
export function findBuiltWebApp(dir = BUILT_WEB_DIR): string | null {
  return existsSync(join(dir, 'index.html')) ? dir : null;
}

/** Tells the browser how long it may keep a file it was given. */
function cacheFor(value: string): MiddlewareHandler {
  return async (c, next) => {
    await next();
    if (c.res.status === 200) c.res.headers.set('Cache-Control', value);
  };
}

/**
 * Limits what the app's pages may do in the browser: only this server's own scripts, styles and
 * requests, and no framing by other sites.
 */
export const pageHeaders = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    imgSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"],
    baseUri: ["'none'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  },
  xFrameOptions: 'DENY',
  // Only meaningful over HTTPS, and the app is served over plain HTTP on this computer.
  strictTransportSecurity: false,
});

/**
 * Serves the web app built into `dir`. A missing build file answers 404; any other path gets
 * index.html, so the app's router can show the page (decision 9).
 */
export function webAppRoutes(dir: string) {
  return (
    new Hono()
      // Vite names these files after their contents, so a new build never reuses a name.
      .use('/assets/*', cacheFor('public, max-age=31536000, immutable'))
      .get('/assets/*', serveStatic({ root: dir }))
      .get('/assets/*', handleNotFound)
      // Everything else, index.html above all, is checked again to pick up a new build.
      .use('*', cacheFor('no-cache'))
      .get('*', serveStatic({ root: dir }))
      .get('*', serveStatic({ root: dir, path: 'index.html' }))
  );
}
