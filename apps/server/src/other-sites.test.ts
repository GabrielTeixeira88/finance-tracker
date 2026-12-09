import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { allowedHostNames } from './other-sites.ts';
import { openMigratedTestDatabase, openTestDatabase } from './test-support.ts';

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

describe('allowedHostNames', () => {
  it.each(['127.0.0.1', 'localhost', '::1'])('allows the loopback names on %s', (host) => {
    expect(allowedHostNames(host)).toEqual(LOOPBACK);
  });

  it('adds another loopback address the server listens on', () => {
    expect(allowedHostNames('127.0.0.2')).toEqual([...LOOPBACK, '127.0.0.2']);
  });

  it.each(['0.0.0.0', '::', '192.168.0.10', 'finance.example'])(
    'allows any name on %s, which is not loopback',
    (host) => {
      expect(allowedHostNames(host)).toBeNull();
    },
  );
});

describe('requests from other sites', () => {
  it('answers on the loopback names', async () => {
    const app = createApp({ db: openTestDatabase().db });

    for (const name of LOOPBACK) {
      const response = await app.request(`http://${name}:8787/api/health`);
      expect(response.status).toBe(200);
    }
  });

  it('refuses another host name, which could point at this computer', async () => {
    const app = createApp({ db: openTestDatabase().db });

    const response = await app.request('http://rebound.example:8787/api/accounts');

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'unknown_host' } });
  });

  it('answers any host name when told to', async () => {
    const app = createApp({ db: openTestDatabase().db, hostNames: null });

    const response = await app.request('http://192.168.0.10:8787/api/health');

    expect(response.status).toBe(200);
  });

  it.each(['http://elsewhere.example', 'http://127.0.0.1:9999', 'null'])(
    'refuses a change from %s, saving nothing',
    async (origin) => {
      const { db } = openMigratedTestDatabase();
      const app = createApp({ db });

      const response = await app.request('http://127.0.0.1:8787/api/accounts', {
        method: 'POST',
        // A page can send plain text without asking first, so the type proves nothing.
        headers: { 'content-type': 'text/plain', origin },
        body: JSON.stringify({ name: 'Nubank', type: 'checking' }),
      });

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'other_site' } });
      expect(db.prepare('SELECT count(*) AS n FROM account').get()).toEqual({ n: 0n });
    },
  );

  it('accepts changes from its own pages and from tools that send no origin', async () => {
    const app = createApp({ db: openMigratedTestDatabase().db });
    const send = (name: string, headers: Record<string, string>) =>
      app.request('http://127.0.0.1:8787/api/accounts', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ name, type: 'checking' }),
      });

    expect((await send('Nubank', { origin: 'http://127.0.0.1:8787' })).status).toBe(201);
    expect((await send('Carteira', {})).status).toBe(201);
  });

  it('lets other sites send reads, whose answers their browser keeps from them', async () => {
    const app = createApp({ db: openMigratedTestDatabase().db });

    const response = await app.request('http://127.0.0.1:8787/api/accounts', {
      headers: { origin: 'http://elsewhere.example' },
    });

    expect(response.status).toBe(200);
  });
});
