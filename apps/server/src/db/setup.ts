import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { loadMigrations, migrate } from './migrate.ts';
import { openDatabase } from './open.ts';

export const DATABASE_FILE = 'finance-tracker.db';
export const MIGRATIONS_DIR = join(import.meta.dirname, 'migrations');

/** Creates the data folder if needed, opens the database and brings its schema up to date. */
export function openAppDatabase(
  dataDir: string,
  migrationsDir = MIGRATIONS_DIR,
): { db: DatabaseSync; schemaVersion: number } {
  mkdirSync(dataDir, { recursive: true });
  const db = openDatabase(join(dataDir, DATABASE_FILE));
  try {
    const { to } = migrate(db, loadMigrations(migrationsDir));
    return { db, schemaVersion: to };
  } catch (error) {
    db.close();
    throw error;
  }
}
