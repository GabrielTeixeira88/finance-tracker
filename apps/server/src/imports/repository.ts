import type { DatabaseSync } from 'node:sqlite';
import type { ImportFileInput, ImportPreview } from '@finance-tracker/core';
import { AppError } from '../errors.ts';
import { matchRows } from './matching.ts';
import { type BankFile, readBankFile } from './read-file.ts';
import { StatementError } from './statement.ts';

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
