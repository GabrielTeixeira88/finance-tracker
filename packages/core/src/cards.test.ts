import { describe, expect, it } from 'vitest';
import {
  billDates,
  billMonthOf,
  type CardExpense,
  cardStatement,
  installmentPurchases,
  parseInstallment,
} from './cards.ts';
import { Money } from './money.ts';
import type { TransactionKind } from './transactions.ts';

const brl = (amount: string) => Money.parse(amount, 'BRL');
/** Closes on the 3rd and is due on the 12th. */
const DAYS = { closingDay: 3, dueDay: 12 };
const TODAY = '2026-12-21';

describe('billDates', () => {
  it('goes from one closing day to the day before the next', () => {
    expect(billDates(DAYS, '2026-12')).toEqual({
      from: '2026-11-03',
      to: '2026-12-02',
      closingDate: '2026-12-03',
      dueDate: '2026-12-12',
    });
  });

  it('closes the month before when the due day comes first', () => {
    expect(billDates({ closingDay: 28, dueDay: 5 }, '2027-01')).toEqual({
      from: '2026-11-28',
      to: '2026-12-27',
      closingDate: '2026-12-28',
      dueDate: '2027-01-05',
    });
  });

  it('uses the last day of shorter months', () => {
    expect(billDates({ closingDay: 31, dueDay: 10 }, '2027-03')).toEqual({
      from: '2027-01-31',
      to: '2027-02-27',
      closingDate: '2027-02-28',
      dueDate: '2027-03-10',
    });
  });
});

describe('billMonthOf', () => {
  it('puts every day in the bill whose days include it', () => {
    for (const days of [DAYS, { closingDay: 28, dueDay: 5 }, { closingDay: 31, dueDay: 10 }]) {
      for (const date of ['2026-12-02', '2026-12-03', '2026-12-28', '2027-02-28', '2028-02-29']) {
        const { from, to } = billDates(days, billMonthOf(days, date));
        expect([from <= date, date <= to], `${date} closing on ${days.closingDay}`).toEqual([
          true,
          true,
        ]);
      }
    }
  });

  it('puts purchases on the closing day in the next bill', () => {
    expect(billMonthOf(DAYS, '2026-12-02')).toBe('2026-12');
    expect(billMonthOf(DAYS, '2026-12-03')).toBe('2027-01');
  });
});

describe('parseInstallment', () => {
  it('reads the ways banks write it', () => {
    const read = { name: 'Loja Fictícia', number: 3, count: 10 };
    for (const text of [
      'Loja Fictícia - Parcela 3/10',
      'Loja Fictícia PARC 03/10',
      'Loja Fictícia parc.03/10',
      'Loja Fictícia (Parcela 3 de 10)',
      'Parcela 3/10 Loja Fictícia',
    ]) {
      expect(parseInstallment(text), text).toEqual(read);
    }
    expect(parseInstallment('Parcela 1/2')).toMatchObject({ name: 'Parcela 1/2' });
  });

  it('leaves out dates and parts that cannot be', () => {
    for (const text of [
      'Loja Fictícia 03/10',
      'Loja - Parcela 4/3',
      'Loja - Parcela 0/3',
      'Loja - Parcela 1/1',
      'Parcela do financiamento',
      '',
    ]) {
      expect(parseInstallment(text), text).toBeNull();
    }
  });
});

const part = (date: string, description: string, amount = '-100'): CardExpense => ({
  date,
  description,
  amount: brl(amount),
  categoryId: null,
});

