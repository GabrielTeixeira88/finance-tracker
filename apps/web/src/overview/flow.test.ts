import type { DailyCashFlow } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { flowIn } from './flow.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });
const day = (date: string, income: string, expenses: string): DailyCashFlow['days'][number] => ({
  date,
  totals: [{ currency: 'BRL', income: brl(income), expenses: brl(expenses) }],
});

describe('flowIn', () => {
  const days = [
    day('2026-11-30', '0.00', '-999.00'),
    day('2026-12-01', '100.00', '-0.10'),
    day('2026-12-29', '0.00', '-0.20'),
    day('2026-12-30', '50.00', '-1.00'),
  ];

  it('adds up both days’ ends and nothing outside them, exactly', () => {
    const { income, spent } = flowIn(days, { from: '2026-12-01', to: '2026-12-29' }, 'BRL');
    expect(income.toDecimalString()).toBe('100.00');
    expect(spent.toDecimalString()).toBe('0.30');
  });

  it('is zero when nothing happened', () => {
    const { income, spent } = flowIn(days, { from: '2026-12-02', to: '2026-12-03' }, 'BRL');
    expect([income.isZero(), spent.isZero()]).toEqual([true, true]);
  });
});
