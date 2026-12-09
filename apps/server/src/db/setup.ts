import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Backup } from '@finance-tracker/core';
import { createBackup } from '../backup/backups.ts';
import { migrate, schemaVersion } from './migrate.ts';
import { loadMigrations } from './migration-files.ts';
import { openDatabase } from './open.ts';

export const DATABASE_FILE = 'finance-tracker.db';
export const MIGRATIONS_DIR = join(import.meta.dirname, 'migrations');

/**
 * Creates the data folder if needed, opens the database and brings its schema up to date. When
 * an existing database needs new migrations, it is backed up first, and the backup returned.
 */
export function openAppDatabase(
  dataDir: string,
  migrationsDir = MIGRATIONS_DIR,
  now = new Date(),
): { db: DatabaseSync; schemaVersion: number; backup: Backup | null } {
  mkdirSync(dataDir, { recursive: true });
  const db = openDatabase(join(dataDir, DATABASE_FILE));
  try {
    const migrations = loadMigrations(migrationsDir);
    const from = schemaVersion(db);
    // A new database, at version 0, has nothing to keep yet.
    const backup =
      from > 0 && from < migrations.length ? createBackup(db, dataDir, 'update', now) : null;
    const { to } = migrate(db, migrations);
    return { db, schemaVersion: to, backup };
  } catch (error) {
    db.close();
    throw error;
  }
}
