import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { onTestFinished } from 'vitest';
import { openDatabase } from './db/open.ts';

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
