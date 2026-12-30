import type { DatabaseSync } from 'node:sqlite';
import {
  type ActivityEntry,
  type ActivityType,
  type Currency,
  type Holding,
  hasSaneValue,
  holdingsOf,
  Money,
  OversoldError,
} from '@finance-tracker/core';
import { AppError } from '../errors.ts';

interface EntryRow {
  account_id: string;
  asset_id: string;
  type: string;
  date: string;
  currency: string;
  quantity_units: bigint | null;
  amount_micros: bigint;
  fees_micros: bigint;
}

/** What was done with one asset, or with them all, up to a day, oldest first. */
export function readEntries(
  db: DatabaseSync,
  { assetId = null, date = null }: { assetId?: string | null; date?: string | null },
): ActivityEntry[] {
  const rows = db
    .prepare(
      `SELECT account_id, asset_id, type, date, currency, quantity_units, amount_micros, fees_micros
       FROM investment_activity
       WHERE asset_id IS NOT NULL AND (:assetId IS NULL OR asset_id = :assetId)
         AND (:date IS NULL OR date <= :date)
       ORDER BY date, id`,
    )
    .all({ assetId, date }) as unknown as EntryRow[];
  return rows.map((row) => ({
    accountId: row.account_id,
    assetId: row.asset_id,
    type: row.type as ActivityType,
    date: row.date,
    quantity: row.quantity_units,
    amount: Money.fromMicros(row.amount_micros, row.currency as Currency),
    fees: Money.fromMicros(row.fees_micros, row.currency as Currency),
  }));
}

/**
 * Refuses a change that leaves an asset's history impossible: selling more than was held, or a
 * price that makes a position worth more than can be added up. It runs after the change, inside
 * its database transaction, which the error undoes.
 */
export function checkHistory(db: DatabaseSync, assetId: string): void {
  let holdings: Holding[];
  try {
    holdings = holdingsOf(readEntries(db, { assetId }));
  } catch (error) {
    if (!(error instanceof OversoldError)) throw error;
    throw new AppError(422, 'oversold', 'This would sell more than was held');
  }
  const { micros } = db
    .prepare('SELECT MAX(price_micros) AS micros FROM asset_price WHERE asset_id = ?')
    .get(assetId) as { micros: bigint | null };
  for (const { bought, lastTrade } of holdings) {
    const { price } = lastTrade;
    const highest = Money.fromMicros(micros ?? 0n, price.currency);
    if (!hasSaneValue(price, bought) || !hasSaneValue(highest, bought)) {
      throw new AppError(422, 'value_too_large', 'The position would be worth too much');
    }
  }
}
