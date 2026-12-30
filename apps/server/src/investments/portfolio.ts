import type { DatabaseSync } from 'node:sqlite';
import {
  type ClosedPosition,
  type Currency,
  closedPositionOf,
  holdingsOf,
  Money,
  type MoneyJSON,
  type Portfolio,
  type Position,
  positionOf,
} from '@finance-tracker/core';
import { listAccounts } from '../accounts/repository.ts';
import { listBalances } from '../transactions/repository.ts';
import { readEntries } from './history.ts';

/** The last price typed for each asset up to a day. */
function pricesOn(db: DatabaseSync, date: string) {
  // SQLite takes the other columns from the row that has the MAX.
  const rows = db
    .prepare(
      `SELECT asset_id, currency, price_micros, MAX(date) AS date FROM asset_price
       WHERE date <= ? GROUP BY asset_id`,
    )
    .all(date) as unknown as {
    asset_id: string;
    currency: string;
    price_micros: bigint;
    date: string;
  }[];
  return new Map(
    rows.map((row) => [
      row.asset_id,
      { date: row.date, price: Money.fromMicros(row.price_micros, row.currency as Currency) },
    ]),
  );
}

/** Everything invested on `date`: the positions, those closed by then and the accounts' cash. */
export function getPortfolio(db: DatabaseSync, date: string): Portfolio {
  const holdings = holdingsOf(readEntries(db, { date }));
  const prices = pricesOn(db, date);
  const positions: Position[] = [];
  const closed: ClosedPosition[] = [];
  for (const holding of holdings) {
    if (holding.closedOn) closed.push(closedPositionOf(holding, holding.closedOn));
    else positions.push(positionOf(holding, prices.get(holding.assetId) ?? null));
  }

  const accounts = listAccounts(db, { includeArchived: true }).filter(
    ({ type }) => type === 'investment',
  );
  const balances = new Map(
    listBalances(db, date).map(({ accountId, balance }) => [accountId, balance]),
  );
  const cash = accounts.flatMap(({ id, currency, archived }) => {
    const balance = balances.get(id) ?? Money.zero(currency).toJSON();
    return archived && Money.fromJSON(balance).isZero() ? [] : [{ accountId: id, balance }];
  });

  const currencies = new Set(
    [...positions.map(({ value }) => value), ...cash.map((c) => c.balance)].map(
      (money) => money.currency,
    ),
  );
  const totals = [...currencies].map((currency) => {
    const sum = (amounts: MoneyJSON[]) =>
      Money.sum(
        amounts.filter((amount) => amount.currency === currency).map(Money.fromJSON),
        currency,
      );
    return {
      currency,
      value: sum([
        ...positions.map((one) => one.value),
        ...cash.map((one) => one.balance),
      ]).toJSON(),
      cost: sum(positions.map((one) => one.cost)).toJSON(),
      income: sum(positions.map((one) => one.income)).toJSON(),
      totalReturn: sum(positions.map((one) => one.totalReturn)).toJSON(),
    };
  });

  return {
    positions: positions.toSorted((a, b) =>
      Money.fromJSON(b.value).compare(Money.fromJSON(a.value)),
    ),
    closed: closed.toSorted((a, b) =>
      a.closedOn < b.closedOn ? 1 : a.closedOn > b.closedOn ? -1 : 0,
    ),
    cash,
    totals,
  };
}
