import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './transaction.ts';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

/** A migration file: its name, such as 0001_create_accounts.sql, and its SQL. */
export interface MigrationFile {
  fileName: string;
  sql: string;
}

const FILE_NAME = /^(\d{4})_([a-z0-9_]+)\.sql$/;

/**
 * Orders migration files by number and checks the numbering has no gaps. The server reads them
 * from a folder (migration-files.ts); the online demo gets them from its bundle.
 */
export function parseMigrations(files: readonly MigrationFile[]): Migration[] {
  const sorted = files.toSorted((a, b) => (a.fileName < b.fileName ? -1 : 1));
  return sorted.map(({ fileName, sql }, index) => {
    const match = FILE_NAME.exec(fileName);
    if (!match) {
      throw new Error(`Migration file names look like 0001_create_accounts.sql, got ${fileName}`);
    }
    const version = Number(match[1]);
    if (version !== index + 1) {
      throw new Error(
        `Migrations must be numbered 0001, 0002, … with no gaps or repeats: ${fileName} should be ${index + 1}`,
      );
    }
    return { version, name: match[2] ?? '', sql };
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
