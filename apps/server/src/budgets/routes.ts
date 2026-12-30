import type { DatabaseSync } from 'node:sqlite';
import { isoMonth, updateBudgetInput } from '@finance-tracker/core';
import { type Context, Hono } from 'hono';
import { invalidInput, parseBody } from '../errors.ts';
import { getBudget, updateBudget } from './repository.ts';

function monthParam(c: Context): string {
  const month = isoMonth.safeParse(c.req.param('month'));
  if (month.success) return month.data;
  throw invalidInput(month.error.issues.map((issue) => ({ ...issue, path: ['month'] })));
}

export function budgetRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/:month', (c) => c.json(getBudget(db, monthParam(c))))
    .patch('/:month', async (c) => {
      const month = monthParam(c);
      return c.json(updateBudget(db, month, await parseBody(c, updateBudgetInput)));
    });
}
