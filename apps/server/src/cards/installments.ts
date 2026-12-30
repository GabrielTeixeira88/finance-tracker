import type { DatabaseSync } from 'node:sqlite';
import { type NewInstallments, splitPurchase, type Transaction } from '@finance-tracker/core';
import { listAccounts } from '../accounts/repository.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { insertTransaction } from '../transactions/repository.ts';

/** Saves a purchase as one expense for each part, first to last: all of them or none. */
export function createInstallments(
  db: DatabaseSync,
  { accountId, categoryId, ...purchase }: NewInstallments,
  now = new Date(),
): Transaction[] {
  return atomically(db, () => {
    // Inserting refuses an account that doesn't exist or is archived.
    const account = listAccounts(db).find(({ id }) => id === accountId);
    return splitPurchase(purchase, account?.card ?? null).map((part) =>
      insertTransaction(db, { ...part, accountId, categoryId, kind: 'expense' }, now),
    );
  });
}
