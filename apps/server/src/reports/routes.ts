import type { DatabaseSync } from 'node:sqlite';
import { cashFlowQuery } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseQuery } from '../errors.ts';
import { cashFlow } from './repository.ts';

export function reportRoutes(db: DatabaseSync) {
  return new Hono().get('/cash-flow', (c) => c.json(cashFlow(db, parseQuery(c, cashFlowQuery))));
}
