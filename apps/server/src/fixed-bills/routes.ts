import type { DatabaseSync } from 'node:sqlite';
import { createFixedBillInput, fixedBillsQuery, updateFixedBillInput } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseBody, parseQuery } from '../errors.ts';
import {
  createFixedBill,
  deleteFixedBill,
  getFixedBill,
  listFixedBills,
  updateFixedBill,
} from './repository.ts';

export function fixedBillRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => c.json(listFixedBills(db, parseQuery(c, fixedBillsQuery).month)))
    .post('/', async (c) => {
      const input = await parseBody(c, createFixedBillInput);
      return c.json(createFixedBill(db, input), 201);
    })
    .get('/:id', (c) => c.json(getFixedBill(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateFixedBillInput);
      return c.json(updateFixedBill(db, c.req.param('id'), changes));
    })
    .delete('/:id', (c) => {
      deleteFixedBill(db, c.req.param('id'));
      return c.body(null, 204);
    });
}
