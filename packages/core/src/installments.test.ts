import { describe, expect, it } from 'vitest';
import { billMonthOf, installmentPurchases, parseInstallment } from './cards.ts';
import { canSplit, createInstallmentsInput, splitAmount, splitPurchase } from './installments.ts';
import { Money } from './money.ts';
import { addMonths } from './months.ts';

const brl = (amount: string) => Money.parse(amount, 'BRL');
const amounts = (parts: Money[]) => parts.map((part) => part.toDecimalString());

describe('splitAmount', () => {
  it('splits evenly when it can', () => {
    expect(amounts(splitAmount(brl('-90'), 3))).toEqual(['-30.00', '-30.00', '-30.00']);
  });

  it('puts what is left over in the first part', () => {
    expect(amounts(splitAmount(brl('-100'), 3))).toEqual(['-33.34', '-33.33', '-33.33']);
    expect(amounts(splitAmount(brl('1000'), 12)).slice(0, 2)).toEqual(['83.37', '83.33']);
  });

  it.each([
    ['-0.02', 2],
    ['-1234.57', 7],
    ['-99999999.99', 48],
  ])('adds up to exactly %s in %i', (amount, count) => {
    const parts = splitAmount(brl(amount), count);
    expect(parts).toHaveLength(count);
    expect(parts.every((part) => part.fitsCurrencyDecimals() && part.isNegative())).toBe(true);
    expect(Money.sum(parts, 'BRL').equals(brl(amount))).toBe(true);
  });

  it('needs at least a centavo for each part', () => {
    expect(canSplit(brl('-0.03'), 3)).toBe(true);
    expect(canSplit(brl('-0.02'), 3)).toBe(false);
  });
});

describe('splitPurchase', () => {
  const purchase = { date: '2026-12-07', amount: brl('-100'), description: 'Loja', count: 3 };
  const dates = (date: string, count: number, days: Parameters<typeof splitPurchase>[1] = null) =>
    splitPurchase({ ...purchase, date, count }, days).map((part) => part.date);

  it('describes each part, a month apart', () => {
    const parts = splitPurchase(purchase, null);
    expect(parts.map(({ date, description }) => [date, description])).toEqual([
      ['2026-12-07', 'Loja - Parcela 1/3'],
      ['2027-01-07', 'Loja - Parcela 2/3'],
      ['2027-02-07', 'Loja - Parcela 3/3'],
    ]);
  });

  it('does not repeat a part that was typed', () => {
    const [first] = splitPurchase({ ...purchase, description: 'Loja - Parcela 1/3' }, null);
    expect(first?.description).toBe('Loja - Parcela 1/3');
  });

  it('uses the last day of shorter months', () => {
    expect(dates('2026-12-31', 4)).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
  });

  it('puts one part in each bill, whatever the days', () => {
    const wrong: string[] = [];
    for (let closingDay = 1; closingDay <= 31; closingDay++) {
      for (const dueDay of [1, 10, 31]) {
        for (const day of ['01', '15', '28', '29', '30', '31']) {
          const days = { closingDay, dueDay };
          const months = dates(`2027-01-${day}`, 14, days).map((date) => billMonthOf(days, date));
          const expected = months.map((_, later) => addMonths(months[0] ?? '', later));
          if (months.join() !== expected.join()) wrong.push(`${closingDay} ${dueDay} ${day}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('is read back as one purchase', () => {
    const parts = splitPurchase(purchase, { closingDay: 28, dueDay: 5 });
    expect(parts.map(({ description }) => parseInstallment(description)?.number)).toEqual([
      1, 2, 3,
    ]);
    const purchases = installmentPurchases(
      { closingDay: 28, dueDay: 5 },
      parts.map((part) => ({ ...part, categoryId: null })),
      '2026-12-07',
    );
    expect(purchases).toMatchObject([
      { name: 'Loja', number: 1, count: 3, remaining: [{ posted: true }, { posted: true }] },
    ]);
  });
});

describe('createInstallmentsInput', () => {
  const input = {
    accountId: 'card',
    date: '2026-12-07',
    amount: { amount: '-100.00', currency: 'BRL' },
    description: ' Loja ',
    count: 3,
  };
  const paths = (changes: object) =>
    createInstallmentsInput
      .safeParse({ ...input, ...changes })
      .error?.issues.map(({ path }) => path.join('.'));

  it('accepts a purchase', () => {
    expect(createInstallmentsInput.parse(input)).toMatchObject({
      description: 'Loja',
      categoryId: null,
      count: 3,
    });
  });

  it('refuses what cannot be split', () => {
    expect(paths({ count: 1 })).toEqual(['count']);
    expect(paths({ count: 49 })).toEqual(['count']);
    expect(paths({ description: ' ' })).toEqual(['description']);
    expect(paths({ amount: { amount: '100.00', currency: 'BRL' } })).toEqual(['amount']);
    expect(paths({ amount: { amount: '-0.02', currency: 'BRL' } })).toEqual(['amount']);
    expect(paths({ date: '2999-11-07' })).toEqual(['date']);
  });
});