describe('installmentPurchases', () => {
  const read = (...expenses: CardExpense[]) => installmentPurchases(DAYS, expenses, TODAY);
  const summary = (...expenses: CardExpense[]) =>
    read(...expenses).map(({ name, number, count, remaining }) => [
      `${name} ${number}/${count}`,
      ...remaining.map((one) => `${one.number} ${one.month}${one.posted ? ' posted' : ''}`),
    ]);

  it('expects the parts after the last one charged, on the same day', () => {
    const [sofa] = read(
      part('2026-11-04', 'Sofá - Parcela 1/4', '-412.51'),
      part('2026-12-04', 'Sofá - Parcela 2/4', '-412.50'),
    );

    expect(sofa).toMatchObject({ name: 'Sofá', number: 2, count: 4, amount: { amount: '412.50' } });
    expect(sofa?.remaining).toEqual([
      {
        number: 3,
        date: '2027-01-04',
        month: '2027-02',
        amount: { amount: '412.50', currency: 'BRL' },
        posted: false,
      },
      expect.objectContaining({ number: 4, date: '2027-02-04', month: '2027-03' }),
    ]);
  });

  it('tells apart purchases of the same store by when they started', () => {
    expect(
      summary(
        part('2026-11-04', 'Loja - Parcela 1/3'),
        part('2026-12-04', 'Loja - Parcela 1/3'),
        part('2026-12-04', 'LOJA - PARCELA 2/3'),
      ),
    ).toEqual([
      ['Loja 2/3', '3 2027-02'],
      ['Loja 1/3', '2 2027-02', '3 2027-03'],
    ]);
  });

  it('follows a purchase whose part came a few days early', () => {
    expect(
      summary(part('2026-11-04', 'Loja - Parcela 1/3'), part('2026-12-02', 'Loja - Parcela 2/3')),
    ).toEqual([['Loja 2/3', '3 2027-01']]);
  });

  it('expects in the open bill a part that has not arrived yet', () => {
    expect(summary(part('2026-11-20', 'Loja - Parcela 2/3'))).toEqual([['Loja 2/3', '3 2027-01']]);
  });

  it('uses parts already entered for later days', () => {
    expect(
      summary(
        part('2026-12-10', 'Loja - Parcela 1/3'),
        part('2027-01-10', 'Loja - Parcela 2/3'),
        part('2027-02-10', 'Loja - Parcela 3/3'),
      ),
    ).toEqual([['Loja 1/3', '2 2027-02 posted', '3 2027-03 posted']]);
  });

  it('keeps a purchase in the bill of its last part, and forgets it after', () => {
    expect(summary(part('2026-12-04', 'Loja - Parcela 3/3'))).toEqual([['Loja 3/3']]);
    expect(summary(part('2026-11-04', 'Loja - Parcela 3/3'))).toEqual([]);
  });

  it('forgets purchases whose parts stopped arriving', () => {
    expect(summary(part('2026-10-10', 'Loja - Parcela 2/10'))).toEqual([]);
  });
});

