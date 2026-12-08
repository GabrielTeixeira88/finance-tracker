import type { DatabaseSync } from 'node:sqlite';
import type { Import, ImportFileInput, ImportPreview, NewImport } from '@finance-tracker/core';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, invalidInput } from '../errors.ts';
import { insertTransaction, type Provenance } from '../transactions/repository.ts';
import { insertTransfer } from '../transfers/repository.ts';
import { matchRows, type RowMatch } from './matching.ts';
import { type BankFile, readBankFile } from './read-file.ts';
import { StatementError, type StatementRow } from './statement.ts';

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
function checkAccount(db: DatabaseSync, accountId: string, file: BankFile): void {
  const account = db
    .prepare('SELECT currency, archived FROM account WHERE id = ?')
    .get(accountId) as { currency: string; archived: bigint } | undefined;
  if (!account) throw unprocessable('unknown_account', 'The account does not exist');
  if (account.archived === 1n) throw unprocessable('account_archived', 'The account is archived');
  if (account.currency !== file.statement.currency) {
    throw unprocessable('currency_mismatch', 'The file is not in the account’s currency');
  }
}

/** What importing the file into the account would do, row by row. Nothing is saved. */
export function previewImport(
  db: DatabaseSync,
  { accountId, content }: Pick<ImportFileInput, 'accountId' | 'content'>,
): ImportPreview {
  const file = readFile(content);
  checkAccount(db, accountId, file);
  const matches = matchRows(db, accountId, file.statement.rows);
  return {
    format: file.format,
    rows: file.statement.rows.map((row, index) => ({
      index,
      date: row.date,
      amount: row.amount.toJSON(),
      description: row.description,
      externalId: row.externalId,
      status: matches[index]?.status ?? 'new',
      matchId: matches[index]?.matchId ?? null,
    })),
    skipped: file.statement.skipped,
  };
}

/**
 * Imports the chosen rows: reads the file and matches it again, then saves the import and its
 * transactions in one database transaction, so either every row is saved or none is.
 * A positive row becomes income and a negative one an expense, unless it is chosen as a
 * transfer with another account. Rows already in the account by bank id are refused.
 */
export function createImport(db: DatabaseSync, input: NewImport, now = new Date()): Import {
  return atomically(db, () => {
    const { accountId, fileName } = input;
    const file = readFile(input.content);
    checkAccount(db, accountId, file);
    const { rows } = file.statement;
    const matches = matchRows(db, accountId, rows);
    checkChoices(input.rows, rows.length, matches, accountId);

    const id = newId();
    const createdAt = now.toISOString();
    db.prepare(
      'INSERT INTO import (id, account_id, format, file_name, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(id, accountId, file.format, fileName, createdAt);

    // In the file's order, so transactions of one day keep the bank's order.
    const chosen = [...input.rows].sort((a, b) => a.index - b.index);
    for (const { index, transferAccountId } of chosen) {
      const row = rows[index] as StatementRow;
      const fromFile: Provenance = { importId: id, externalId: row.externalId };
      if (transferAccountId === undefined) {
        const kind = row.amount.isPositive() ? 'income' : 'expense';
        insertTransaction(
          db,
          { ...rowFields(row), accountId, kind, categoryId: null },
          now,
          fromFile,
        );
        continue;
      }
      // The other leg is made by the import, but the bank id belongs to this account's.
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
        leaving ? { from: fromFile, to: otherLeg } : { from: otherLeg, to: fromFile },
      );
    }

    return { id, accountId, format: file.format, fileName, createdAt, rowCount: chosen.length };
  });
}

const rowFields = ({ date, amount, description }: StatementRow) => ({ date, amount, description });

/** Checks each choice against the file before anything is saved. */
function checkChoices(
  choices: NewImport['rows'],
  rowCount: number,
  matches: RowMatch[],
  accountId: string,
): void {
  const issues = choices.flatMap(({ index, transferAccountId }, position) => {
    if (index >= rowCount) {
      return [{ path: ['rows', position, 'index'], message: 'The file has no such row' }];
    }
    if (transferAccountId === accountId) {
      return [
        { path: ['rows', position, 'transferAccountId'], message: 'Expected another account' },
      ];
    }
    return [];
  });
  if (issues.length > 0) throw invalidInput(issues);

  const imported = choices.findIndex(({ index }) => matches[index]?.status === 'duplicate');
  if (imported >= 0) {
    throw new AppError(409, 'already_imported', 'A chosen row is already in the account', [
      { path: `rows.${imported}.index`, message: 'Already imported' },
    ]);
  }
}
