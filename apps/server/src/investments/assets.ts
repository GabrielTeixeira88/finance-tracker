import type { DatabaseSync } from 'node:sqlite';
import type {
  Asset,
  AssetChanges,
  AssetClass,
  AssetPrice,
  Currency,
  Money,
  NewAsset,
} from '@finance-tracker/core';
import { guardUnique } from '../db/errors.ts';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, notFound } from '../errors.ts';
import { checkHistory } from './history.ts';

interface AssetRow {
  id: string;
  code: string;
  name: string;
  class: string;
  currency: string;
  created_at: string;
  updated_at: string;
}

const SELECT = 'SELECT id, code, name, class, currency, created_at, updated_at FROM asset';

const toAsset = (row: AssetRow): Asset => ({
  id: row.id,
  code: row.code,
  name: row.name,
  // Only classes and currencies the app knows are stored.
  class: row.class as AssetClass,
  currency: row.currency as Currency,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const codeTaken = () =>
  new AppError(409, 'asset_code_taken', 'An asset with this code already exists');

/** Every asset, by code. */
export function listAssets(db: DatabaseSync): Asset[] {
  const rows = db.prepare(`${SELECT} ORDER BY code COLLATE NOCASE`).all();
  return (rows as unknown as AssetRow[]).map(toAsset);
}

export function getAsset(db: DatabaseSync, id: string): Asset {
  const row = db.prepare(`${SELECT} WHERE id = ?`).get(id) as AssetRow | undefined;
  if (!row) throw notFound('Asset');
  return toAsset(row);
}

export function createAsset(db: DatabaseSync, input: NewAsset, now = new Date()): Asset {
  const id = newId();
  const timestamp = now.toISOString();
  guardUnique(
    () =>
      db
        .prepare(
          `INSERT INTO asset (id, code, name, class, currency, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'BRL', ?, ?)`,
        )
        .run(id, input.code, input.name, input.class, timestamp, timestamp),
    codeTaken,
  );
  return getAsset(db, id);
}

export function updateAsset(
  db: DatabaseSync,
  id: string,
  changes: AssetChanges,
  now = new Date(),
): Asset {
  const { code, name, class: assetClass } = { ...getAsset(db, id), ...withoutMissing(changes) };
  guardUnique(
    () =>
      db
        .prepare('UPDATE asset SET code = ?, name = ?, class = ?, updated_at = ? WHERE id = ?')
        .run(code, name, assetClass, now.toISOString(), id),
    codeTaken,
  );
  return getAsset(db, id);
}

/** Deletes an asset and its prices. One with activities is part of the history, and stays. */
export function deleteAsset(db: DatabaseSync, id: string): void {
  getAsset(db, id);
  atomically(db, () => {
    if (db.prepare('SELECT 1 FROM investment_activity WHERE asset_id = ? LIMIT 1').get(id)) {
      throw new AppError(409, 'asset_in_use', 'The asset has activities');
    }
    db.prepare('DELETE FROM asset_price WHERE asset_id = ?').run(id);
    db.prepare('DELETE FROM asset WHERE id = ?').run(id);
  });
}

/** Saves what one of the asset was worth on a day, in place of what was typed for that day. */
export function saveAssetPrice(
  db: DatabaseSync,
  assetId: string,
  date: string,
  price: Money,
): AssetPrice {
  const { currency } = getAsset(db, assetId);
  if (price.currency !== currency) {
    throw new AppError(422, 'currency_mismatch', 'The price is not in the asset’s currency');
  }
  return atomically(db, () => {
    db.prepare(
      `INSERT INTO asset_price (asset_id, currency, date, price_micros) VALUES (?, ?, ?, ?)
       ON CONFLICT (asset_id, date) DO UPDATE SET price_micros = excluded.price_micros`,
    ).run(assetId, currency, date, price.micros);
    checkHistory(db, assetId);
    return { assetId, date, price: price.toJSON() };
  });
}

export function deleteAssetPrice(db: DatabaseSync, assetId: string, date: string): void {
  const { changes } = db
    .prepare('DELETE FROM asset_price WHERE asset_id = ? AND date = ?')
    .run(assetId, date);
  if (Number(changes) === 0) throw notFound('Price');
}

/** The fields a request has, so that spreading them over a record keeps the others. */
export function withoutMissing<T extends object>(changes: T) {
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}
