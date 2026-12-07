import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

describe('GET /api/health', () => {
  it('reports that the server is up', async () => {
    const response = await createApp().request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('returns 404 for unknown routes', async () => {
    const response = await createApp().request('/api/unknown');

    expect(response.status).toBe(404);
  });
});
