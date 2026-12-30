import { describe, expect, it } from 'vitest';
import { updateBudgetInput } from './budgets.ts';
import { Money } from './money.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });
const paths = (categories: unknown[], scope = 'onward') =>
  updateBudgetInput.safeParse({ scope, categories }).error?.issues.map((issue) => issue.path);

describe('updateBudgetInput', () => {
  it('reads exact targets, no target and a rollover alone', () => {
    const { categories } = updateBudgetInput.parse({
      scope: 'only',
      categories: [
        { categoryId: 'mercado', target: brl('1200.50') },
        { categoryId: 'lazer', target: null, rollover: false },
        { categoryId: 'saude', rollover: true },
      ],
    });

    expect(categories).toEqual([
      { categoryId: 'mercado', target: Money.parse('1200.50', 'BRL') },
      { categoryId: 'lazer', target: null, rollover: false },
      { categoryId: 'saude', rollover: true },
    ]);
  });

  it('accepts a target of zero, a plan to spend nothing', () => {
    expect(paths([{ categoryId: 'lazer', target: brl('0') }])).toBeUndefined();
  });

  it('refuses negative targets, fractions of a cent and JSON numbers', () => {
    expect(paths([{ categoryId: 'lazer', target: brl('-1') }])).toEqual([
      ['categories', 0, 'target', 'amount'],
    ]);
    expect(paths([{ categoryId: 'lazer', target: brl('1.005') }])).toEqual([
      ['categories', 0, 'target', 'amount'],
    ]);
    expect(paths([{ categoryId: 'lazer', target: { amount: 10, currency: 'BRL' } }])).toEqual([
      ['categories', 0, 'target', 'amount'],
    ]);
  });

  it('refuses a repeated category, a change of nothing and an unknown scope', () => {
    const lazer = { categoryId: 'lazer', target: null };
    expect(paths([lazer, lazer])).toEqual([['categories', 1, 'categoryId']]);
    expect(paths([{ categoryId: 'lazer' }])).toEqual([['categories', 0]]);
    expect(paths([])).toEqual([['categories']]);
    expect(paths([lazer], 'forever')).toEqual([['scope']]);
  });
});
