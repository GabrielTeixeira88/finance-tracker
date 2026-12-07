import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './transaction.ts';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

const FILE_NAME = /^(\d{4})_([a-z0-9_]+)\.sql$/;

/** Reads 0001_name.sql, 0002_name.sql, … from a folder and checks the numbering has no gaps. */
export function loadMigrations(dir: string): Migration[] {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  return files.map((file, index) => {
    const match = FILE_NAME.exec(file);
    if (!match) {
      throw new Error(`Migration file names look like 0001_create_accounts.sql, got ${file}`);
    }
    const version = Number(match[1]);
    if (version !== index + 1) {
      throw new Error(
        `Migrations must be numbered 0001, 0002, … with no gaps or repeats: ${file} should be ${index + 1}`,
      );
    }
    return { version, name: match[2] ?? '', sql: readFileSync(join(dir, file), 'utf8') };
  });
}

/** The number of the last migration applied to this database, or 0 for a new one. */
export function schemaVersion(db: DatabaseSync): number {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0n);
}

/**
 * Applies the migrations this database has not had yet, each in its own transaction, and
 * records progress in the database's user_version. A failed migration changes nothing.
 */
export function migrate(
  db: DatabaseSync,
  migrations: readonly Migration[],
): { from: number; to: number } {
  const from = schemaVersion(db);
  if (from > migrations.length) {
    throw new Error(
      `The database is at schema version ${from}, but this version of the app only knows ` +
        `up to ${migrations.length}. Update the app before opening this database.`,
    );
  }

  for (const migration of migrations.slice(from)) {
    transaction(db, () => {
      // Another process may have applied it while this one waited for the write lock.
      if (schemaVersion(db) >= migration.version) return;
      db.exec(migration.sql);
      db.exec(`PRAGMA user_version = ${migration.version}`);
    });
  }
  return { from, to: schemaVersion(db) };
}
