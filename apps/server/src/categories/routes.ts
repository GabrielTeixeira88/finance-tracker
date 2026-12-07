import type { DatabaseSync } from 'node:sqlite';
import { createCategoryInput, isCategoryKind, updateCategoryInput } from '@finance-tracker/core';
import { Hono } from 'hono';
import { AppError, parseBody } from '../errors.ts';
import { createCategory, getCategory, listCategories, updateCategory } from './repository.ts';

export function categoryRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => {
      const kind = c.req.query('kind');
      if (kind !== undefined && !isCategoryKind(kind)) {
        throw new AppError(400, 'invalid_input', 'The request has invalid fields', [
          { path: 'kind', message: 'Expected "expense" or "income"' },
        ]);
      }
      const includeArchived = c.req.query('includeArchived') === 'true';
      return c.json(listCategories(db, { kind, includeArchived }));
    })
    .post('/', async (c) => {
      const input = await parseBody(c, createCategoryInput);
      return c.json(createCategory(db, input), 201);
    })
    .get('/:id', (c) => c.json(getCategory(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateCategoryInput);
      return c.json(updateCategory(db, c.req.param('id'), changes));
    });
}
