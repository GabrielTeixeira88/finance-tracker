import type { DatabaseSync } from 'node:sqlite';
import { createTransactionInput } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseBody } from '../errors.ts';
import { createTransaction, getTransaction } from './repository.ts';

export function transactionRoutes(db: DatabaseSync) {
  return new Hono()
    .post('/', async (c) => {
      const input = await parseBody(c, createTransactionInput);
      return c.json(createTransaction(db, input), 201);
    })
    .get('/:id', (c) => c.json(getTransaction(db, c.req.param('id'))));
}
