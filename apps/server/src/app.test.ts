import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import { openTestDatabase } from './test-support.ts';

describe('GET /api/health', () => {
  it('reports that the server and database are up', async () => {
    const { db } = openTestDatabase();

    const response = await createApp({ db }).request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('fails when the database is unavailable', async () => {
    const { db } = openTestDatabase();
    db.close();
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await createApp({ db }).request('/api/health');

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: 'internal_error' } });
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const { db } = openTestDatabase();

    const response = await createApp({ db }).request('/api/unknown');

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'not_found' } });
  });
});
