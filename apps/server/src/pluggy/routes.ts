import type { DatabaseSync } from 'node:sqlite';
import {
  createConnectionInput,
  createSyncInput,
  linkAccountInput,
  type PluggyConnectionDetails,
  type PluggyStatus,
  syncPreviewInput,
} from '@finance-tracker/core';
import { Hono } from 'hono';
import { AppError, notFound, parseBody } from '../errors.ts';
import { callPluggy, requirePluggy } from './calls.ts';
import type { PluggyClient } from './client.ts';
import {
  deleteConnection,
  getConnection,
  insertConnection,
  linkAccount,
  listConnections,
  unlinkAccount,
} from './connections.ts';
import { createSync, previewSync } from './sync.ts';

/**
 * Sync with Pluggy. With no client, the server has no credentials: it says so, and anything
 * that needs Pluggy answers 503. Pluggy is always asked before the database is written.
 */
export function pluggyRoutes(db: DatabaseSync, pluggy: PluggyClient | null) {
  return new Hono()
    .get('/status', (c) => c.json<PluggyStatus>({ configured: pluggy !== null }))
    .get('/connections', (c) => c.json(listConnections(db)))
    .post('/connections', async (c) => {
      const { itemId } = await parseBody(c, createConnectionInput);
      const client = requirePluggy(pluggy);
      const item = await callPluggy(
        () => client.getItem(itemId),
        () => new AppError(422, 'unknown_pluggy_item', 'Pluggy has no connection with this id'),
      );
      return c.json(insertConnection(db, item), 201);
    })
    .get('/connections/:id', async (c) => {
      const connection = getConnection(db, c.req.param('id'));
      const client = requirePluggy(pluggy);
      const gone = () =>
        new AppError(422, 'unknown_pluggy_item', 'Pluggy no longer has this connection');
      const [item, accounts] = await callPluggy(
        () =>
          Promise.all([client.getItem(connection.itemId), client.listAccounts(connection.itemId)]),
        gone,
      );
      const linked = new Map(
        connection.links.map((link) => [link.pluggyAccountId, link.accountId]),
      );
      return c.json<PluggyConnectionDetails>({
        ...connection,
        status: item.status,
        errorCode: item.errorCode,
        lastUpdatedAt: item.lastUpdatedAt,
        consentExpiresAt: item.consentExpiresAt,
        accounts: accounts.map((account) => ({
          pluggyAccountId: account.id,
          name: account.name,
          number: account.number,
          kind: account.kind,
          currency: account.currency,
          accountId: linked.get(account.id) ?? null,
        })),
      });
    })
    .put('/connections/:id/accounts/:pluggyAccountId', async (c) => {
      const id = c.req.param('id');
      const pluggyAccountId = c.req.param('pluggyAccountId');
      const { accountId } = await parseBody(c, linkAccountInput);
      if (accountId === null) {
        unlinkAccount(db, id, pluggyAccountId);
        return c.json(getConnection(db, id));
      }
      const connection = getConnection(db, id);
      const client = requirePluggy(pluggy);
      const accounts = await callPluggy(
        () => client.listAccounts(connection.itemId),
        () => new AppError(422, 'unknown_pluggy_item', 'Pluggy no longer has this connection'),
      );
      const pluggyAccount = accounts.find((account) => account.id === pluggyAccountId);
      if (!pluggyAccount) throw notFound('Pluggy account');
      linkAccount(db, id, pluggyAccount, accountId);
      return c.json(getConnection(db, id));
    })
    .delete('/connections/:id', (c) => {
      deleteConnection(db, c.req.param('id'));
      return c.body(null, 204);
    })
    .post('/sync/preview', async (c) => {
      const input = await parseBody(c, syncPreviewInput);
      return c.json(await previewSync(db, pluggy, input));
    })
    .post('/sync', async (c) => {
      const input = await parseBody(c, createSyncInput);
      return c.json(await createSync(db, pluggy, input), 201);
    });
}
