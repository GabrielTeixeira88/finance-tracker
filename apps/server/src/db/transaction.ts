import type { DatabaseSync } from 'node:sqlite';

/**
 * Runs `work` inside a write transaction and returns its result.
 *
 * BEGIN IMMEDIATE takes the write lock up front, so two writers wait for each other instead
 * of one failing halfway through. If `work` throws, every change it made is rolled back.
 */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  if (db.isTransaction) {
    throw new Error('Transactions cannot be nested');
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    if (result instanceof Promise) {
      throw new TypeError('Transaction work must be synchronous');
    }
    db.exec('COMMIT');
    return result;
  } catch (error) {
    // SQLite may already have rolled back on its own after some errors.
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}
