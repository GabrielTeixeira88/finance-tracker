import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ActivityType } from './investments.ts';
import { Money } from './money.ts';
import {
  type ActivityEntry,
  closedPositionOf,
  type Holding,
  holdingsOf,
  OversoldError,
  positionOf,
} from './positions.ts';
import { parseQuantity } from './quantity.ts';

const brl = (amount: string) => Money.parse(amount, 'BRL');

/** Such as ['2026-01-05', 'buy', '100', '1000', '5'] for 100 at 10.00, with 5.00 in fees. */
type Row = [
  date: string,
  type: ActivityType,
  quantity: string | null,
  amount: string,
  fees?: string,
];

const entry = ([date, type, quantity, amount, fees = '0']: Row): ActivityEntry => ({
  accountId: 'broker',
  assetId: 'xsan3',
  date,
  type,
  quantity: quantity === null ? null : parseQuantity(quantity),
  amount: brl(amount),
  fees: brl(fees),
});
const holdings = (rows: Row[]) => holdingsOf(rows.map(entry));
const only = (rows: Row[]) => holdings(rows)[0] as Holding;

describe('holdingsOf', () => {
  it('averages the cost of the purchases, with their fees', () => {
    const position = positionOf(
      only([
        ['2026-01-05', 'buy', '100', '1000', '5'],
        ['2026-02-05', 'buy', '100', '1200', '5'],
      ]),
      null,
    );
    expect(position).toMatchObject({
      quantity: '200',
      openedOn: '2026-01-05',
      cost: { amount: '2210.00' },
      averagePrice: { amount: '11.05' },
    });
  });

  it('keeps the average cost when part is sold', () => {
    const holding = only([
      ['2026-01-05', 'buy', '100', '1000'],
      ['2026-02-05', 'buy', '100', '1200'],
      ['2026-03-05', 'sell', '50', '700', '10'],
    ]);
    const position = positionOf(holding, null);
    expect(position.quantity).toBe('150');
    expect(position.cost.amount).toBe('1650.00');
    expect(position.averagePrice.amount).toBe('11.00');
    // 690 received for what had cost 550.
    expect(position.realized.amount).toBe('140.00');
  });

  it('closes when everything is sold, and opens another when bought again', () => {
    const [first, second] = holdings([
      ['2026-01-05', 'buy', '3', '100'],
      ['2026-02-05', 'sell', '1', '40'],
      ['2026-03-05', 'sell', '2', '90'],
      ['2026-04-05', 'dividend', null, '7'],
      ['2026-05-05', 'buy', '10', '300'],
    ]);
    expect(first?.cost.isZero()).toBe(true);
    expect(closedPositionOf(first as Holding, first?.closedOn ?? '')).toMatchObject({
      openedOn: '2026-01-05',
      closedOn: '2026-03-05',
      quantity: '3',
      cost: { amount: '100.00' },
      proceeds: { amount: '130.00' },
      result: { amount: '30.00' },
      income: { amount: '7.00' },
    });
    expect(second).toMatchObject({ openedOn: '2026-05-05', closedOn: null });
  });

  it('refuses to sell more than was held that day', () => {
    expect(() =>
      holdings([
        ['2026-01-05', 'buy', '10', '100'],
        ['2026-02-05', 'sell', '11', '120'],
      ]),
    ).toThrow(OversoldError);
    expect(() =>
      holdings([
        ['2026-02-05', 'buy', '10', '100'],
        ['2026-01-05', 'sell', '10', '120'],
      ]),
    ).toThrow(OversoldError);
  });

  it('puts purchases before sales on the same day', () => {
    const holding = only([
      ['2026-01-05', 'sell', '10', '120'],
      ['2026-01-05', 'buy', '10', '100'],
    ]);
    expect(holding.closedOn).toBe('2026-01-05');
  });

  it('keeps each account apart', () => {
    const other = { ...entry(['2026-01-05', 'buy', '5', '50']), accountId: 'other' };
    expect(holdingsOf([entry(['2026-01-05', 'buy', '10', '100']), other])).toHaveLength(2);
  });

  it('never loses a millionth of what was paid', () => {
    const quantity = fc.bigInt({ min: 10n ** 6n, max: 10n ** 12n });
    const cents = fc.bigInt({ min: 1n, max: 10n ** 10n });
    fc.assert(
      fc.property(
        fc.array(fc.tuple(quantity, cents), { minLength: 1, maxLength: 8 }),
        fc.array(fc.integer({ min: 1, max: 99 }), { maxLength: 6 }),
        (purchases, sales) => {
          const base = { accountId: 'a', assetId: 'b', fees: brl('0') };
          const amount = (value: bigint) => Money.fromMicros(value * 10_000n, 'BRL');
          const entries: ActivityEntry[] = purchases.map(([units, value]) => ({
            ...base,
            type: 'buy',
            date: '2026-01-01',
            quantity: units,
            amount: amount(value),
          }));
          let held = purchases.reduce((total, [units]) => total + units, 0n);
          for (const percent of sales) {
            const units = (held * BigInt(percent)) / 100n;
            if (units === 0n) continue;
            held -= units;
            entries.push({
              ...base,
              type: 'sell',
              date: '2026-01-02',
              quantity: units,
              amount: amount(1n),
            });
          }
          const [holding] = holdingsOf(entries);
          const paid = purchases.reduce((total, [, value]) => total + value * 10_000n, 0n);
          expect(holding?.quantity).toBe(held);
          expect(holding?.cost.plus(holding.soldCost).micros).toBe(paid);
        },
      ),
    );
  });
});

describe('positionOf', () => {
  const holding = only([
    ['2026-01-05', 'buy', '100', '1000'],
    ['2026-02-10', 'income', null, '12.50'],
    ['2026-02-20', 'fee', null, '2.50'],
  ]);

  it('uses the price of the last trade until another is known', () => {
    expect(positionOf(holding, null)).toMatchObject({
      price: { amount: '10.00' },
      priceDate: '2026-01-05',
      value: { amount: '1000.00' },
      income: { amount: '10.00' },
      totalReturn: { amount: '10.00' },
    });
  });

  it('uses a newer price typed by hand, and not an older one', () => {
    const priced = positionOf(holding, { date: '2026-03-01', price: brl('9.5') });
    expect(priced).toMatchObject({
      priceDate: '2026-03-01',
      value: { amount: '950.00' },
      totalReturn: { amount: '-40.00' },
    });
    const old = positionOf(holding, { date: '2026-01-04', price: brl('1') });
    expect(old.value.amount).toBe('1000.00');
  });
});
