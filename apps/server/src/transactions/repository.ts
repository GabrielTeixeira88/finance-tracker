import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  type AccountBalance,
  type Currency,
  foldText,
  Money,
  type NewTransaction,
  type SelectionResult,
  type Transaction,
  type TransactionChanges,
  type TransactionFilters,
  type TransactionKind,
  type TransactionListing,
  type TransactionPage,
  type TransactionSummary,
  type TransferLeg,
  transactionRuleIssues,
} from '@finance-tracker/core';
import { guardUnique } from '../db/errors.ts';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, invalidInput, notFound } from '../errors.ts';

interface TransactionRow {
  id: string;
  account_id: string;
  currency: string;
  kind: string;
  date: string;
  amount_micros: bigint;
  category_id: string | null;
  description: string;
  transfer_id: string | null;
  created_at: string;
  updated_at: string;
  import_format: string | null;
  import_file_name: string | null;
  other_account_id: string | null;
}

/** The columns a transaction is saved with, whatever brought it in. */
const COLUMNS =
  'id, account_id, currency, kind, date, amount_micros, category_id, description, transfer_id, ' +
  'created_at, updated_at';

/** Reads transactions, as `t`, with what the API answers from other rows. */
const SELECT = `
  SELECT ${COLUMNS.split(', ')
    .map((column) => `t.${column}`)
    .join(', ')},
         import.format AS import_format, import.file_name AS import_file_name,
         other.account_id AS other_account_id
  FROM "transaction" AS t
  LEFT JOIN import ON import.id = t.import_id
  LEFT JOIN "transaction" AS other ON other.transfer_id = t.transfer_id AND other.id <> t.id`;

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
  // The table keeps transfer_id set exactly on transfer legs.
  return {
    id: row.id,
    ...fields,
    amount: fields.amount.toJSON(),
    transferId: row.transfer_id,
    otherAccountId: row.other_account_id,
    importedFrom: row.import_format && {
      format: row.import_format,
      fileName: row.import_file_name,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  } as Transaction;
}

function readRow(db: DatabaseSync, id: string): TransactionRow {
  const row = db.prepare(`${SELECT} WHERE t.id = ?`).get(id) as TransactionRow | undefined;
  if (!row) throw notFound('Transaction');
  return row;
}

const unprocessable = (code: string, message: string) => new AppError(422, code, message);

const openingBalanceExists = () =>
  new AppError(409, 'opening_balance_exists', 'This account already has an opening balance');

const alreadyImported = () =>
  new AppError(409, 'already_imported', 'The account already has a transaction with this bank id');

const partOfTransfer = () =>
  new AppError(
    409,
    'part_of_transfer',
    'This transaction is a leg of a transfer, which changes only as a whole',
  );

/** Reads a transaction that may change on its own, which a transfer leg cannot. */
function readChangeableRow(db: DatabaseSync, id: string): TransactionRow {
  const row = readRow(db, id);
  if (row.transfer_id !== null) throw partOfTransfer();
  return row;
}

/** Checks the rules that need no database, on the transaction as it would be saved. */
function checkRules(fields: Fields): void {
  const issues = transactionRuleIssues(fields);
  if (issues.length > 0) throw invalidInput(issues);
}

/** What a transaction, or a bill that expects one, says about other records. */
type References = Pick<Fields, 'accountId' | 'categoryId' | 'kind' | 'amount'>;

/**
 * Checks what needs the database: the account and category exist and match the transaction.
 * A transaction being changed (`before`) may keep an account or category that was archived
 * since, so old history stays editable, but nothing new can be put in an archived one.
 */
