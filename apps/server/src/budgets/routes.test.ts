import type { Account, Category, MonthBudget } from '@finance-tracker/core';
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
    return { status: response.status, body: (await response.json()) as T };
  }
  const create = async <T>(path: string, body: unknown) => (await call<T>('POST', path, body)).body;

  const nubank = await create<Account>('/accounts', { name: 'Nubank', type: 'checking' });
  const wallet = await create<Account>('/accounts', { name: 'Carteira', type: 'cash' });
  const groceries = await create<Category>('/categories', { name: 'Mercado', kind: 'expense' });
  const leisure = await create<Category>('/categories', { name: 'Lazer', kind: 'expense' });
  const salary = await create<Category>('/categories', { name: 'Salário', kind: 'income' });

  const spend = (date: string, amount: string, category?: Category) =>
    create('/transactions', {
      accountId: nubank.id,
      kind: 'expense',
      date,
      amount: brl(`-${amount}`),
      ...(category && { categoryId: category.id }),
    });
  const save = (month: string, categories: unknown[], scope = 'onward') =>
    call<MonthBudget>('PATCH', `/budgets/${month}`, { scope, categories });
  const budget = async (month: string) =>
    (await call<MonthBudget>('GET', `/budgets/${month}`)).body;
  /** One category's line in a month. */
  const line = async (month: string, { id }: Category) =>
    (await budget(month)).categories.find((entry) => entry.categoryId === id);

  return { call, create, spend, save, budget, line, nubank, wallet, groceries, leisure, salary };
}

const code = (response: { body: unknown }) => (response.body as ErrorBody).error.code;

describe('GET /api/budgets/:month', () => {
  it('lists every expense category, with no target before one is set', async () => {
    const { budget, groceries, leisure } = await setup();

    const { month, categories, totals } = await budget('2026-12');

    expect(month).toBe('2026-12');
    expect(categories.map((entry) => entry.categoryId)).toEqual([leisure.id, groceries.id]);
    expect(categories[0]).toEqual({
      categoryId: leisure.id,
      target: null,
      onlyThisMonth: false,
      rolloverSince: null,
      carried: null,
      spent: brl('0.00'),
      left: null,
    });
    expect(totals.target).toEqual(brl('0.00'));
  });

  it('compares each target with the month’s expenses, leaving out transfers and income', async () => {
    const { create, spend, save, budget, nubank, wallet, groceries, leisure, salary } =
      await setup();
    await save('2026-12', [{ categoryId: groceries.id, target: brl('1000') }]);
    await spend('2026-11-30', '1', groceries);
    await spend('2026-12-01', '300.10', groceries);
    await spend('2026-12-31', '49.90', groceries);
    await spend('2027-01-01', '1', groceries);
    await spend('2026-12-10', '80', leisure);
    await spend('2026-12-11', '20');
    await create('/transactions', {
      accountId: nubank.id,
      kind: 'income',
      date: '2026-12-05',
      amount: brl('5000'),
      categoryId: salary.id,
    });
    await create('/transfers', {
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-06',
      amount: brl('200'),
    });

    const { categories, uncategorized, totals, days } = await budget('2026-12');

    expect(categories).toMatchObject([
      { categoryId: leisure.id, target: null, spent: brl('-80.00'), left: null },
      {
        categoryId: groceries.id,
        target: brl('1000.00'),
        spent: brl('-350.00'),
        left: brl('650.00'),
      },
    ]);
    expect(uncategorized).toEqual(brl('-20.00'));
    expect(days).toEqual([
      { date: '2026-12-01', spent: brl('-300.10') },
      { date: '2026-12-31', spent: brl('-49.90') },
    ]);
    // Leisure has no target, so it counts outside, along with the uncategorized expense.
    expect(totals).toEqual({
      target: brl('1000.00'),
      spent: brl('-350.00'),
      left: brl('650.00'),
      carried: brl('0.00'),
      spentOutside: brl('-100.00'),
    });
  });

  it('lists an archived category only in months when something was spent in it', async () => {
    const { call, spend, save, line, groceries } = await setup();
    await save('2026-11', [{ categoryId: groceries.id, target: brl('100') }]);
    await spend('2026-11-10', '120', groceries);
    await call('PATCH', `/categories/${groceries.id}`, { archived: true });

    expect(await line('2026-11', groceries)).toMatchObject({ left: brl('-20.00') });
    expect(await line('2026-12', groceries)).toBeUndefined();
  });

  it('refuses something that is not a month', async () => {
    const { call } = await setup();

    const response = await call<ErrorBody>('GET', '/budgets/2026-13');

    expect(response.status).toBe(400);
    expect(response.body.error.issues?.[0]?.path).toBe('month');
  });
});

