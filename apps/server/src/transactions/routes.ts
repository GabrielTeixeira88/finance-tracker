import type { DatabaseSync } from 'node:sqlite';
import {
  createTransactionInput,
  listTransactionsQuery,
  updateTransactionInput,
} from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseBody, parseQuery } from '../errors.ts';
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  updateTransaction,
} from './repository.ts';

export function transactionRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => c.json(listTransactions(db, parseQuery(c, listTransactionsQuery))))
    .post('/', async (c) => {
      const input = await parseBody(c, createTransactionInput);
      return c.json(createTransaction(db, input), 201);
    })
    .get('/:id', (c) => c.json(getTransaction(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateTransactionInput);
      return c.json(updateTransaction(db, c.req.param('id'), changes));
    })
    .delete('/:id', (c) => {
      deleteTransaction(db, c.req.param('id'));
      return c.body(null, 204);
    });
}
