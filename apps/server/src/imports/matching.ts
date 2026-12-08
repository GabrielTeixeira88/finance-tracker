import type { DatabaseSync } from 'node:sqlite';
import type { ImportRowStatus } from '@finance-tracker/core';
import type { StatementRow } from './statement.ts';

export interface RowMatch {
  status: ImportRowStatus;
  /** The existing transaction the row matches, unless it is new. */
  matchId: string | null;
}

/**
 * Finds which of a file's rows are already in the account (decision 15):
 * - a row whose bank id a transaction has is a duplicate;
 * - otherwise, a row with the same day and amount as a transaction is a possible duplicate,
 *   unless both have bank ids, which then say they are different.
 * Each transaction matches at most one row, so two identical coffees on one day still need
 * two transactions to both be duplicates. Opening balances never match: no bank lists them.
 */
export function matchRows(db: DatabaseSync, accountId: string, rows: StatementRow[]): RowMatch[] {
  const withId = db.prepare(
    'SELECT id FROM "transaction" WHERE account_id = ? AND external_id = ?',
  );
  const sameDayAndAmount = db.prepare(
    `SELECT id, external_id FROM "transaction"
     WHERE account_id = ? AND date = ? AND amount_micros = ? AND kind <> 'opening_balance'
     ORDER BY id`,
  );
  const taken = new Set<string>();

  // Matches by id come first, so a likelier guess never takes a transaction a row names.
  const byId = rows.map((row) => {
    if (row.externalId === null) return undefined;
    const found = withId.get(accountId, row.externalId) as { id: string } | undefined;
    if (!found) return undefined;
    taken.add(found.id);
    return { status: 'duplicate', matchId: found.id } satisfies RowMatch;
  });

  return rows.map((row, index): RowMatch => {
    const exact = byId[index];
    if (exact) return exact;
    const candidates = sameDayAndAmount.all(accountId, row.date, row.amount.micros) as {
      id: string;
      external_id: string | null;
    }[];
    const match = candidates.find(
      (candidate) =>
        !taken.has(candidate.id) && (candidate.external_id === null || row.externalId === null),
    );
    if (!match) return { status: 'new', matchId: null };
    taken.add(match.id);
    return { status: 'possible_duplicate', matchId: match.id };
  });
}
