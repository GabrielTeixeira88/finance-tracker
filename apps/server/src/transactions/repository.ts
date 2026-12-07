import { randomUUIDv7 } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  type Currency,
  Money,
  type NewTransaction,
  type RuleIssue,
  type Transaction,
  type TransactionChanges,
  type TransactionKind,
  transactionRuleIssues,
} from '@finance-tracker/core';
import { guardUnique } from '../db/errors.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, notFound } from '../errors.ts';

interface TransactionRow {
  id: string;
  account_id: string;
  currency: string;
  kind: string;
  date: string;
  amount_micros: bigint;
  category_id: string | null;
  description: string;
  created_at: string;
  updated_at: string;
}

const COLUMNS =
  'id, account_id, currency, kind, date, amount_micros, category_id, description, created_at, updated_at';

/** The fields a client can set, as the rules and the database check them. */
interface Fields {
  accountId: string;
  kind: TransactionKind;
  date: string;
  amount: Money;
  categoryId: string | null;
  description: string;
}

function toFields(row: TransactionRow): Fields {
  return {
    accountId: row.account_id,
    // The API only stores known kinds and currencies.
    kind: row.kind as TransactionKind,
    date: row.date,
    amount: Money.fromMicros(row.amount_micros, row.currency as Currency),
    categoryId: row.category_id,
    description: row.description,
  };
}

function toTransaction(row: TransactionRow): Transaction {
  const fields = toFields(row);
  return {
    id: row.id,
    ...fields,
    amount: fields.amount.toJSON(),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readRow(db: DatabaseSync, id: string): TransactionRow {
  const row = db.prepare(`SELECT ${COLUMNS} FROM "transaction" WHERE id = ?`).get(id) as
    | TransactionRow
    | undefined;
  if (!row) throw notFound('Transaction');
  return row;
}

const invalid = (issues: RuleIssue[]) =>
  new AppError(
    400,
    'invalid_input',
    'The request has invalid fields',
    issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
  );

const unprocessable = (code: string, message: string) => new AppError(422, code, message);

const openingBalanceExists = () =>
  new AppError(409, 'opening_balance_exists', 'This account already has an opening balance');

/** Checks the rules that need no database, on the transaction as it would be saved. */
function checkRules(fields: Fields): void {
  const issues = transactionRuleIssues(fields);
  if (issues.length > 0) throw invalid(issues);
}

/**
 * Checks what needs the database: the account and category exist and match the transaction.
 * A transaction being changed (`before`) may keep an account or category that was archived
 * since, so old history stays editable, but nothing new can be put in an archived one.
 */
function checkReferences(db: DatabaseSync, fields: Fields, before?: Fields): void {
  const account = db
    .prepare('SELECT currency, archived FROM account WHERE id = ?')
    .get(fields.accountId) as { currency: string; archived: bigint } | undefined;
  if (!account) throw unprocessable('unknown_account', 'The account does not exist');
  if (account.archived === 1n && fields.accountId !== before?.accountId) {
    throw unprocessable('account_archived', 'The account is archived');
  }
  if (account.currency !== fields.amount.currency) {
    throw unprocessable('currency_mismatch', 'The amount is not in the account’s currency');
  }

  if (fields.categoryId === null) return;
  const category = db
    .prepare('SELECT kind, archived FROM category WHERE id = ?')
    .get(fields.categoryId) as { kind: string; archived: bigint } | undefined;
  if (!category) throw unprocessable('unknown_category', 'The category does not exist');
  if (category.archived === 1n && fields.categoryId !== before?.categoryId) {
    throw unprocessable('category_archived', 'The category is archived');
  }
  if (category.kind !== fields.kind) {
    throw unprocessable(
      'category_kind_mismatch',
      `The category is for ${category.kind}, not ${fields.kind}`,
    );
  }
}

function write(db: DatabaseSync, statement: string, ...params: (string | bigint | null)[]) {
  guardUnique(() => db.prepare(statement).run(...params), openingBalanceExists);
}

export function getTransaction(db: DatabaseSync, id: string): Transaction {
  return toTransaction(readRow(db, id));
}

export function createTransaction(
  db: DatabaseSync,
  input: NewTransaction,
  now = new Date(),
): Transaction {
  const id = randomUUIDv7();
  const timestamp = now.toISOString();
  return atomically(db, () => {
    checkRules(input);
    checkReferences(db, input);
    write(
      db,
      `INSERT INTO "transaction" (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.accountId,
      input.amount.currency,
      input.kind,
      input.date,
      input.amount.micros,
      input.categoryId,
      input.description,
      timestamp,
      timestamp,
    );
    return getTransaction(db, id);
  });
}

/** Applies the changes, then checks the whole transaction again as it would be saved. */
export function updateTransaction(
  db: DatabaseSync,
  id: string,
  changes: TransactionChanges,
  now = new Date(),
): Transaction {
  return atomically(db, () => {
    const before = toFields(readRow(db, id));
    if (before.kind === 'opening_balance' && changes.kind !== undefined) {
      throw invalid([{ path: ['kind'], message: 'An opening balance cannot change kind' }]);
    }
    const after: Fields = {
      accountId: changes.accountId ?? before.accountId,
      kind: changes.kind ?? before.kind,
      date: changes.date ?? before.date,
      amount: changes.amount ?? before.amount,
      categoryId: changes.categoryId === undefined ? before.categoryId : changes.categoryId,
      description: changes.description ?? before.description,
    };
    checkRules(after);
    checkReferences(db, after, before);
    write(
      db,
      `UPDATE "transaction"
       SET account_id = ?, currency = ?, kind = ?, date = ?, amount_micros = ?, category_id = ?,
           description = ?, updated_at = ?
       WHERE id = ?`,
      after.accountId,
      after.amount.currency,
      after.kind,
      after.date,
      after.amount.micros,
      after.categoryId,
      after.description,
      now.toISOString(),
      id,
    );
    return getTransaction(db, id);
  });
}

export function deleteTransaction(db: DatabaseSync, id: string): void {
  const { changes } = db.prepare('DELETE FROM "transaction" WHERE id = ?').run(id);
  if (Number(changes) === 0) throw notFound('Transaction');
}
