import type { DatabaseSync } from 'node:sqlite';
import type { Import, ImportPreview, NewSync, SyncPreviewInput } from '@finance-tracker/core';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError } from '../errors.ts';
import {
  checkAccount,
  checkTransfers,
  matchChosen,
  previewRows,
  saveImport,
} from '../imports/repository.ts';
import { cleanDescription, StatementError } from '../imports/statement.ts';
import { callPluggy, requirePluggy } from './calls.ts';
import type { PluggyAccount, PluggyClient } from './client.ts';
import { pluggyStatement, type SyncedStatement, transactionDay } from './statement.ts';

interface Link {
  pluggyAccountId: string;
  itemId: string;
}

/** The Pluggy account an account syncs from, and the item it belongs to. */
function findLink(db: DatabaseSync, accountId: string): Link {
  const row = db
    .prepare(
      `SELECT link.pluggy_account_id, connection.item_id
       FROM pluggy_account_link AS link
       JOIN pluggy_connection AS connection ON connection.id = link.connection_id
       WHERE link.account_id = ?`,
    )
    .get(accountId) as { pluggy_account_id: string; item_id: string } | undefined;
  if (row) return { pluggyAccountId: row.pluggy_account_id, itemId: row.item_id };
  if (!db.prepare('SELECT 1 FROM account WHERE id = ?').get(accountId)) {
    throw new AppError(422, 'unknown_account', 'The account does not exist');
  }
  throw new AppError(422, 'account_not_linked', 'The account is not linked to a Pluggy account');
}

/** The day `days` after `day`, or before it when negative. */
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface Fetched {
  link: Link;
  account: PluggyAccount;
  statement: SyncedStatement;
}

/**
 * Asks Pluggy for the linked account and its transactions on the days asked, as statement rows.
 * Call it before a database transaction, never inside one.
 */
async function fetchStatement(
  db: DatabaseSync,
  pluggy: PluggyClient | null,
  { accountId, from, to }: SyncPreviewInput,
): Promise<Fetched> {
  const client = requirePluggy(pluggy);
  const link = findLink(db, accountId);
  const accountGone = () =>
    new AppError(422, 'unknown_pluggy_account', 'Pluggy no longer has the linked account');
  const accounts = await callPluggy(
    () => client.listAccounts(link.itemId),
    () => new AppError(422, 'unknown_pluggy_item', 'Pluggy no longer has this connection'),
  );
  const account = accounts.find((candidate) => candidate.id === link.pluggyAccountId);
  if (!account) throw accountGone();

  // Pluggy picks transactions by their date in UTC, which can be a day off from the day in
  // Brazil, so it is asked for a day more on each side and the extra ones are left out here.
  const transactions = await callPluggy(
    () => client.listTransactions(account.id, { from: addDays(from, -1), to: addDays(to, 1) }),
    accountGone,
  );
  const onTheseDays = transactions.filter((transaction) => {
    const day = transactionDay(transaction.date);
    // One with no readable day stays, so that reading it reports the problem.
    return day === null || (day >= from && day <= to);
  });
  return { link, account, statement: readStatement(account, onTheseDays) };
}

function readStatement(
  account: PluggyAccount,
  transactions: Parameters<typeof pluggyStatement>[1],
) {
  try {
    return pluggyStatement(account, transactions);
  } catch (error) {
    if (!(error instanceof StatementError)) throw error;
    // Pluggy sent the problem, so no field of the request is to blame.
    throw new AppError(422, error.code, error.message);
  }
}

/** What syncing the account's transactions on the days asked would do. Nothing is saved. */
export async function previewSync(
  db: DatabaseSync,
  pluggy: PluggyClient | null,
  input: SyncPreviewInput,
): Promise<ImportPreview> {
  const { statement } = await fetchStatement(db, pluggy, input);
  checkAccount(db, input.accountId, statement.currency);
  return previewRows(db, input.accountId, 'pluggy', statement);
}

/**
 * Imports the chosen transactions. Pluggy is asked again first, since what it lists may have
 * changed since the preview; then the rows are matched again and saved in one database
 * transaction, as for a file. The import is named after the Pluggy account.
 */
export async function createSync(
  db: DatabaseSync,
  pluggy: PluggyClient | null,
  input: NewSync,
  now = new Date(),
): Promise<Import> {
  const { accountId } = input;
  checkTransfers(accountId, input.rows);
  const { link, account, statement } = await fetchStatement(db, pluggy, input);

  return atomically(db, () => {
    // Checked again here: the link may have changed while Pluggy was asked.
    if (findLink(db, accountId).pluggyAccountId !== link.pluggyAccountId) {
      throw new AppError(409, 'link_changed', 'The account was linked to another Pluggy account');
    }
    checkAccount(db, accountId, statement.currency);
    const { rows } = statement;
    const positions = new Map(rows.map((row, index) => [row.externalId, index]));
    const gone = input.rows.findIndex(({ externalId }) => !positions.has(externalId));
    if (gone >= 0) {
      throw new AppError(409, 'row_gone', 'Pluggy no longer lists a chosen transaction', [
        { path: `rows.${gone}.externalId`, message: 'Not listed on these days' },
      ]);
    }
    const choices = input.rows.map(({ externalId, transferAccountId }) => ({
      index: positions.get(externalId) as number,
      transferAccountId,
    }));
    const matches = matchChosen(db, accountId, 'pluggy', rows, choices, 'externalId');
    const fileName = cleanDescription(account.name) || 'Pluggy';
    return saveImport(db, { accountId, format: 'pluggy', fileName, rows, matches, choices }, now);
  });
}
