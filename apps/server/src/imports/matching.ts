import type { DatabaseSync } from 'node:sqlite';
import type { ImportMatch, ImportRowStatus, ImportSource } from '@finance-tracker/core';
import type { StatementRow } from './statement.ts';

export interface RowMatch {
  status: ImportRowStatus;
  /** The existing transaction the row matches, unless it is new. */
  match: ImportMatch | null;
}

/** How many days apart two banks can date the same movement, such as over a weekend. */
const NEARBY_DAYS = 3;

/**
 * Finds which of a statement's rows are already in the account (decision 15):
 * - a row whose bank id a transaction has is a duplicate;
 * - otherwise, a row with the same day and amount as a transaction is a possible duplicate,
 *   whatever its bank id: Pluggy and the bank's files number the same transaction differently,
 *   and either can number it again;
 * - otherwise, so is a row with the amount of a transaction from another source, at most
 *   `NEARBY_DAYS` days apart, since each source can date it differently: one typed in, synced
 *   instead of read from a file, or made by the other account of a transfer. Those from the
 *   row's own source are left out, so equal amounts on nearby days stay apart.
 *
 * Each transaction matches at most one row, so two identical coffees on one day still need
 * two transactions to both be duplicates. Opening balances never match: no bank lists them.
 */
export function matchRows(
  db: DatabaseSync,
  accountId: string,
  source: ImportSource,
  rows: StatementRow[],
): RowMatch[] {
  const withId = db.prepare(
    'SELECT id, date FROM "transaction" WHERE account_id = ? AND external_id = ?',
  );
  const sameDay = db.prepare(
    `SELECT id, date FROM "transaction"
     WHERE account_id = ? AND date = ? AND amount_micros = ? AND kind <> 'opening_balance'
     ORDER BY id`,
  );
  const nearby = db.prepare(
    `SELECT t.id, t.date FROM "transaction" AS t
     LEFT JOIN import ON import.id = t.import_id
     WHERE t.account_id = :accountId
       AND t.date BETWEEN date(:day, '-${NEARBY_DAYS} days') AND date(:day, '+${NEARBY_DAYS} days')
       AND t.amount_micros = :micros AND t.kind <> 'opening_balance'
       AND (import.id IS NULL OR import.account_id <> :accountId OR import.format <> :source)
     ORDER BY abs(julianday(t.date) - julianday(:day)), t.id`,
  );

  const matches: (RowMatch | undefined)[] = rows.map(() => undefined);
  const taken = new Set<string>();
  /** Gives each row still without a match the first transaction found that no row has taken. */
  function match(status: ImportRowStatus, find: (row: StatementRow) => unknown[]) {
    for (const [index, row] of rows.entries()) {
      if (matches[index]) continue;
      const found = (find(row) as ImportMatch[]).find(({ id }) => !taken.has(id));
      if (!found) continue;
      taken.add(found.id);
      matches[index] = { status, match: { id: found.id, date: found.date } };
    }
  }

  // The surest matches come first, so a guess never takes a transaction another row is.
  match('duplicate', (row) =>
    row.externalId === null ? [] : withId.all(accountId, row.externalId),
  );
  match('possible_duplicate', (row) => sameDay.all(accountId, row.date, row.amount.micros));
  match('possible_duplicate', (row) =>
    nearby.all({ accountId, source, day: row.date, micros: row.amount.micros }),
  );
  return matches.map((found) => found ?? { status: 'new', match: null });
}
