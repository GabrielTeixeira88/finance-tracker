import { randomUUIDv7 } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  Account,
  AccountChanges,
  AccountType,
  Currency,
  NewAccount,
} from '@finance-tracker/core';
import { isUniqueViolation } from '../db/errors.ts';
import { AppError, notFound } from '../errors.ts';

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

/** Runs a write and reports a duplicate name as 409 instead of a database error. */
function withUniqueName(write: () => void): void {
  try {
    write();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, 'account_name_taken', 'An account with this name already exists');
    }
    throw error;
  }
}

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

export function createAccount(db: DatabaseSync, input: NewAccount, now = new Date()): Account {
  const id = randomUUIDv7();
  const timestamp = now.toISOString();
  withUniqueName(() =>
    db
      .prepare(
        `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
      )
      .run(id, input.name, input.type, input.currency, timestamp, timestamp),
  );
  return getAccount(db, id);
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
  withUniqueName(() =>
    db
      .prepare('UPDATE account SET name = ?, type = ?, archived = ?, updated_at = ? WHERE id = ?')
      .run(name, type, archived ? 1 : 0, now.toISOString(), id),
  );
  return getAccount(db, id);
}
