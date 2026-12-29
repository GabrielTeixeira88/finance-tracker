import type { DatabaseSync } from 'node:sqlite';
import { foldText } from '@finance-tracker/core';

/**
 * Functions the API's queries call besides SQLite's own, whose LIKE and LOWER only know the
 * letters A to Z. They belong to the connection and nothing in the database file uses them, so
 * the file still opens anywhere.
 */
export function addFunctions(db: DatabaseSync): void {
  db.function('fold_text', { deterministic: true }, (text) => foldText(String(text)));
}
