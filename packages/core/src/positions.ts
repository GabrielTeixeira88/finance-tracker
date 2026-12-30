import { z } from 'zod';
import { isoDate } from './inputs.ts';
import type { ActivityType } from './investments.ts';
import { type Currency, Money, type MoneyJSON } from './money.ts';
import { quantityText, unitPrice, valueAt } from './quantity.ts';

// Positions are worked out from the activities and never stored, so correcting an old purchase
// corrects everything after it.

/** An activity as positions are worked out from it, with exact values. */
export interface ActivityEntry {
  accountId: string;
  assetId: string;
  type: ActivityType;
  date: string;
  quantity: bigint | null;
  amount: Money;
  fees: Money;
}

/** An asset held in an account, from the first purchase until all of it is sold. */
export interface Holding {
  accountId: string;
  assetId: string;
  openedOn: string;
  /** The day nothing was left, or null while something is held. */
  closedOn: string | null;
  quantity: bigint;
  /** Everything ever bought in it. */
  bought: bigint;
  /** What is held cost, with its share of the fees: the average cost, as Brazilian taxes use. */
  cost: Money;
  /** What was sold had cost, and what it brought in, less fees. */
  soldCost: Money;
  proceeds: Money;
  /** Dividends and other income, less what was charged on its own. */
  income: Money;
  /** The price of the last purchase or sale, until a newer one is known. */
  lastTrade: { date: string; price: Money };
}

/** More was sold than was held on that day. */
export class OversoldError extends Error {
  override name = 'OversoldError';
  readonly entry: ActivityEntry;

  constructor(entry: ActivityEntry) {
    super('An activity sells more than is held');
    this.entry = entry;
  }
}

/**
 * Follows every purchase and sale in order. On the same day, purchases come first, since only the
 * day is known. Buying again after selling everything starts another holding.
 */
export function holdingsOf(activities: readonly ActivityEntry[]): Holding[] {
  const holdings: Holding[] = [];
  const last = new Map<string, Holding>();
  const order = ({ type }: ActivityEntry) =>
    type === 'opening' ? 0 : type === 'buy' ? 1 : type === 'sell' ? 2 : 3;
  const sorted = activities.toSorted(
    (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || order(a) - order(b),
  );
  for (const entry of sorted) {
    const { accountId, assetId, type, date, quantity, amount, fees } = entry;
    const key = `${accountId} ${assetId}`;
    const current = last.get(key);
    if (type === 'opening' || type === 'buy') {
      if (!quantity) continue;
      const cost = amount.plus(fees);
      const lastTrade = { date, price: unitPrice(amount, quantity) };
      if (current && current.closedOn === null) {
        current.quantity += quantity;
        current.bought += quantity;
        current.cost = current.cost.plus(cost);
        current.lastTrade = lastTrade;
      } else {
        const zero = Money.zero(amount.currency);
        const opened: Holding = {
          accountId,
          assetId,
          openedOn: date,
          closedOn: null,
          quantity,
          bought: quantity,
          cost,
          soldCost: zero,
          proceeds: zero,
          income: zero,
          lastTrade,
        };
        holdings.push(opened);
        last.set(key, opened);
      }
    } else if (type === 'sell') {
      if (!quantity) continue;
      if (!current || current.quantity < quantity) throw new OversoldError(entry);
      const sold = Money.fromMicros(
        (current.cost.micros * quantity) / current.quantity,
        amount.currency,
      );
      current.quantity -= quantity;
      current.cost = current.cost.minus(sold);
      current.soldCost = current.soldCost.plus(sold);
      current.proceeds = current.proceeds.plus(amount.minus(fees));
      current.lastTrade = { date, price: unitPrice(amount, quantity) };
      if (current.quantity === 0n) current.closedOn = date;
    } else if (current) {
      // A dividend may still arrive after everything was sold.
      current.income = type === 'fee' ? current.income.minus(amount) : current.income.plus(amount);
    }
  }
  return holdings;
}

/** An asset held in an account on a day. */
export interface Position {
  accountId: string;
  assetId: string;
  openedOn: string;
  quantity: string;
  /** What it cost, and that for each one. */
  cost: MoneyJSON;
  averagePrice: MoneyJSON;
  /** The last price known, and the day it is from. */
  price: MoneyJSON;
  priceDate: string;
  value: MoneyJSON;
  /** Dividends and other income received, less fees charged on their own. */
  income: MoneyJSON;
  /** What was gained by selling part of it. */
  realized: MoneyJSON;
  /** Everything gained: in the price, by selling part of it and as income. */
  totalReturn: MoneyJSON;
}

/** A position after everything was sold or redeemed. */
export interface ClosedPosition {
  accountId: string;
  assetId: string;
  openedOn: string;
  closedOn: string;
  quantity: string;
  cost: MoneyJSON;
  proceeds: MoneyJSON;
  income: MoneyJSON;
  /** The proceeds less the cost, without the income. */
  result: MoneyJSON;
}

/** The investments on a day. */
export interface Portfolio {
  /** Largest first. */
  positions: Position[];
  /** The last one closed first. */
  closed: ClosedPosition[];
  /** The cash waiting in each investment account that is active or has some. */
  cash: { accountId: string; balance: MoneyJSON }[];
  totals: {
    currency: Currency;
    /** The positions and the cash. */
    value: MoneyJSON;
    /** Of the open positions. */
    cost: MoneyJSON;
    income: MoneyJSON;
    totalReturn: MoneyJSON;
  }[];
}

export const portfolioQuery = z.strictObject({ date: isoDate });

/** Values an open holding by the last price known, typed by hand or paid in a trade. */
export function positionOf(
  holding: Holding,
  observed: { date: string; price: Money } | null,
): Position {
  const { accountId, assetId, openedOn, quantity, cost, soldCost, proceeds, income } = holding;
  const known = observed && observed.date >= holding.lastTrade.date ? observed : holding.lastTrade;
  const value = valueAt(known.price, quantity);
  const realized = proceeds.minus(soldCost);
  return {
    accountId,
    assetId,
    openedOn,
    quantity: quantityText(quantity),
    cost: cost.toJSON(),
    averagePrice: unitPrice(cost, quantity).toJSON(),
    price: known.price.toJSON(),
    priceDate: known.date,
    value: value.toJSON(),
    income: income.toJSON(),
    realized: realized.toJSON(),
    totalReturn: value.minus(cost).plus(realized).plus(income).toJSON(),
  };
}

export function closedPositionOf(holding: Holding, closedOn: string): ClosedPosition {
  const { accountId, assetId, openedOn, bought, soldCost, proceeds, income } = holding;
  return {
    accountId,
    assetId,
    openedOn,
    closedOn,
    quantity: quantityText(bought),
    cost: soldCost.toJSON(),
    proceeds: proceeds.toJSON(),
    income: income.toJSON(),
    result: proceeds.minus(soldCost).toJSON(),
  };
}
