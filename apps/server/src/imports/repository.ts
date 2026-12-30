import type { DatabaseSync } from 'node:sqlite';
import type {
  AccountType,
  Currency,
  Import,
  ImportFileInput,
  ImportPreview,
  ImportSource,
  Money,
  NewImport,
} from '@finance-tracker/core';
import { ruleFinder } from '../category-rules/repository.ts';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, invalidInput } from '../errors.ts';
import {
  changeTransaction,
  getTransaction,
  insertTransaction,
  type Provenance,
} from '../transactions/repository.ts';
import { changeTransfer, insertTransfer } from '../transfers/repository.ts';
import { isBillPayment } from './bill-payment.ts';
import { matchRows, type RowMatch } from './matching.ts';
import { type BankFile, readBankFile } from './read-file.ts';
import { type Statement, StatementError, type StatementRow } from './statement.ts';

const unprocessable = (code: string, message: string) => new AppError(422, code, message);

/**
 * Reads the file, answering 422 when it cannot be read. For a row that cannot be read, the
 * issue's path is `content.<row>`, with rows counted from 1 in the file.
 */
function readFile(content: string): BankFile {
  try {
    return readBankFile(content);
  } catch (error) {
    if (!(error instanceof StatementError)) throw error;
    const issues =
      error.row === undefined
        ? undefined
        : [{ path: `content.${error.row}`, message: error.message }];
    throw new AppError(422, error.code, error.message, issues);
  }
}

/** Checks that rows can go into the account: it exists, is in use and has their currency. */
export function checkAccount(db: DatabaseSync, accountId: string, currency: Currency): void {
  const account = db
    .prepare('SELECT currency, archived FROM account WHERE id = ?')
    .get(accountId) as { currency: string; archived: bigint } | undefined;
  if (!account) throw unprocessable('unknown_account', 'The account does not exist');
  if (account.archived === 1n) throw unprocessable('account_archived', 'The account is archived');
  if (account.currency !== currency) {
    throw unprocessable('currency_mismatch', 'The rows are not in the account’s currency');
  }
}

/** What importing the file into the account would do, row by row. Nothing is saved. */
export function previewImport(
  db: DatabaseSync,
  { accountId, content }: Pick<ImportFileInput, 'accountId' | 'content'>,
): ImportPreview {
  const file = readFile(content);
  checkAccount(db, accountId, file.statement.currency);
  return previewRows(db, accountId, file.format, file.statement);
}

/** What importing the rows into the account would do, row by row. Nothing is saved. */
export function previewRows(
  db: DatabaseSync,
  accountId: string,
  format: ImportSource,
  statement: Pick<Statement, 'skipped'> & {
    rows: (StatementRow & { pending?: boolean; billPayment?: boolean })[];
    unconverted?: number;
  },
): ImportPreview {
  const matches = matchRows(db, accountId, format, statement.rows);
  const isPayment = billPayments(db, accountId);
  return {
    format,
    rows: statement.rows.map((row, index) => ({
      index,
      date: row.date,
      amount: row.amount.toJSON(),
      description: row.description,
      externalId: row.externalId,
      pending: row.pending ?? false,
      billPayment: isPayment(row),
      status: matches[index]?.status ?? 'new',
      match: matches[index]?.match ?? null,
    })),
    skipped: statement.skipped,
    unconverted: statement.unconverted ?? 0,
  };
}

/**
 * Tells which of the account's rows look like a card's bill being paid. Without a card in the
 * app, paying one from another account is the only record of that spending, so it stays an
 * expense.
 */
function billPayments(db: DatabaseSync, accountId: string) {
  const { type, cards } = db
    .prepare(
      `SELECT type, (SELECT count(*) FROM account WHERE type = 'credit_card' AND archived = 0)
         AS cards
       FROM account WHERE id = ?`,
    )
    .get(accountId) as { type: AccountType; cards: bigint };
  return (row: StatementRow & { billPayment?: boolean }) => cards > 0n && isBillPayment(row, type);
}

/**
 * Imports the chosen rows: reads the file and matches it again, then saves the import and its
 * transactions in one database transaction, so either every row is saved or none is.
 */
export function createImport(db: DatabaseSync, input: NewImport, now = new Date()): Import {
  return atomically(db, () => {
    const { accountId, fileName } = input;
    const file = readFile(input.content);
    checkAccount(db, accountId, file.statement.currency);
    const { rows } = file.statement;
    const missing = input.rows.flatMap(({ index }, position) =>
      index < rows.length
        ? []
        : [{ path: ['rows', position, 'index'], message: 'The file has no such row' }],
    );
    checkTransfers(accountId, input.rows, missing);
    const matches = matchChosen(db, accountId, file.format, rows, input.rows, 'index');
    return saveImport(
      db,
      { accountId, format: file.format, fileName, rows, matches, choices: input.rows },
      now,
    );
  });
}

