import type { Account, Category } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import {
  filterParams,
  hasFilters,
  readFilters,
  shownMonth,
  toQuery,
  withDays,
  withKind,
} from './filters.ts';

const TODAY = '2026-12-07';
const nubank = { id: 'acc-1', name: 'Nubank' } as Account;
const groceries = { id: 'cat-1', name: 'Mercado', kind: 'expense' } as Category;
const salary = { id: 'cat-2', name: 'Salário', kind: 'income' } as Category;
const accounts = [nubank];
const categories = [groceries, salary];

const read = (query: string) => readFilters(new URLSearchParams(query), accounts, categories);

describe('readFilters', () => {
  it('reads each filter from the address', () => {
    expect(read('q=pao&account=acc-1&category=cat-1&kind=expense&min=10&max=20.50')).toEqual({
      search: 'pao',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      kind: 'expense',
      minAmount: '10',
      maxAmount: '20.50',
    });
    expect(read('')).toEqual({});
  });

  it('leaves out an account, category or kind that does not exist', () => {
    expect(read('account=gone&category=gone&kind=gift&q=+')).toEqual({});
  });

  it('leaves out a category of another kind', () => {
    expect(read('category=cat-1&kind=income')).toEqual({ kind: 'income' });
    expect(read('category=cat-2&kind=opening_balance')).toEqual({ kind: 'opening_balance' });
    expect(read('category=cat-2&kind=transfer')).toEqual({ kind: 'transfer' });
  });

  it('reads "without a category", which only income and expenses can be', () => {
    expect(read('category=none')).toEqual({ uncategorized: true });
    expect(read('category=none&kind=expense')).toEqual({ uncategorized: true, kind: 'expense' });
    expect(read('category=none&kind=transfer')).toEqual({ kind: 'transfer' });
  });

  it('leaves out what is not an amount, and a smallest above the largest', () => {
    expect(read('min=1,50&max=-3')).toEqual({});
    expect(read('min=9&max=10')).toEqual({ minAmount: '9', maxAmount: '10' });
    expect(read('min=10&max=9')).toEqual({});
  });

  it('reads days, which may be open at either end, before a month', () => {
    expect(read('from=2026-12-01&to=2026-12-31&month=2026-10&period=all')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(read('from=2026-12-01')).toEqual({ from: '2026-12-01' });
    expect(read('period=all&month=2026-10')).toEqual({ everything: true });
    expect(read('month=2026-10')).toEqual({ month: '2026-10' });
  });

  it('leaves out days and months that do not exist, and a period that ends before it starts', () => {
    expect(read('from=2026-02-30&to=yesterday&month=2026-13')).toEqual({});
    expect(read('from=2026-12-31&to=2026-12-01')).toEqual({});
  });
});

describe('filterParams', () => {
  it('writes only the filters that are set, in a fixed order', () => {
    expect(filterParams({ kind: 'income', accountId: 'acc-1' }).toString()).toBe(
      'account=acc-1&kind=income',
    );
    expect(filterParams({ kind: undefined }).toString()).toBe('');
  });

  it('round-trips through the address', () => {
    for (const filters of [
      { search: 'pão & cia', accountId: 'acc-1', categoryId: 'cat-1', kind: 'expense' },
      { uncategorized: true, minAmount: '1', maxAmount: '2', everything: true },
      { from: '2026-12-01', to: '2026-12-31' },
      { month: '2026-11' },
    ] as const) {
      expect(read(filterParams(filters).toString())).toEqual(filters);
    }
  });
});

describe('shownMonth', () => {
  it('is this month unless the filters say otherwise', () => {
    expect(shownMonth({}, TODAY)).toBe('2026-12');
    expect(shownMonth({ month: '2026-02' }, TODAY)).toBe('2026-02');
    expect(shownMonth({ from: '2026-02-01' }, TODAY)).toBeNull();
    expect(shownMonth({ everything: true }, TODAY)).toBeNull();
  });
});

describe('toQuery', () => {
  it('asks for the days of the month shown', () => {
    expect(toQuery({ month: '2026-02', uncategorized: true }, TODAY)).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
      uncategorized: 'true',
      transfers: 'once',
    });
  });

  it('asks for the days chosen, or for every day', () => {
    expect(toQuery({ from: '2026-12-05' }, TODAY)).toEqual({
      from: '2026-12-05',
      transfers: 'once',
    });
    expect(toQuery({ everything: true, search: 'pao' }, TODAY)).toEqual({
      search: 'pao',
      transfers: 'once',
    });
  });
});

describe('hasFilters', () => {
  it('is true for anything chosen but the month', () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ month: '2026-11', kind: undefined })).toBe(false);
    expect(hasFilters({ accountId: 'acc-1' })).toBe(true);
    expect(hasFilters({ everything: true })).toBe(true);
  });
});

describe('withKind', () => {
  it('keeps a category of the new kind', () => {
    expect(withKind({ categoryId: 'cat-1' }, 'expense', categories)).toEqual({
      categoryId: 'cat-1',
      kind: 'expense',
    });
  });

  it('lets go of a category of another kind', () => {
    expect(withKind({ accountId: 'acc-1', categoryId: 'cat-1' }, 'income', categories)).toEqual({
      accountId: 'acc-1',
      kind: 'income',
    });
    expect(withKind({ categoryId: 'cat-1' }, 'opening_balance', categories)).toEqual({
      kind: 'opening_balance',
    });
  });

  it('keeps "without a category" only for kinds that have them', () => {
    expect(withKind({ uncategorized: true }, 'income', categories)).toEqual({
      uncategorized: true,
      kind: 'income',
    });
    expect(withKind({ uncategorized: true }, 'transfer', categories)).toEqual({ kind: 'transfer' });
  });

  it('keeps the category when going back to any kind', () => {
    expect(withKind({ categoryId: 'cat-1', kind: 'expense' }, undefined, categories)).toEqual({
      categoryId: 'cat-1',
      kind: undefined,
    });
  });
});

describe('withDays', () => {
  it('replaces whatever said the days before', () => {
    expect(withDays({ kind: 'income', month: '2026-11' }, { everything: true })).toEqual({
      kind: 'income',
      everything: true,
    });
    expect(withDays({ from: '2026-01-01', to: '2026-01-31' }, { month: '2026-11' })).toEqual({
      month: '2026-11',
    });
  });
});
