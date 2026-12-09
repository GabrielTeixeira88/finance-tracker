import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Backup, BackupList } from '@finance-tracker/core';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { makeTempDir, openMigratedTestDatabase } from '../test-support.ts';

function setUp(dataDir: string | null = makeTempDir()) {
  return { app: createApp({ db: openMigratedTestDatabase().db, dataDir }), dataDir };
}

describe('/api/backups', () => {
  it('lists no backups at first, with the folder that will hold them', async () => {
    const { app, dataDir } = setUp();

    const response = await app.request('/api/backups');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ folder: join(dataDir ?? '', 'backups'), backups: [] });
  });

  it('makes a backup on request, then lists it', async () => {
    const { app } = setUp();

    const created = await app.request('/api/backups', { method: 'POST' });

    expect(created.status).toBe(201);
    const backup = (await created.json()) as Backup;
    expect(backup).toMatchObject({ kind: 'manual', size: expect.any(Number) });
    expect(backup.fileName).toMatch(/^finance-tracker-.*-manual\.db$/);
    const list = (await (await app.request('/api/backups')).json()) as BackupList;
    expect(list.backups).toEqual([backup]);
  });

  it('answers 500 when the backup cannot be made', async () => {
    const { app, dataDir } = setUp();
    // A file where the backups folder should be.
    writeFileSync(join(dataDir ?? '', 'backups'), '');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await app.request('/api/backups', { method: 'POST' });

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: 'backup_failed' } });
  });

  it('answers 503 on a server without a data folder', async () => {
    const { app } = setUp(null);

    for (const method of ['GET', 'POST']) {
      const response = await app.request('/api/backups', { method });
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ error: { code: 'backups_unavailable' } });
    }
  });
});