/** A row to import, by its position among the rows read, maybe as a transfer. */
export interface ImportChoice {
  index: number;
  transferAccountId?: string | undefined;
}

/**
 * Refuses a transfer chosen with the row's own account, along with `issues` the caller found
 * already, as one invalid input.
 */
export function checkTransfers(
  accountId: string,
  choices: Pick<ImportChoice, 'transferAccountId'>[],
  issues: { path: (string | number)[]; message: string }[] = [],
): void {
  const all = [
    ...issues,
    ...choices.flatMap(({ transferAccountId }, position) =>
      transferAccountId === accountId
        ? [{ path: ['rows', position, 'transferAccountId'], message: 'Expected another account' }]
        : [],
    ),
  ];
  if (all.length > 0) throw invalidInput(all);
}

/**
 * Matches the rows with the account's transactions, and refuses a chosen one that is already
 * there by its bank id. One the bank gives another amount can be chosen, to update it, but not
 * made a transfer. `key` is the field each choice named its row by, for the issue's path.
 */
export function matchChosen(
  db: DatabaseSync,
  accountId: string,
  source: ImportSource,
  rows: StatementRow[],
  choices: ImportChoice[],
  key: 'index' | 'externalId',
): RowMatch[] {
  const matches = matchRows(db, accountId, source, rows);
  const imported = choices.findIndex(({ index, transferAccountId }) => {
    const status = matches[index]?.status;
    return status === 'duplicate' || (status === 'changed' && transferAccountId !== undefined);
  });
  if (imported >= 0) {
    throw new AppError(409, 'already_imported', 'A chosen row is already in the account', [
      { path: `rows.${imported}.${key}`, message: 'Already imported' },
    ]);
  }
  return matches;
}

interface ImportToSave {
  accountId: string;
  format: ImportSource;
  fileName: string;
  rows: StatementRow[];
  /** What each row matches, from `matchChosen`. */
  matches: RowMatch[];
  choices: ImportChoice[];
}

/**
 * Saves the import and a transaction for each chosen row. A positive row becomes income and a
 * negative one an expense, with the category of the rule it matches, if any, unless it is chosen
 * as a transfer with another account. A row that
 * changed gives its transaction the new amount instead. Call it inside a database transaction,
 * once the choices are checked.
 */
export function saveImport(
  db: DatabaseSync,
  { accountId, format, fileName, rows, matches, choices }: ImportToSave,
  now = new Date(),
): Import {
  const id = newId();
  const createdAt = now.toISOString();
  db.prepare(
    'INSERT INTO import (id, account_id, format, file_name, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, accountId, format, fileName, createdAt);

  // In the rows' order, so transactions of one day keep the bank's order.
  const chosen = [...choices].sort((a, b) => a.index - b.index);
  const findRule = ruleFinder(db);
  let updatedCount = 0;
  let categorizedCount = 0;
  let uncategorizedCount = 0;
  for (const { index, transferAccountId } of chosen) {
    const row = rows[index] as StatementRow;
    const existing = matches[index];
    if (existing?.status === 'changed' && existing.match) {
      updateAmount(db, existing.match.id, row.amount, now);
      updatedCount++;
      continue;
    }
    const fromBank: Provenance = { importId: id, externalId: row.externalId };
    if (transferAccountId === undefined) {
      const kind = row.amount.isPositive() ? 'income' : 'expense';
      const { description } = row;
      const rule = findRule({ kind, description, accountId, amountMicros: row.amount.micros });
      if (rule) categorizedCount++;
      else uncategorizedCount++;
      insertTransaction(
        db,
        { ...rowFields(row), accountId, kind, categoryId: rule?.categoryId ?? null },
        now,
        { ...fromBank, categoryRuleId: rule?.ruleId ?? null },
      );
      continue;
    }
    // The other leg is made by the import, but the bank's id belongs to this account's.
    const otherLeg: Provenance = { importId: id, externalId: null };
    const leaving = row.amount.isNegative();
    insertTransfer(
      db,
      {
        ...rowFields(row),
        amount: row.amount.abs(),
        fromAccountId: leaving ? accountId : transferAccountId,
        toAccountId: leaving ? transferAccountId : accountId,
      },
      now,
      leaving ? { from: fromBank, to: otherLeg } : { from: otherLeg, to: fromBank },
    );
  }

  const rowCount = chosen.length - updatedCount;
  return {
    id,
    accountId,
    format,
    fileName,
    createdAt,
    rowCount,
    updatedCount,
    categorizedCount,
    uncategorizedCount,
  };
}

/** Gives a transaction the bank's new amount; for a transfer's leg, both legs change. */
function updateAmount(db: DatabaseSync, id: string, amount: Money, now: Date): void {
  const { transferId } = getTransaction(db, id);
  if (transferId === null) changeTransaction(db, id, { amount }, now);
  else changeTransfer(db, transferId, { amount: amount.abs() }, now);
}

const rowFields = ({ date, amount, description }: StatementRow) => ({ date, amount, description });
