import { DatabaseSync } from 'node:sqlite';
import { addFunctions } from './functions.ts';

/**
 * Opens or creates the SQLite database with the settings every connection needs.
 * Pass ':memory:' for a throwaway database.
 */
export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file, {
    // Integers come back as bigint, so money read from the database is never a float.
    readBigInts: true,
    enableForeignKeyConstraints: true,
    // Wait up to 5 seconds for another writer instead of failing at once.
    timeout: 5_000,
    // Refuse SQL features that could corrupt the database file.
    defensive: true,
  });
  // WAL lets reads continue during a write; FULL waits for the disk on every commit,
  // so a power cut cannot lose a transaction that was reported as saved.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  addFunctions(db);
  return db;
}
