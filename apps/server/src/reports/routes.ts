import type { DatabaseSync } from 'node:sqlite';
import { balanceHistoryQuery, cashFlowQuery, spendingQuery } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseQuery } from '../errors.ts';
import { balanceHistory, cashFlow, spending } from './repository.ts';

export function reportRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/cash-flow', (c) => c.json(cashFlow(db, parseQuery(c, cashFlowQuery))))
    .get('/spending', (c) => c.json(spending(db, parseQuery(c, spendingQuery))))
    .get('/balance-history', (c) => c.json(balanceHistory(db, parseQuery(c, balanceHistoryQuery))));
}
