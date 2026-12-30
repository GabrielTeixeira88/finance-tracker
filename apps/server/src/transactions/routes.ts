import type { DatabaseSync } from 'node:sqlite';
import {
  balancesQuery,
  categorizeTransactionsInput,
  createInstallmentsInput,
  createTransactionInput,
  deleteTransactionsInput,
  listTransactionsQuery,
  summarizeTransactionsQuery,
  updateTransactionInput,
} from '@finance-tracker/core';
import { Hono } from 'hono';
import { createInstallments } from '../cards/installments.ts';
import { parseBody, parseQuery } from '../errors.ts';
import {
  categorizeTransactions,
  createTransaction,
  deleteTransaction,
  deleteTransactions,
  getTransaction,
  listBalances,
  listTransactions,
  summarizeTransactions,
  updateTransaction,
} from './repository.ts';

export function balanceRoutes(db: DatabaseSync) {
  return new Hono().get('/', (c) => c.json(listBalances(db, parseQuery(c, balancesQuery).date)));
}

export function transactionRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => c.json(listTransactions(db, parseQuery(c, listTransactionsQuery))))
    .post('/', async (c) => {
      const input = await parseBody(c, createTransactionInput);
      return c.json(createTransaction(db, input), 201);
    })
    .post('/installments', async (c) => {
      const input = await parseBody(c, createInstallmentsInput);
      return c.json(createInstallments(db, input), 201);
    })
    .post('/categorize', async (c) => {
      const { ids, categoryId } = await parseBody(c, categorizeTransactionsInput);
      return c.json(categorizeTransactions(db, ids, categoryId));
    })
    .post('/delete', async (c) =>
      c.json(deleteTransactions(db, (await parseBody(c, deleteTransactionsInput)).ids)),
    )
    .get('/summary', (c) =>
      c.json(summarizeTransactions(db, parseQuery(c, summarizeTransactionsQuery))),
    )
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
