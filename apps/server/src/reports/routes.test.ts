import type {
  Account,
  BalanceHistory,
  CashFlowMonth,
  Category,
  CategorySpending,
} from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });

async function setup() {
  const { db } = openMigratedTestDatabase();
  const app = createApp({ db });

  async function call<T>(method: string, path: string, body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : undefined) as T };
  }

  const post = async <T>(path: string, body: unknown) => {
    const response = await call<T>('POST', path, body);
    if (response.status !== 201) throw new Error(`POST ${path} answered ${response.status}`);
    return response.body;
  };
  const nubank = await post<Account>('/accounts', { name: 'Nubank', type: 'checking' });
  const wallet = await post<Account>('/accounts', { name: 'Carteira', type: 'cash' });
  const groceries = await post<Category>('/categories', { name: 'Mercado', kind: 'expense' });
  const salary = await post<Category>('/categories', { name: 'Salário', kind: 'income' });

  const add = (kind: string, date: string, amount: string, fields: object = {}) =>
    post('/transactions', { accountId: nubank.id, kind, date, amount: brl(amount), ...fields });

  return { call, post, add, nubank, wallet, groceries, salary };
}

const issuePaths = (response: { body: unknown }) =>
  (response.body as ErrorBody).error.issues?.map((issue) => issue.path);

describe('GET /api/reports/cash-flow', () => {
  it('adds up each month’s income and expenses, leaving out transfers and opening balances', async () => {
    const { call, post, add, nubank, wallet, groceries, salary } = await setup();
    await add('opening_balance', '2026-10-01', '1500');
    await add('expense', '2026-09-30', '-1');
    await add('expense', '2026-11-12', '-10');
    await add('income', '2026-12-05', '5000', { categoryId: salary.id });
    await add('expense', '2026-12-07', '-42.50', { categoryId: groceries.id });
    await add('expense', '2026-12-31', '-100');
    await add('expense', '2027-01-01', '-1');
    await post('/transfers', {
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-10',
      amount: brl('200'),
    });

    const { status, body } = await call<CashFlowMonth[]>(
      'GET',
      '/reports/cash-flow?from=2026-10&to=2026-12',
    );

    expect(status).toBe(200);
    expect(body).toEqual([
      { month: '2026-10', totals: [] },
      {
        month: '2026-11',
        totals: [{ currency: 'BRL', income: brl('0.00'), expenses: brl('-10.00') }],
      },
      {
        month: '2026-12',
        totals: [{ currency: 'BRL', income: brl('5000.00'), expenses: brl('-142.50') }],
      },
    ]);
  });

  it('refuses a missing, reversed or too long range', async () => {
    const { call } = await setup();

    for (const [query, path] of [
      ['from=2026-12', 'to'],
      ['from=2026-12&to=2026-11', 'to'],
      ['from=2016-12&to=2026-12', 'to'],
      ['from=2026-13&to=2027-01', 'from'],
    ]) {
      const response = await call('GET', `/reports/cash-flow?${query}`);
      expect([response.status, issuePaths(response)]).toEqual([400, [path]]);
    }
  });
});

describe('GET /api/reports/spending', () => {
  async function setupSpending() {
    const context = await setup();
    const { post, add, nubank, wallet, groceries, salary } = context;
    const transport = await post<Category>('/categories', { name: 'Transporte', kind: 'expense' });
    await add('opening_balance', '2026-12-01', '-500');
    await add('income', '2026-12-05', '5000', { categoryId: salary.id });
    await add('expense', '2026-12-01', '-42.50', { categoryId: groceries.id });
    await add('expense', '2026-12-31', '-300', { categoryId: groceries.id });
    await add('expense', '2026-12-10', '-15', { categoryId: transport.id });
    await add('expense', '2026-12-11', '-60');
    await add('expense', '2026-11-30', '-1000', { categoryId: transport.id });
    await post('/transfers', {
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-10',
      amount: brl('200'),
    });
    return { ...context, transport };
  }

  it('adds up each category’s expenses in a period, most spent first', async () => {
    const { call, groceries, transport } = await setupSpending();

    const { status, body } = await call<CategorySpending[]>(
      'GET',
      '/reports/spending?from=2026-12-01&to=2026-12-31',
    );

    expect(status).toBe(200);
    expect(body).toEqual([
      { categoryId: groceries.id, amount: brl('-342.50') },
      // Expenses without a category are grouped together.
      { categoryId: null, amount: brl('-60.00') },
      { categoryId: transport.id, amount: brl('-15.00') },
    ]);
  });

  it('covers every expense without a period, archived categories included', async () => {
    const { call, transport } = await setupSpending();
    await call('PATCH', `/categories/${transport.id}`, { archived: true });

    const { body } = await call<CategorySpending[]>('GET', '/reports/spending');

    expect(body.map((item) => item.amount.amount)).toEqual(['-1015.00', '-342.50', '-60.00']);
    expect(body[0]?.categoryId).toBe(transport.id);
  });

  it('refuses a period that ends before it starts', async () => {
    const { call } = await setup();

    const response = await call('GET', '/reports/spending?from=2026-12-31&to=2026-12-01');

    expect([response.status, issuePaths(response)]).toEqual([400, ['to']]);
  });
});

describe('GET /api/reports/balance-history', () => {
  it('gives the total of all accounts at the end of each day, transfers leaving it as it was', async () => {
    const { call, post, add, nubank, wallet } = await setup();
    await add('opening_balance', '2026-11-30', '1000');
    await add('expense', '2026-12-02', '-42.50');
    await add('income', '2026-12-02', '100');
    await post('/transfers', {
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-03',
      amount: brl('200'),
    });
    await add('expense', '2026-12-05', '-1');

    const { status, body } = await call<BalanceHistory[]>(
      'GET',
      '/reports/balance-history?from=2026-12-01&to=2026-12-04',
    );

    expect(status).toBe(200);
    expect(body).toEqual([
      {
        currency: 'BRL',
        points: [
          { date: '2026-12-01', balance: brl('1000.00') },
          { date: '2026-12-02', balance: brl('1057.50') },
          { date: '2026-12-03', balance: brl('1057.50') },
          { date: '2026-12-04', balance: brl('1057.50') },
        ],
      },
    ]);
  });

  it('starts on the first transaction’s day when no start is given, and is empty with none', async () => {
    const { call, add } = await setup();
    const empty = await call<BalanceHistory[]>('GET', '/reports/balance-history?to=2026-12-13');
    expect(empty.body).toEqual([]);

    await add('opening_balance', '2026-12-11', '10');
    await add('expense', '2026-12-31', '-1');

    const { body } = await call<BalanceHistory[]>('GET', '/reports/balance-history?to=2026-12-13');
    expect(body[0]?.points.map((point) => point.date)).toEqual([
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
  });

  it('refuses a missing end, days out of order and unknown fields', async () => {
    const { call } = await setup();

    for (const query of ['from=2026-12-01', 'from=2026-12-14&to=2026-12-13', 'to=2026-12-13&x=1']) {
      expect((await call('GET', `/reports/balance-history?${query}`)).status).toBe(400);
    }
  });
});
