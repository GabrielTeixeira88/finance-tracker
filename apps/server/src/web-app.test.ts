import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { makeTempDir, openMigratedTestDatabase } from './test-support.ts';
import { findBuiltWebApp } from './web-app.ts';

const PAGE = '<!doctype html><title>Finance Tracker</title><div id="root"></div>';
const SCRIPT = 'console.log("app")';

/** A built app with its page and one script, next to a file the server must not hand out. */
function servedApp() {
  const parent = makeTempDir();
  const webDir = join(parent, 'dist');
  mkdirSync(join(webDir, 'assets'), { recursive: true });
  writeFileSync(join(webDir, 'index.html'), PAGE);
  writeFileSync(join(webDir, 'assets', 'index-abc123.js'), SCRIPT);
  writeFileSync(join(parent, 'secret.txt'), 'not for the browser');
  return createApp({ db: openMigratedTestDatabase().db, webDir });
}

describe('serving the built web app', () => {
  it.each(['/', '/transactions', '/settings/extra'])('answers %s with the page', async (path) => {
    const response = await servedApp().request(path);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toBe(PAGE);
  });

  it('serves build files to keep, since their names change with their contents', async () => {
    const response = await servedApp().request('/assets/index-abc123.js');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('javascript');
    expect(response.headers.get('cache-control')).toContain('immutable');
    expect(await response.text()).toBe(SCRIPT);
  });

  it('answers 404 for a build file that is not there, rather than the page', async () => {
    const response = await servedApp().request('/assets/index-old.js');

    expect(response.status).toBe(404);
  });

  it('keeps the API: its paths answer JSON, unknown ones too', async () => {
    const app = servedApp();

    expect(await (await app.request('/api/accounts')).json()).toEqual([]);
    const unknown = await app.request('/api/unknown');
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it.each(['/..%2fsecret.txt', '/%2e%2e/secret.txt', '/assets/..%5c..%5csecret.txt'])(
    'never hands out files outside the build, asked for %s',
    async (path) => {
      const response = await servedApp().request(path);

      expect(await response.text()).not.toContain('not for the browser');
    },
  );

  it('tells the browser to run only its own code and never inside another site', async () => {
    const response = await servedApp().request('/');

    const policy = response.headers.get('content-security-policy');
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('serves only the API when there is no built app', async () => {
    const app = createApp({ db: openMigratedTestDatabase().db });

    const response = await app.request('/');

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'not_found' } });
  });
});

describe('findBuiltWebApp', () => {
  it('finds a folder with a built page, and nothing before a build', () => {
    const dir = makeTempDir();
    expect(findBuiltWebApp(dir)).toBeNull();

    writeFileSync(join(dir, 'index.html'), PAGE);

    expect(findBuiltWebApp(dir)).toBe(dir);
  });
});
