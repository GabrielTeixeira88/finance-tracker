import type { FixedBillInMonth, MonthBudget } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { budgetPace } from './pace.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** November has 30 days, which divide R$ 300 evenly. */
function november(target: string, days: [string, string][]): MonthBudget {
  const zero = brl('0');
  return {
    month: '2026-11',
    categories: [
      {
        categoryId: 'home',
        target: brl(target),
        onlyThisMonth: false,
        rolloverSince: null,
        carried: null,
        spent: zero,
        left: zero,
      },
      {
        categoryId: 'unplanned',
        target: null,
        onlyThisMonth: false,
        rolloverSince: null,
        carried: null,
        spent: zero,
        left: null,
      },
    ],
    uncategorized: zero,
    totals: { target: brl(target), spent: zero, left: zero, carried: zero, spentOutside: zero },
    days: days.map(([date, spent]) => ({ date, spent: brl(spent) })),
  };
}

function bill(dueDate: string | null, amount: string, fields: Partial<FixedBillInMonth> = {}) {
  return {
    id: 'rent',
    description: 'Aluguel',
    amount: brl(amount),
    day: 8,
    yearlyMonth: null,
    accountId: 'nubank',
    categoryId: 'home',
    paymentMethod: 'boleto',
    createdAt: '',
    updatedAt: '',
    dueDate,
    payment: null,
    ...fields,
  } satisfies FixedBillInMonth;
}
const paid = (date: string, amount: string) => ({
  payment: { transactionId: 't', date, amount: brl(amount) },
});

const text = ({ under, forecast }: ReturnType<typeof budgetPace>) => [
  under.toDecimalString(),
  forecast.toDecimalString(),
];

describe('budgetPace', () => {
  it('spreads the targets evenly without fixed bills', () => {
    const pace = budgetPace(november('300', [['2026-11-02', '-60']]), [], '2026-11-10');

    expect(pace.planned).toHaveLength(30);
    expect(pace.planned.at(0)?.toDecimalString()).toBe('10.00');
    expect(pace.planned.at(-1)?.toDecimalString()).toBe('300.00');
    expect(pace.spent.map((money) => money.toDecimalString()).slice(0, 3)).toEqual([
      '0.00',
      '60.00',
      '60.00',
    ]);
    expect(pace.spent).toHaveLength(10);
    // 100 planned by day 10; at 6 a day, the month ends with 180.
    expect(text(pace)).toEqual(['40.00', '180.00']);
  });

  it('expects a fixed bill whole on its day, so paying it is not overspending', () => {
    const rent = bill('2026-11-08', '900', paid('2026-11-08', '-900'));
    const budget = november('1200', [
      ['2026-11-02', '-60'],
      ['2026-11-08', '-900'],
    ]);

    const pace = budgetPace(budget, [rent], '2026-11-10');

    expect(pace.planned.at(6)?.toDecimalString()).toBe('70.00');
    expect(pace.planned.at(7)?.toDecimalString()).toBe('980.00');
    // Only the other 60 go on at the same rate.
    expect(text(pace)).toEqual(['40.00', '1080.00']);
  });

  it('adds the bills still to pay to the forecast', () => {
    const pace = budgetPace(
      november('1200', [['2026-11-02', '-60']]),
      [bill('2026-11-20', '900')],
      '2026-11-10',
    );

    expect(text(pace)).toEqual(['40.00', '1080.00']);
  });

  it('leaves out bills not due this month and those outside the targets', () => {
    const pace = budgetPace(
      november('300', []),
      [
        bill(null, '900'),
        bill('2026-11-05', '900', { categoryId: null }),
        bill('2026-11-05', '900', { categoryId: 'unplanned' }),
      ],
      '2026-11-10',
    );

    expect(text(pace)).toEqual(['100.00', '0.00']);
  });

  it('works on the first and last days, and with bills above the targets', () => {
    const rent = bill('2026-11-30', '900');
    const first = budgetPace(november('300', [['2026-11-01', '-10']]), [rent], '2026-11-01');
    expect(text(first)).toEqual(['-10.00', '1200.00']);

    const last = budgetPace(november('300', [['2026-11-01', '-10']]), [rent], '2026-11-30');
    expect(text(last)).toEqual(['890.00', '910.00']);
  });
});
