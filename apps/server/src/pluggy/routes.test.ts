import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { openMigratedTestDatabase } from '../test-support.ts';
import { createPluggyClient } from './client.ts';

describe('GET /api/pluggy/status', () => {
  it('says whether Pluggy is set up, and nothing else', async () => {
    const { db } = openMigratedTestDatabase();
    const credentials = { clientId: 'fake-client-id', clientSecret: 'fake-client-secret' };
    const withPluggy = createApp({ db, pluggy: createPluggyClient(credentials) });
    const without = createApp({ db });

    const answer = await withPluggy.request('/api/pluggy/status');
    const text = await answer.text();
    expect(JSON.parse(text)).toEqual({ configured: true });
    expect(text).not.toContain('fake-client');

    expect(await (await without.request('/api/pluggy/status')).json()).toEqual({
      configured: false,
    });
  });
});
