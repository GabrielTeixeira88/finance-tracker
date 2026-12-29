import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { onTestFinished } from 'vitest';
import { createApp } from './app.ts';
import { migrate } from './db/migrate.ts';
import { loadMigrations } from './db/migration-files.ts';
import { openDatabase } from './db/open.ts';
import { MIGRATIONS_DIR } from './db/setup.ts';
import type { PluggyClient } from './pluggy/client.ts';

export type { PluggyClient } from './pluggy/client.ts';
export { fakeAccount, fakeItem, fakePluggyClient, fakeTransaction } from './pluggy/fake-client.ts';

/** A new folder under the system temp directory, deleted when the test ends. */
export function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'finance-tracker-test-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A database file in its own temp folder. It is closed and deleted when the test ends. */
export function openTestDatabase(): { db: DatabaseSync; file: string } {
  const dir = mkdtempSync(join(tmpdir(), 'finance-tracker-test-'));
  const file = join(dir, 'test.db');
  const db = openDatabase(file);
  onTestFinished(() => {
    // Close first: Windows cannot delete a database file that is still open.
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { db, file };
}

/** Like openTestDatabase, with the app's real migrations already applied. */
export function openMigratedTestDatabase(): { db: DatabaseSync; file: string } {
  const result = openTestDatabase();
  migrate(result.db, loadMigrations(MIGRATIONS_DIR));
  return result;
}

/**
 * The real API on an empty in-memory database, closed when the test ends, with its own temp
 * data folder for backups. Other packages' tests use it instead of faking the server's answers.
 * Pass `pluggy`, such as a `fakePluggyClient`, to have Pluggy sync on.
 */
export function openTestApp({ pluggy = null }: { pluggy?: PluggyClient | null } = {}) {
  const db = openDatabase(':memory:');
  onTestFinished(() => db.close());
  migrate(db, loadMigrations(MIGRATIONS_DIR));
  return createApp({ db, pluggy, dataDir: makeTempDir() });
}