export function checkReferences(
  db: DatabaseSync,
  fields: References,
  before?: Pick<References, 'accountId' | 'categoryId'>,
): void {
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

/** Where an imported transaction came from (decision 15). */
export interface Provenance {
  importId: string;
  /** The bank's own id, kept only on the transaction from the file's account. */
  externalId: string | null;
  /** The rule that chose its category, if one did (decision 26). */
  categoryRuleId?: string | null;
}

/**
 * Where a page ends, as the date and id of its last transaction. It is opaque to clients, so
 * its format can change.
 */
function encodeCursor(row: TransactionRow): string {
  // Base64url without padding. Dates and ids are plain ASCII, which btoa takes as is.
  return btoa(`${row.date}_${row.id}`).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeCursor(cursor: string): { date: string; id: string } {
  let text = '';
  try {
    text = atob(cursor.replaceAll('-', '+').replaceAll('_', '/'));
  } catch {
    // Not base64 at all: refused below like any other unknown cursor.
  }
  const [, date, id] = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(text) ?? [];
  if (date === undefined || id === undefined) {
    throw invalidInput([{ path: ['cursor'], message: 'Unknown cursor' }]);
  }
  return { date, id };
}

/** The conditions a transaction must meet to match `filters`, and the values they compare with. */
function matching(filters: TransactionFilters) {
  const conditions = ['TRUE'];
  const params: SQLInputValue[] = [];
  const where = (condition: string, ...values: SQLInputValue[]) => {
    conditions.push(condition);
    params.push(...values);
  };
  if (filters.search) where('instr(fold_text(t.description), ?) > 0', foldText(filters.search));
  if (filters.accountId) where('t.account_id = ?', filters.accountId);
  if (filters.categoryId) where('t.category_id = ?', filters.categoryId);
  if (filters.uncategorized) where("t.category_id IS NULL AND t.kind IN ('income', 'expense')");
  if (filters.kind) where('t.kind = ?', filters.kind);
  if (filters.from) where('t.date >= ?', filters.from);
  if (filters.to) where('t.date <= ?', filters.to);
  if (filters.minAmount !== undefined) where('ABS(t.amount_micros) >= ?', filters.minAmount);
  if (filters.maxAmount !== undefined) where('ABS(t.amount_micros) <= ?', filters.maxAmount);
  // An account is on one side of a transfer, so with one its own leg is the only match already.
  if (filters.transfers === 'once' && !filters.accountId) {
    where("(t.kind <> 'transfer' OR t.amount_micros < 0)");
  }
  return { conditions, params };
}

/**
 * Newest first. Transactions on the same day keep the order they were created in, since ids
 * sort that way (see db/ids.ts). Each page starts after the previous page's last transaction
 * (keyset pagination), so adding or deleting transactions never repeats or skips one.
 */
export function listTransactions(db: DatabaseSync, filters: TransactionListing): TransactionPage {
  const { conditions, params } = matching(filters);
  if (filters.cursor) {
    const after = decodeCursor(filters.cursor);
    conditions.push('(t.date, t.id) < (?, ?)');
    params.push(after.date, after.id);
  }
  // One extra row tells whether there is another page.
  const rows = db
    .prepare(
      `${SELECT}
       WHERE ${conditions.join(' AND ')}
       ORDER BY t.date DESC, t.id DESC LIMIT ?`,
    )
    .all(...params, filters.limit + 1) as unknown as TransactionRow[];
  const items = rows.slice(0, filters.limit);
  const last = items.at(-1);
  return {
    items: items.map(toTransaction),
    nextCursor: rows.length > filters.limit && last ? encodeCursor(last) : null,
  };
}

/** What the transactions matching `filters` add up to, and how much there is in all. */
export function summarizeTransactions(
  db: DatabaseSync,
  filters: TransactionFilters,
): TransactionSummary {
  const { conditions, params } = matching(filters);
  const rows = db
    .prepare(
      `SELECT t.currency, COUNT(*) AS count,
              SUM(CASE WHEN t.kind = 'income' THEN t.amount_micros ELSE 0 END) AS income,
              SUM(CASE WHEN t.kind = 'expense' THEN t.amount_micros ELSE 0 END) AS expenses,
              SUM(CASE WHEN t.kind = 'transfer' THEN ABS(t.amount_micros) ELSE 0 END) AS transfers
       FROM "transaction" AS t
       WHERE ${conditions.join(' AND ')}
       GROUP BY t.currency
       ORDER BY t.currency`,
    )
    .all(...params) as unknown as {
    currency: Currency;
    count: bigint;
    income: bigint;
    expenses: bigint;
    transfers: bigint;
  }[];
  const overall = db
    .prepare(
      `SELECT MIN(date) AS first, MAX(date) AS last,
              COUNT(*) FILTER (WHERE kind = 'expense' AND category_id IS NULL) AS uncategorized
       FROM "transaction"`,
    )
    .get() as { first: string | null; last: string | null; uncategorized: bigint };

  return {
    count: rows.reduce((count, row) => count + Number(row.count), 0),
    totals: rows.map(({ currency, income, expenses, transfers }) => ({
      currency,
      income: Money.fromMicros(income, currency).toJSON(),
      expenses: Money.fromMicros(expenses, currency).toJSON(),
      transfers: Money.fromMicros(transfers, currency).toJSON(),
    })),
    overall: {
      firstDay: overall.first,
      lastDay: overall.last,
      uncategorizedExpenses: Number(overall.uncategorized),
    },
  };
}

/**
 * Every account's balance, archived ones included: the sum of its transactions up to and
 * including `date`, or of all of them. SQLite adds INTEGER values exactly, and stops with an
 * error rather than round if a total would not fit.
 */
export function listBalances(db: DatabaseSync, date?: string): AccountBalance[] {
  const rows = db
    .prepare(
      // An investment account's cash also moves with what is bought, sold and received in it.
      `SELECT account.id, account.currency, COALESCE(SUM(moved.micros), 0) AS micros
       FROM account
       LEFT JOIN (
         SELECT account_id, date, amount_micros AS micros FROM "transaction"
         UNION ALL
         SELECT account_id, date, cash_micros FROM investment_activity
       ) AS moved ON moved.account_id = account.id AND (:date IS NULL OR moved.date <= :date)
       GROUP BY account.id
       ORDER BY account.id`,
    )
    .all({ date: date ?? null }) as unknown as { id: string; currency: string; micros: bigint }[];
  return rows.map((row) => ({
    accountId: row.id,
    balance: Money.fromMicros(row.micros, row.currency as Currency).toJSON(),
  }));
}

export function getTransaction(db: DatabaseSync, id: string): Transaction {
  return toTransaction(readRow(db, id));
}

export function createTransaction(
  db: DatabaseSync,
  input: NewTransaction,
  now = new Date(),
): Transaction {
  return atomically(db, () => insertTransaction(db, input, now));
}

/**
 * Checks and saves a new transaction inside a database transaction the caller has already
 * begun, so it can be saved together with other changes, such as the account it opens.
 */
export function insertTransaction(
  db: DatabaseSync,
  input: NewTransaction,
  now = new Date(),
  provenance?: Provenance,
): Transaction {
  return insertRow(db, input, null, now, provenance);
}

function insertRow(
  db: DatabaseSync,
  fields: Fields,
  transferId: string | null,
  now: Date,
  provenance?: Provenance,
): Transaction {
  if (!db.isTransaction) throw new Error('Insert transactions inside a database transaction');
  const id = newId();
  const timestamp = now.toISOString();
  checkRules(fields);
  checkReferences(db, fields);
  // A transaction with a bank id can only clash on it; without one, only on an opening balance.
  const conflict = provenance?.externalId ? alreadyImported : openingBalanceExists;
  guardUnique(
    () =>
      db
        .prepare(
          `INSERT INTO "transaction" (${COLUMNS}, import_id, external_id, category_rule_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          fields.accountId,
          fields.amount.currency,
          fields.kind,
          fields.date,
          fields.amount.micros,
          fields.categoryId,
          fields.description,
          transferId,
          timestamp,
          timestamp,
          provenance?.importId ?? null,
          provenance?.externalId ?? null,
          provenance?.categoryRuleId ?? null,
        ),
    conflict,
  );
  return getTransaction(db, id);
}

/** Checks the transaction as it would be saved, then saves it over what it was (`before`). */
function rewriteRow(db: DatabaseSync, id: string, before: Fields, after: Fields, now: Date) {
  checkRules(after);
  checkReferences(db, after, before);
  write(
    db,
    `UPDATE "transaction"
     SET category_rule_id = CASE WHEN category_id IS ? THEN category_rule_id END,
         account_id = ?, currency = ?, kind = ?, date = ?, amount_micros = ?, category_id = ?,
         description = ?, updated_at = ?
     WHERE id = ?`,
    // Another category is someone's choice, no longer the rule's.
    after.categoryId,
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
}

/** Applies the changes, then checks the whole transaction again as it would be saved. */
export function updateTransaction(
  db: DatabaseSync,
  id: string,
  changes: TransactionChanges,
  now = new Date(),
): Transaction {
  return atomically(db, () => {
    changeTransaction(db, id, changes, now);
    return getTransaction(db, id);
  });
}

/** Changes a transaction, as above, inside a database transaction the caller has begun. */
export function changeTransaction(
  db: DatabaseSync,
  id: string,
  changes: TransactionChanges,
  now = new Date(),
): void {
  if (!db.isTransaction) throw new Error('Change transactions inside a database transaction');
  const before = toFields(readChangeableRow(db, id));
  if (before.kind === 'opening_balance' && changes.kind !== undefined) {
    throw invalidInput([{ path: ['kind'], message: 'An opening balance cannot change kind' }]);
  }
  rewriteRow(
    db,
    id,
    before,
    {
      accountId: changes.accountId ?? before.accountId,
      kind: changes.kind ?? before.kind,
      date: changes.date ?? before.date,
      amount: changes.amount ?? before.amount,
      categoryId: changes.categoryId === undefined ? before.categoryId : changes.categoryId,
      description: changes.description ?? before.description,
    },
    now,
  );
}

export function deleteTransaction(db: DatabaseSync, id: string): void {
  atomically(db, () => {
    readChangeableRow(db, id);
    db.prepare('DELETE FROM "transaction" WHERE id = ?').run(id);
  });
}

/**
 * Gives every listed transaction the same category, or none with null, all of them or, when one
 * cannot have it, none.
 */
export function categorizeTransactions(
  db: DatabaseSync,
  ids: string[],
  categoryId: string | null,
  now = new Date(),
): SelectionResult {
  return atomically(db, () => {
    for (const id of ids) changeTransaction(db, id, { categoryId }, now);
    return { count: ids.length };
  });
}

/**
 * Deletes every listed transaction, and the whole transfer for a transfer's leg. One that is
 * already gone, say deleted in another tab, is as asked, so it is only left out of the count.
 */
export function deleteTransactions(db: DatabaseSync, ids: string[]): SelectionResult {
  return atomically(db, () => {
    const read = db.prepare('SELECT transfer_id FROM "transaction" WHERE id = ?');
    const remove = db.prepare('DELETE FROM "transaction" WHERE id = ?');
    let count = 0;
    for (const id of ids) {
      const row = read.get(id) as { transfer_id: string | null } | undefined;
      if (!row) continue;
      if (row.transfer_id === null) remove.run(id);
      else deleteTransferLegs(db, row.transfer_id);
      count += 1;
    }
    return { count };
  });
}

// Transfer legs. A transfer (see transfers/repository.ts) saves both of its legs through these,
// inside one database transaction, so the legs never disagree.

/** What a transfer sets on each of its legs. A leg has no category. */
export interface LegFields {
  accountId: string;
  date: string;
  /** Negative leaving the account, positive arriving in it. */
  amount: Money;
  description: string;
}

const legFields = (leg: LegFields): Fields => ({ ...leg, kind: 'transfer', categoryId: null });

/** Checks and saves a new leg of `transferId`, inside a database transaction already begun. */
export function insertTransferLeg(
  db: DatabaseSync,
  transferId: string,
  leg: LegFields,
  now = new Date(),
  provenance?: Provenance,
): TransferLeg {
  return insertRow(db, legFields(leg), transferId, now, provenance) as TransferLeg;
}

/** A transfer's legs, in the order they were created; none when there is no such transfer. */
export function readTransferLegs(db: DatabaseSync, transferId: string): TransferLeg[] {
  const rows = db
    .prepare(`${SELECT} WHERE t.transfer_id = ? ORDER BY t.id`)
    .all(transferId) as unknown as TransactionRow[];
  return rows.map(toTransaction) as TransferLeg[];
}

/** Checks and saves a leg's new fields, inside a database transaction already begun. */
export function updateTransferLeg(
  db: DatabaseSync,
  id: string,
  leg: LegFields,
  now = new Date(),
): void {
  if (!db.isTransaction) throw new Error('Update transfer legs inside a database transaction');
  rewriteRow(db, id, toFields(readRow(db, id)), legFields(leg), now);
}

/** Deletes a transfer's legs, both in one statement, and answers how many there were. */
export function deleteTransferLegs(db: DatabaseSync, transferId: string): number {
  const { changes } = db.prepare('DELETE FROM "transaction" WHERE transfer_id = ?').run(transferId);
  return Number(changes);
}
