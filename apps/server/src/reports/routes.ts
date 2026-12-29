import type { DatabaseSync } from 'node:sqlite';
import { cashFlowQuery, dailyCashFlowQuery, spendingQuery } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseQuery } from '../errors.ts';
import { cashFlow, dailyCashFlow, spending } from './repository.ts';

export function reportRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/cash-flow', (c) => c.json(cashFlow(db, parseQuery(c, cashFlowQuery))))
    .get('/daily-cash-flow', (c) => c.json(dailyCashFlow(db, parseQuery(c, dailyCashFlowQuery))))
    .get('/spending', (c) => c.json(spending(db, parseQuery(c, spendingQuery))));
}
