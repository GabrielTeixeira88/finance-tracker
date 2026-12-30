import type { DatabaseSync } from 'node:sqlite';
import { cardStatementsQuery } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseQuery } from '../errors.ts';
import { listCardStatements } from './repository.ts';

export function cardRoutes(db: DatabaseSync) {
  return new Hono().get('/', (c) =>
    c.json(listCardStatements(db, parseQuery(c, cardStatementsQuery).date)),
  );
}
