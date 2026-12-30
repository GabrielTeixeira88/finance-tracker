import type { DatabaseSync } from 'node:sqlite';
import {
  createCategoryRuleInput,
  ruleMatchesQuery,
  updateCategoryRuleInput,
} from '@finance-tracker/core';
import { Hono } from 'hono';
import { parseBody, parseQuery } from '../errors.ts';
import {
  createCategoryRule,
  deleteCategoryRule,
  listCategoryRules,
  previewRule,
  updateCategoryRule,
} from './repository.ts';

export function categoryRuleRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => c.json(listCategoryRules(db)))
    .get('/matches', (c) => c.json(previewRule(db, parseQuery(c, ruleMatchesQuery))))
    .post('/', async (c) => {
      const input = await parseBody(c, createCategoryRuleInput);
      return c.json(createCategoryRule(db, input), 201);
    })
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateCategoryRuleInput);
      return c.json(updateCategoryRule(db, c.req.param('id'), changes));
    })
    .delete('/:id', (c) => {
      deleteCategoryRule(db, c.req.param('id'));
      return c.body(null, 204);
    });
}
