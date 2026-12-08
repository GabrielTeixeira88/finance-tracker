import type { DatabaseSync } from 'node:sqlite';
import type { PluggyAccountLink, PluggyConnection } from '@finance-tracker/core';
import { guardUnique } from '../db/errors.ts';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, notFound } from '../errors.ts';
import type { PluggyAccount, PluggyItem } from './client.ts';

interface ConnectionRow {
  id: string;
  item_id: string;
  name: string;
  created_at: string;
}

interface LinkRow {
  connection_id: string;
  pluggy_account_id: string;
  account_id: string;
}

/** Every connection, oldest first, with its links. */
export function listConnections(db: DatabaseSync): PluggyConnection[] {
  const rows = db
    .prepare('SELECT id, item_id, name, created_at FROM pluggy_connection ORDER BY created_at, id')
    .all() as unknown as ConnectionRow[];
  const links = db
    .prepare(
      'SELECT connection_id, pluggy_account_id, account_id FROM pluggy_account_link ORDER BY created_at, account_id',
    )
    .all() as unknown as LinkRow[];
  return rows.map((row) => toConnection(row, links));
}

export function getConnection(db: DatabaseSync, id: string): PluggyConnection {
  const row = db
    .prepare('SELECT id, item_id, name, created_at FROM pluggy_connection WHERE id = ?')
    .get(id) as ConnectionRow | undefined;
  if (!row) throw notFound('Connection');
  const links = db
    .prepare(
      `SELECT connection_id, pluggy_account_id, account_id FROM pluggy_account_link
       WHERE connection_id = ? ORDER BY created_at, account_id`,
    )
    .all(id) as unknown as LinkRow[];
  return toConnection(row, links);
}

function toConnection(row: ConnectionRow, links: LinkRow[]): PluggyConnection {
  return {
    id: row.id,
    itemId: row.item_id,
    name: row.name,
    createdAt: row.created_at,
    links: links
      .filter((link) => link.connection_id === row.id)
      .map(
        (link): PluggyAccountLink => ({
          pluggyAccountId: link.pluggy_account_id,
          accountId: link.account_id,
        }),
      ),
  };
}

/** Keeps a connection Pluggy has confirmed exists. Each item is kept once. */
export function insertConnection(
  db: DatabaseSync,
  item: PluggyItem,
  now = new Date(),
): PluggyConnection {
  const id = newId();
  // Pluggy names institutions briefly, but the column has a limit.
  const name = item.connectorName.trim().slice(0, 200) || 'Pluggy';
  guardUnique(
    () =>
      db
        .prepare(
          'INSERT INTO pluggy_connection (id, item_id, name, created_at) VALUES (?, ?, ?, ?)',
        )
        .run(id, item.id, name, now.toISOString()),
    () => new AppError(409, 'connection_exists', 'This connection was already added'),
  );
  return getConnection(db, id);
}

/** Forgets a connection and its links. What was synced through it stays. */
export function deleteConnection(db: DatabaseSync, id: string): void {
  const { changes } = db.prepare('DELETE FROM pluggy_connection WHERE id = ?').run(id);
  if (Number(changes) === 0) throw notFound('Connection');
}

interface AccountRow {
  currency: string;
  archived: bigint;
}

/**
 * Makes `pluggyAccount` sync into `accountId`, replacing any link it had. The account must exist,
 * be active, use the Pluggy account's currency and not be linked to another Pluggy account.
 */
export function linkAccount(
  db: DatabaseSync,
  connectionId: string,
  pluggyAccount: PluggyAccount,
  accountId: string,
  now = new Date(),
): void {
  atomically(db, () => {
    // Checked again here: it may have been removed while Pluggy was asked about it.
    getConnection(db, connectionId);
    const account = db
      .prepare('SELECT currency, archived FROM account WHERE id = ?')
      .get(accountId) as AccountRow | undefined;
    if (!account) throw new AppError(422, 'unknown_account', 'The account does not exist');
    if (account.archived === 1n) {
      throw new AppError(422, 'account_archived', 'The account is archived');
    }
    if (account.currency !== pluggyAccount.currency) {
      throw new AppError(
        422,
        'currency_mismatch',
        "The Pluggy account is not in the account's currency",
      );
    }
    db.prepare('DELETE FROM pluggy_account_link WHERE pluggy_account_id = ?').run(pluggyAccount.id);
    guardUnique(
      () =>
        db
          .prepare(
            `INSERT INTO pluggy_account_link (account_id, connection_id, pluggy_account_id, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .run(accountId, connectionId, pluggyAccount.id, now.toISOString()),
      () =>
        new AppError(
          409,
          'account_already_linked',
          'The account already syncs from another Pluggy account',
        ),
    );
  });
}

/** Stops `pluggyAccountId` from syncing. Unlinking one that isn't linked changes nothing. */
export function unlinkAccount(db: DatabaseSync, connectionId: string, pluggyAccountId: string) {
  getConnection(db, connectionId);
  db.prepare(
    'DELETE FROM pluggy_account_link WHERE connection_id = ? AND pluggy_account_id = ?',
  ).run(connectionId, pluggyAccountId);
}
