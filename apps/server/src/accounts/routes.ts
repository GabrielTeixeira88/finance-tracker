import type { DatabaseSync } from 'node:sqlite';
import { createAccountInput, updateAccountInput } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseBody } from '../errors.ts';
import { createAccount, getAccount, listAccounts, updateAccount } from './repository.ts';

export function accountRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => {
      const includeArchived = c.req.query('includeArchived') === 'true';
      return c.json(listAccounts(db, { includeArchived }));
    })
    .post('/', async (c) => {
      const input = await parseBody(c, createAccountInput);
      return c.json(createAccount(db, input), 201);
    })
    .get('/:id', (c) => c.json(getAccount(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateAccountInput);
      return c.json(updateAccount(db, c.req.param('id'), changes));
    });
}
