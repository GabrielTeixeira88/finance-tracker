import type { DatabaseSync } from 'node:sqlite';
import {
  type CardStatement,
  type Currency,
  cardStatement,
  installmentPurchases,
  Money,
  type TransactionKind,
} from '@finance-tracker/core';
import { listAccounts } from '../accounts/repository.ts';

/** The bills on `date` of every active card whose days are known, by the card's name. */
export function listCardStatements(db: DatabaseSync, date: string): CardStatement[] {
  // Summing INTEGER micro-units in SQLite is exact, and most days have several purchases.
  const days = db.prepare(
    `SELECT date, kind, SUM(amount_micros) AS micros FROM "transaction"
     WHERE account_id = ? GROUP BY date, kind`,
  );
  const expenses = db.prepare(
    `SELECT date, amount_micros AS micros, description, category_id FROM "transaction"
     WHERE account_id = ? AND kind = 'expense' AND description LIKE '%parc%'
     ORDER BY date, id`,
  );
  return listAccounts(db).flatMap(({ id, currency, card }) => {
    if (!card) return [];
    const money = (micros: bigint) => Money.fromMicros(micros, currency as Currency);
    const entries = days.all(id) as unknown as {
      date: string;
      kind: TransactionKind;
      micros: bigint;
    }[];
    const parts = expenses.all(id) as unknown as {
      date: string;
      micros: bigint;
      description: string;
      category_id: string | null;
    }[];
    const installments = installmentPurchases(
      card,
      parts.map(({ micros, category_id, ...part }) => ({
        ...part,
        amount: money(micros),
        categoryId: category_id,
      })),
      date,
    );
    return cardStatement(
      { accountId: id, currency, terms: card },
      entries.map(({ micros, ...entry }) => ({ ...entry, amount: money(micros) })),
      installments,
      date,
    );
  });
}
