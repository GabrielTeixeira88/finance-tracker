import type { DatabaseSync } from 'node:sqlite';
import { createTransferInput, updateTransferInput } from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseBody } from '../errors.ts';
import { createTransfer, deleteTransfer, getTransfer, updateTransfer } from './repository.ts';

export function transferRoutes(db: DatabaseSync) {
  return new Hono()
    .post('/', async (c) => {
      const input = await parseBody(c, createTransferInput);
      return c.json(createTransfer(db, input), 201);
    })
    .get('/:id', (c) => c.json(getTransfer(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateTransferInput);
      return c.json(updateTransfer(db, c.req.param('id'), changes));
    })
    .delete('/:id', (c) => {
      deleteTransfer(db, c.req.param('id'));
      return c.body(null, 204);
    });
}
