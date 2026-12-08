import type { Account, CashFlowMonth, Category } from '@finance-tracker/core';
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
