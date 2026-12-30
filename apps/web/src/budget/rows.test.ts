import type { CategoryBudget } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { budgetRows } from './rows.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

function budget(categoryId: string, target: string | null, spent: string, left: string | null) {
  return {
    categoryId,
    target: target === null ? null : brl(target),
    onlyThisMonth: false,
    rolloverSince: null,
    carried: null,
    spent: brl(spent),
    left: left === null ? null : brl(left),
  } satisfies CategoryBudget;
}

describe('budgetRows', () => {
  it('lists what is over first, then what is closest to its target, then what has none', () => {
    const rows = budgetRows([
      budget('unused', '100', '0', '100'),
      budget('none-spent', null, '-10', null),
      budget('half', '1000', '-500', '500'),
      budget('none-more', null, '-20', null),
      budget('over', '100', '-101', '-1'),
      budget('nearly', '10', '-9', '1'),
      budget('zero-target', '0', '-5', '-5'),
      budget('none-unused', null, '0', null),
    ]);

    expect(rows.map((row) => row.categoryId)).toEqual([
      'zero-target',
      'over',
      'nearly',
      'half',
      'unused',
      'none-more',
      'none-spent',
    ]);
  });

  it('counts what was carried as available', () => {
    const [row] = budgetRows([
      { ...budget('mercado', '100', '-120', '10'), carried: brl('30'), rolloverSince: '2026-10' },
    ]);

    expect(row?.available?.toJSON()).toEqual(brl('130.00'));
    expect(row?.over).toBe(false);
  });
});
