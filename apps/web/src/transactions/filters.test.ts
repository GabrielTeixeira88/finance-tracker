import type { Account, Category } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { filterParams, hasFilters, readFilters, withKind } from './filters.ts';

const nubank = { id: 'acc-1', name: 'Nubank' } as Account;
const groceries = { id: 'cat-1', name: 'Mercado', kind: 'expense' } as Category;
const salary = { id: 'cat-2', name: 'Salário', kind: 'income' } as Category;
const accounts = [nubank];
const categories = [groceries, salary];

const read = (query: string) => readFilters(new URLSearchParams(query), accounts, categories);

describe('readFilters', () => {
  it('reads each filter from the address', () => {
    expect(read('account=acc-1&category=cat-1&kind=expense')).toEqual({
      accountId: 'acc-1',
      categoryId: 'cat-1',
      kind: 'expense',
    });
    expect(read('')).toEqual({});
  });

  it('leaves out an account, category or kind that does not exist', () => {
    expect(read('account=gone&category=gone&kind=transfer')).toEqual({});
  });

  it('leaves out a category of another kind', () => {
    expect(read('category=cat-1&kind=income')).toEqual({ kind: 'income' });
    expect(read('category=cat-2&kind=opening_balance')).toEqual({ kind: 'opening_balance' });
  });

  it('keeps a category without a kind', () => {
    expect(read('category=cat-2')).toEqual({ categoryId: 'cat-2' });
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
    const filters = { accountId: 'acc-1', categoryId: 'cat-1', kind: 'expense' } as const;
    expect(read(filterParams(filters).toString())).toEqual(filters);
  });
});

describe('hasFilters', () => {
  it('is false when every filter is "any"', () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ kind: undefined })).toBe(false);
    expect(hasFilters({ accountId: 'acc-1' })).toBe(true);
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

  it('keeps the category when going back to any kind', () => {
    expect(withKind({ categoryId: 'cat-1', kind: 'expense' }, undefined, categories)).toEqual({
      categoryId: 'cat-1',
      kind: undefined,
    });
  });
});