describe('cardStatement', () => {
  type Entry = [date: string, kind: TransactionKind, amount: string];
  function statement(entries: Entry[], { limit = null as string | null, date = TODAY } = {}) {
    const expenses = entries
      .filter(([, kind]) => kind === 'expense')
      .map(([date, , amount]) => part(date, 'Loja', amount));
    return cardStatement(
      {
        accountId: 'card',
        currency: 'BRL',
        terms: { ...DAYS, limit: limit === null ? null : brl(limit).toJSON() },
      },
      entries.map(([date, kind, amount]) => ({ date, kind, amount: brl(amount) })),
      installmentPurchases(DAYS, expenses, date),
      date,
    );
  }
  const bills = (...args: Parameters<typeof statement>) =>
    statement(...args).bills.map(({ month, status, total, unpaid, paidOn }) =>
      [month, status, total.amount, unpaid.amount, paidOn].filter(Boolean).join(' '),
    );

  it('adds up each bill, less refunds, and never counts the payments', () => {
    expect(
      bills([
        ['2026-11-10', 'expense', '-300'],
        ['2026-12-02', 'expense', '-200'],
        ['2026-12-03', 'expense', '-80'],
        ['2026-12-05', 'income', '30'],
        ['2026-12-10', 'transfer', '500'],
      ]),
    ).toEqual([
      '2026-12 paid 500.00 0.00 2026-12-10',
      '2027-01 open 50.00 50.00',
      '2027-02 future 0.00 0.00',
    ]);
  });

  it('is closed until the due day passes, then overdue, for what is left', () => {
    const entries: Entry[] = [
      ['2026-11-10', 'expense', '-300'],
      ['2026-12-05', 'transfer', '100'],
    ];
    expect(bills(entries, { date: '2026-12-12' })[0]).toBe('2026-12 closed 300.00 200.00');
    expect(bills(entries, { date: '2026-12-13' })[0]).toBe('2026-12 overdue 300.00 200.00');
  });

  it('pays the oldest bill first', () => {
    expect(
      bills([
        ['2026-10-10', 'expense', '-300'],
        ['2026-11-10', 'expense', '-200'],
        ['2026-12-10', 'transfer', '400'],
      ]).slice(0, 2),
    ).toEqual(['2026-11 paid 300.00 0.00 2026-12-10', '2026-12 overdue 200.00 100.00']);
  });

  it('counts what was paid before a bill closed', () => {
    expect(
      bills([
        ['2026-10-10', 'expense', '-300'],
        ['2026-11-10', 'transfer', '300'],
        ['2026-11-20', 'expense', '-200'],
        ['2026-12-03', 'transfer', '50'],
        ['2026-12-05', 'expense', '-90'],
        ['2026-12-08', 'transfer', '180'],
      ]),
    ).toEqual([
      '2026-11 paid 300.00 0.00 2026-11-10',
      '2026-12 paid 200.00 0.00 2026-12-08',
      '2027-01 open 90.00 60.00',
      '2027-02 future 0.00 0.00',
    ]);
  });

  it('does not take the payment of a bill it never saw for the next one', () => {
    // The first bill is known from the 20th on, and its payment also covers what came before.
    expect(
      bills([
        ['2026-10-05', 'transfer', '900'],
        ['2026-10-20', 'expense', '-100'],
        ['2026-11-10', 'transfer', '750'],
        ['2026-11-15', 'expense', '-200'],
      ]).slice(0, 2),
    ).toEqual(['2026-11 paid 100.00 0.00 2026-11-10', '2026-12 overdue 200.00 200.00']);
  });

  it('covers an opening balance before any bill', () => {
    const entries: Entry[] = [
      ['2026-11-01', 'opening_balance', '-1000'],
      ['2026-11-20', 'expense', '-200'],
      ['2026-12-05', 'transfer', '1100'],
    ];
    expect(bills(entries)[0]).toBe('2026-12 overdue 200.00 100.00');
    expect(statement(entries, { limit: '5000' }).available?.amount).toBe('4900.00');
  });

  it('takes what is owed and every installment from the limit', () => {
    const { available } = cardStatement(
      {
        accountId: 'card',
        currency: 'BRL',
        terms: { ...DAYS, limit: brl('1000').toJSON() },
      },
      [{ date: '2026-12-04', kind: 'expense', amount: brl('-100') }],
      installmentPurchases(DAYS, [part('2026-12-04', 'Sofá - Parcela 1/4')], TODAY),
      TODAY,
    );
    expect(available?.amount).toBe('600.00');
  });

  it('lists the bills that installments are already in', () => {
    const { bills: listed, openMonth } = cardStatement(
      { accountId: 'card', currency: 'BRL', terms: { ...DAYS, limit: null } },
      [{ date: '2026-12-04', kind: 'expense', amount: brl('-100') }],
      installmentPurchases(DAYS, [part('2026-12-04', 'Sofá - Parcela 1/4')], TODAY),
      TODAY,
    );
    expect(openMonth).toBe('2027-01');
    expect(listed.map(({ month, expected }) => [month, expected.amount])).toEqual([
      ['2027-01', '0.00'],
      ['2027-02', '100.00'],
      ['2027-03', '100.00'],
      ['2027-04', '100.00'],
    ]);
  });

  it('has an open bill before anything was bought', () => {
    expect(bills([])).toEqual(['2027-01 open 0.00 0.00', '2027-02 future 0.00 0.00']);
  });
});
