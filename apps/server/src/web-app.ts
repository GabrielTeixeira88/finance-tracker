import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type MiddlewareHandler } from 'hono';
import { handleNotFound } from './errors.ts';

/** Tells the browser how long it may keep a file it was given. */
function cacheFor(value: string): MiddlewareHandler {
  return async (c, next) => {
    await next();
    if (c.res.status === 200) c.res.headers.set('Cache-Control', value);
  };
}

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
