import type { DatabaseSync } from 'node:sqlite';
import {
  assetPriceInput,
  createActivityInput,
  createAssetInput,
  isoDate,
  portfolioQuery,
  updateActivityInput,
  updateAssetInput,
} from '@finance-tracker/core';
import { Hono } from 'hono';
import { invalidInput, parseBody, parseQuery } from '../errors.ts';
import {
  createActivity,
  deleteActivity,
  getActivity,
  listActivities,
  updateActivity,
} from './activities.ts';
import {
  createAsset,
  deleteAsset,
  deleteAssetPrice,
  getAsset,
  listAssets,
  saveAssetPrice,
  updateAsset,
} from './assets.ts';
import { getPortfolio } from './portfolio.ts';

/** The day in a path, such as /assets/…/prices/2026-12-30. */
function dayParam(value: string): string {
  const day = isoDate.safeParse(value);
  if (!day.success) throw invalidInput([{ path: ['date'], message: 'Expected a day' }]);
  return day.data;
}

export function assetRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => c.json(listAssets(db)))
    .post('/', async (c) => c.json(createAsset(db, await parseBody(c, createAssetInput)), 201))
    .get('/:id', (c) => c.json(getAsset(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateAssetInput);
      return c.json(updateAsset(db, c.req.param('id'), changes));
    })
    .delete('/:id', (c) => {
      deleteAsset(db, c.req.param('id'));
      return c.body(null, 204);
    })
    .put('/:id/prices/:date', async (c) => {
      const date = dayParam(c.req.param('date'));
      const { price } = await parseBody(c, assetPriceInput);
      return c.json(saveAssetPrice(db, c.req.param('id'), date, price));
    })
    .delete('/:id/prices/:date', (c) => {
      deleteAssetPrice(db, c.req.param('id'), dayParam(c.req.param('date')));
      return c.body(null, 204);
    });
}

export function activityRoutes(db: DatabaseSync) {
  return new Hono()
    .get('/', (c) => c.json(listActivities(db)))
    .post('/', async (c) => {
      const input = await parseBody(c, createActivityInput);
      return c.json(createActivity(db, input), 201);
    })
    .get('/:id', (c) => c.json(getActivity(db, c.req.param('id'))))
    .patch('/:id', async (c) => {
      const changes = await parseBody(c, updateActivityInput);
      return c.json(updateActivity(db, c.req.param('id'), changes));
    })
    .delete('/:id', (c) => {
      deleteActivity(db, c.req.param('id'));
      return c.body(null, 204);
    });
}

export function portfolioRoutes(db: DatabaseSync) {
  return new Hono().get('/', (c) => c.json(getPortfolio(db, parseQuery(c, portfolioQuery).date)));
}