describe('PATCH /api/budgets/:month', () => {
  it('sets a target from a month on, leaving earlier months as they were', async () => {
    const { save, line, groceries } = await setup();
    await save('2026-10', [{ categoryId: groceries.id, target: brl('800') }]);

    const { status, body } = await save('2026-12', [
      { categoryId: groceries.id, target: brl('1000') },
    ]);

    expect(status).toBe(200);
    expect(body.totals.target).toEqual(brl('1000.00'));
    expect((await line('2026-09', groceries))?.target).toBeNull();
    expect((await line('2026-11', groceries))?.target).toEqual(brl('800.00'));
    expect((await line('2027-03', groceries))?.target).toEqual(brl('1000.00'));
  });

  it('sets a target for one month alone', async () => {
    const { save, line, groceries } = await setup();
    await save('2026-10', [{ categoryId: groceries.id, target: brl('800') }]);

    await save('2026-12', [{ categoryId: groceries.id, target: brl('1500') }], 'only');

    expect(await line('2026-12', groceries)).toMatchObject({
      target: brl('1500.00'),
      onlyThisMonth: true,
    });
    expect(await line('2027-01', groceries)).toMatchObject({
      target: brl('800.00'),
      onlyThisMonth: false,
    });
  });

  it('replaces a one-month target when a new one starts in the same month', async () => {
    const { save, line, groceries } = await setup();
    await save('2026-12', [{ categoryId: groceries.id, target: brl('1500') }], 'only');

    await save('2026-12', [{ categoryId: groceries.id, target: brl('900') }]);

    expect(await line('2026-12', groceries)).toMatchObject({
      target: brl('900.00'),
      onlyThisMonth: false,
    });
  });

  it('removes a target from a month on, or for one month', async () => {
    const { save, line, groceries, leisure } = await setup();
    await save('2026-10', [
      { categoryId: groceries.id, target: brl('800') },
      { categoryId: leisure.id, target: brl('200') },
    ]);

    await save('2026-12', [{ categoryId: groceries.id, target: null }]);
    await save('2026-12', [{ categoryId: leisure.id, target: null }], 'only');

    expect((await line('2026-11', groceries))?.target).toEqual(brl('800.00'));
    expect((await line('2027-01', groceries))?.target).toBeNull();
    expect((await line('2026-12', leisure))?.target).toBeNull();
    expect((await line('2027-01', leisure))?.target).toEqual(brl('200.00'));
  });

  it('carries what is left, or missing, to the next months', async () => {
    const { spend, save, budget, line, groceries } = await setup();
    await save('2026-10', [{ categoryId: groceries.id, target: brl('100'), rollover: true }]);
    await spend('2026-09-15', '999', groceries);
    await spend('2026-10-15', '70', groceries);
    await spend('2026-11-15', '150.50', groceries);
    await spend('2026-12-15', '10', groceries);

    expect((await line('2026-09', groceries))?.carried).toBeNull();
    expect(await line('2026-10', groceries)).toMatchObject({
      rolloverSince: '2026-10',
      carried: brl('0.00'),
      left: brl('30.00'),
    });
    expect((await line('2026-11', groceries))?.carried).toEqual(brl('30.00'));
    // 30 left in October, 50.50 over in November.
    expect(await line('2026-12', groceries)).toMatchObject({
      carried: brl('-20.50'),
      left: brl('69.50'),
    });
    expect((await budget('2026-12')).totals).toMatchObject({
      left: brl('90.00'),
      carried: brl('-20.50'),
    });
  });

  it('leaves nothing over from a month without a target', async () => {
    const { spend, save, line, groceries } = await setup();
    await save('2026-10', [{ categoryId: groceries.id, target: brl('100'), rollover: true }]);
    await save('2026-11', [{ categoryId: groceries.id, target: null }], 'only');
    await spend('2026-11-15', '500', groceries);

    expect((await line('2026-12', groceries))?.carried).toEqual(brl('100.00'));
  });

  it('starts from zero when a rollover is turned off and on again', async () => {
    const { save, line, groceries } = await setup();
    const rollover = (month: string, on: boolean) =>
      save(month, [{ categoryId: groceries.id, rollover: on }]);
    await save('2026-10', [{ categoryId: groceries.id, target: brl('100'), rollover: true }]);
    await rollover('2026-11', true);
    expect((await line('2026-12', groceries))?.carried).toEqual(brl('200.00'));

    await rollover('2026-12', false);
    expect((await line('2026-12', groceries))?.carried).toBeNull();

    await rollover('2026-12', true);
    expect(await line('2026-12', groceries)).toMatchObject({
      target: brl('100.00'),
      carried: brl('0.00'),
    });
  });

  it('saves all the changes or none', async () => {
    const { save, line, groceries, salary } = await setup();

    const response = await save('2026-12', [
      { categoryId: groceries.id, target: brl('100'), rollover: true },
      { categoryId: salary.id, target: brl('100') },
    ]);

    expect(response.status).toBe(422);
    expect(code(response)).toBe('category_kind_mismatch');
    expect(await line('2026-12', groceries)).toMatchObject({ target: null, rolloverSince: null });
  });

  it('refuses unknown and archived categories', async () => {
    const { call, save, groceries } = await setup();
    await call('PATCH', `/categories/${groceries.id}`, { archived: true });

    expect(code(await save('2026-12', [{ categoryId: 'nope', target: null }]))).toBe(
      'unknown_category',
    );
    expect(code(await save('2026-12', [{ categoryId: groceries.id, target: null }]))).toBe(
      'category_archived',
    );
  });
});
