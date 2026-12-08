import { describe, expect, it } from 'vitest';
import { Money } from './money.ts';
import {
  createTransactionInput,
  DEFAULT_PAGE_SIZE,
  listTransactionsQuery,
  MAX_PAGE_SIZE,
  transactionRuleIssues,
  updateTransactionInput,
} from './transactions.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });

const expense = {
  accountId: 'account-1',
  kind: 'expense',
  date: '2026-12-07',
  amount: brl('-42.50'),
  categoryId: 'category-1',
  description: '  Padaria  ',
};

function paths(input: unknown) {
  const result = createTransactionInput.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('createTransactionInput', () => {
  it('reads a valid expense, with the amount as exact Money', () => {
    const parsed = createTransactionInput.parse(expense);

    expect(parsed).toMatchObject({ kind: 'expense', date: '2026-12-07', description: 'Padaria' });
    expect(parsed.amount.micros).toBe(-42_500_000n);
  });

  it('fills in no category and an empty description', () => {
    const { categoryId, description, ...minimal } = expense;

    expect(createTransactionInput.parse(minimal)).toMatchObject({
      categoryId: null,
      description: '',
    });
  });

  it('needs expenses to be negative and income to be positive', () => {
    expect(paths({ ...expense, amount: brl('42.50') })).toEqual(['amount']);
    expect(paths({ ...expense, amount: brl('0') })).toEqual(['amount']);
    expect(paths({ ...expense, kind: 'income' })).toEqual(['amount']);
    expect(paths({ ...expense, kind: 'income', amount: brl('5000') })).toEqual([]);
  });

  it('accepts an opening balance of any sign, but without a category', () => {
    const opening = { ...expense, kind: 'opening_balance', categoryId: null };

    expect(paths({ ...opening, amount: brl('-1500.00') })).toEqual([]);
    expect(paths({ ...opening, amount: brl('0') })).toEqual([]);
    expect(paths({ ...opening, categoryId: 'category-1' })).toEqual(['categoryId']);
  });

  it('refuses a transfer leg, since transfers are created as a whole', () => {
    expect(paths({ ...expense, kind: 'transfer', categoryId: null })).toEqual(['kind']);
  });

  it('refuses more decimal places than the currency uses', () => {
    expect(paths({ ...expense, amount: brl('-42.505') })).toEqual(['amount']);
  });

  it('refuses invalid dates, long descriptions and unknown fields', () => {
    expect(paths({ ...expense, date: '2026-02-30' })).toEqual(['date']);
    expect(paths({ ...expense, description: 'x'.repeat(201) })).toEqual(['description']);
    expect(paths({ ...expense, transferId: 'x' })).toEqual(['']);
  });
});

describe('updateTransactionInput', () => {
  it('accepts any single change', () => {
    expect(updateTransactionInput.safeParse({ description: 'Mercado' }).success).toBe(true);
    expect(updateTransactionInput.safeParse({ categoryId: null }).success).toBe(true);
  });

  it('refuses an empty change and turning anything into an opening balance or a transfer', () => {
    expect(updateTransactionInput.safeParse({}).success).toBe(false);
    expect(updateTransactionInput.safeParse({ kind: 'opening_balance' }).success).toBe(false);
    expect(updateTransactionInput.safeParse({ kind: 'transfer' }).success).toBe(false);
  });
});

describe('listTransactionsQuery', () => {
  const issuePaths = (query: unknown) => {
    const result = listTransactionsQuery.safeParse(query);
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  };

  it('reads the query string, with a default page size', () => {
    expect(listTransactionsQuery.parse({})).toEqual({ limit: DEFAULT_PAGE_SIZE });
    expect(listTransactionsQuery.parse({ kind: 'income', limit: '10' })).toEqual({
      kind: 'income',
      limit: 10,
    });
    expect(listTransactionsQuery.parse({ kind: 'transfer' })).toMatchObject({ kind: 'transfer' });
  });

  it('refuses page sizes that are not whole numbers from 1 to the maximum', () => {
    for (const limit of ['0', String(MAX_PAGE_SIZE + 1), '2.5', 'abc', '']) {
      expect(issuePaths({ limit })).toEqual(['limit']);
    }
  });

  it('refuses a period that ends before it starts, and unknown filters', () => {
    expect(issuePaths({ from: '2026-12-07', to: '2026-12-07' })).toEqual([]);
    expect(issuePaths({ from: '2026-12-07', to: '2026-12-06' })).toEqual(['to']);
    expect(issuePaths({ acountId: 'typo' })).toEqual(['']);
  });
});

describe('transactionRuleIssues', () => {
  it('reports every broken rule at once', () => {
    const issues = transactionRuleIssues({
      kind: 'opening_balance',
      amount: Money.parse('1.001', 'BRL'),
      categoryId: 'category-1',
    });

    expect(issues.map((issue) => issue.path[0])).toEqual(['amount', 'categoryId']);
  });
});
