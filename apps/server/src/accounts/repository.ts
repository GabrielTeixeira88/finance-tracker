import type { DatabaseSync } from 'node:sqlite';
import type {
  Account,
  AccountChanges,
  AccountType,
  Currency,
  NewAccount,
} from '@finance-tracker/core';
import { guardUnique } from '../db/errors.ts';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, notFound } from '../errors.ts';
import { insertTransaction } from '../transactions/repository.ts';

interface AccountRow {
  id: string;
  name: string;
  type: string;
  currency: string;
  archived: bigint;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, name, type, currency, archived, created_at, updated_at';

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    // Only validated values are ever written, so these casts hold.
    type: row.type as AccountType,
    currency: row.currency as Currency,
    archived: row.archived === 1n,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const nameTaken = () =>
  new AppError(409, 'account_name_taken', 'An account with this name already exists');

/** Active accounts by name, then archived ones when requested. */
export function listAccounts(db: DatabaseSync, { includeArchived = false } = {}): Account[] {
  const where = includeArchived ? '' : 'WHERE archived = 0';
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM account ${where} ORDER BY archived, name COLLATE NOCASE`)
    .all() as unknown as AccountRow[];
  return rows.map(toAccount);
}

export function getAccount(db: DatabaseSync, id: string): Account {
  const row = db.prepare(`SELECT ${COLUMNS} FROM account WHERE id = ?`).get(id) as
    | AccountRow
    | undefined;
  if (!row) throw notFound('Account');
  return toAccount(row);
}

/** Creates an account and, when given, its opening balance: both are saved, or neither is. */
export function createAccount(db: DatabaseSync, input: NewAccount, now = new Date()): Account {
  const id = newId();
  const timestamp = now.toISOString();
  return atomically(db, () => {
    guardUnique(
      () =>
        db
          .prepare(
            `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
             VALUES (?, ?, ?, ?, 0, ?, ?)`,
          )
          .run(id, input.name, input.type, input.currency, timestamp, timestamp),
      nameTaken,
    );
    if (input.openingBalance) {
      insertTransaction(
        db,
        {
          accountId: id,
          kind: 'opening_balance',
          date: input.openingBalance.date,
          amount: input.openingBalance.amount,
          categoryId: null,
          description: '',
        },
        now,
      );
    }
    return getAccount(db, id);
  });
}

export function updateAccount(
  db: DatabaseSync,
  id: string,
  changes: AccountChanges,
  now = new Date(),
): Account {
  const current = getAccount(db, id);
  const name = changes.name ?? current.name;
  const type = changes.type ?? current.type;
  const archived = changes.archived ?? current.archived;
  guardUnique(
    () =>
      db
        .prepare('UPDATE account SET name = ?, type = ?, archived = ?, updated_at = ? WHERE id = ?')
        .run(name, type, archived ? 1 : 0, now.toISOString(), id),
    nameTaken,
  );
  return getAccount(db, id);
}
