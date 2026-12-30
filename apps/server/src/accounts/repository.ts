import type { DatabaseSync } from 'node:sqlite';
import {
  type Account,
  type AccountChanges,
  type AccountType,
  type Currency,
  Money,
  type NewAccount,
  type NewCardTerms,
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
  /** These are null for an account without card terms. */
  closing_day: bigint | null;
  due_day: bigint | null;
  limit_micros: bigint | null;
  pay_from_account_id: string | null;
}

const SELECT = `
  SELECT a.id, a.name, a.type, a.currency, a.archived, a.created_at, a.updated_at,
         c.closing_day, c.due_day, c.limit_micros, c.pay_from_account_id
  FROM account AS a LEFT JOIN card_terms AS c ON c.account_id = a.id`;

function toAccount(row: AccountRow): Account {
  // Only validated values are ever written, so these casts hold.
  const currency = row.currency as Currency;
  return {
    id: row.id,
    name: row.name,
    type: row.type as AccountType,
    currency,
    archived: row.archived === 1n,
    card:
      row.closing_day === null || row.due_day === null
        ? null
        : {
            closingDay: Number(row.closing_day),
            dueDay: Number(row.due_day),
            limit:
              row.limit_micros === null
                ? null
                : Money.fromMicros(row.limit_micros, currency).toJSON(),
            payFromAccountId: row.pay_from_account_id,
          },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const nameTaken = () =>
  new AppError(409, 'account_name_taken', 'An account with this name already exists');

/** Active accounts by name, then archived ones when requested. */
export function listAccounts(db: DatabaseSync, { includeArchived = false } = {}): Account[] {
  const where = includeArchived ? '' : 'WHERE a.archived = 0';
  const rows = db
    .prepare(`${SELECT} ${where} ORDER BY a.archived, a.name COLLATE NOCASE`)
    .all() as unknown as AccountRow[];
  return rows.map(toAccount);
}

export function getAccount(db: DatabaseSync, id: string): Account {
  const row = db.prepare(`${SELECT} WHERE a.id = ?`).get(id) as AccountRow | undefined;
  if (!row) throw notFound('Account');
  return toAccount(row);
}

/** Saves a card's days, limit and paying account in place of the ones it had. */
function saveCardTerms(
  db: DatabaseSync,
  id: string,
  { closingDay, dueDay, limit, payFromAccountId }: NewCardTerms,
) {
  const { currency } = getAccount(db, id);
  if (limit && limit.currency !== currency) {
    throw new AppError(422, 'currency_mismatch', 'The limit is not in the account’s currency');
  }
  if (payFromAccountId !== null) {
    const from = db.prepare('SELECT type FROM account WHERE id = ?').get(payFromAccountId) as
      | { type: string }
      | undefined;
    if (!from) throw new AppError(422, 'unknown_account', 'The account does not exist');
    if (from.type === 'credit_card') {
      throw new AppError(422, 'card_paid_by_card', 'A card’s bill is not paid by a credit card');
    }
  }
  db.prepare(
    `INSERT INTO card_terms (account_id, currency, closing_day, due_day, limit_micros,
                             pay_from_account_id)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (account_id) DO UPDATE SET
       closing_day = excluded.closing_day, due_day = excluded.due_day,
       limit_micros = excluded.limit_micros, pay_from_account_id = excluded.pay_from_account_id`,
  ).run(id, currency, closingDay, dueDay, limit?.micros ?? null, payFromAccountId);
}

/**
 * Creates an account and, when given, its opening balance and card terms: everything is saved,
 * or nothing is.
 */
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
    if (input.card) saveCardTerms(db, id, input.card);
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
  if (changes.card && type !== 'credit_card') {
    throw new AppError(422, 'not_a_credit_card', 'Only a credit card has closing and due days');
  }
  if (
    type !== 'investment' &&
    db.prepare('SELECT 1 FROM investment_activity WHERE account_id = ? LIMIT 1').get(id)
  ) {
    throw new AppError(422, 'account_has_activities', 'An account with activities is investments');
  }
  return atomically(db, () => {
    guardUnique(
      () =>
        db
          .prepare(
            'UPDATE account SET name = ?, type = ?, archived = ?, updated_at = ? WHERE id = ?',
          )
          .run(name, type, archived ? 1 : 0, now.toISOString(), id),
      nameTaken,
    );
    if (changes.card) saveCardTerms(db, id, changes.card);
    // An account that is no longer a card has no bills.
    else if (changes.card === null || type !== 'credit_card') {
      db.prepare('DELETE FROM card_terms WHERE account_id = ?').run(id);
    }
    return getAccount(db, id);
  });
}
