import type {
  Account,
  Category,
  FixedBill,
  FixedBillInMonth,
  Transaction,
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
  const create = async <T>(path: string, body: unknown) => (await call<T>('POST', path, body)).body;

  const nubank = await create<Account>('/accounts', { name: 'Nubank', type: 'checking' });
  const card = await create<Account>('/accounts', { name: 'Cartão', type: 'credit_card' });
  const home = await create<Category>('/categories', { name: 'Moradia', kind: 'expense' });
  const salary = await create<Category>('/categories', { name: 'Salário', kind: 'income' });

  const bill = (description: string, fields: object = {}) => ({
    description,
    amount: brl('100'),
    day: 10,
    accountId: nubank.id,
    paymentMethod: 'boleto',
    ...fields,
  });
  const addBill = (description: string, fields: object = {}) =>
    create<FixedBill>('/fixed-bills', bill(description, fields));
  const spend = (date: string, amount: string, description: string, accountId = nubank.id) =>
    create<Transaction>('/transactions', {
      accountId,
      kind: 'expense',
      date,
      amount: brl(`-${amount}`),
      description,
    });
  const list = async (month: string) =>
    (await call<FixedBillInMonth[]>('GET', `/fixed-bills?month=${month}`)).body;

  return { call, create, bill, addBill, spend, list, nubank, card, home, salary };
}

const code = (response: { body: unknown }) => (response.body as ErrorBody).error.code;

describe('fixed bills', () => {
  it('are created, read, changed and deleted', async () => {
    const { call, bill, list, nubank, home } = await setup();

    const created = await call<FixedBill>(
      'POST',
      '/fixed-bills',
      bill('Aluguel', { amount: brl('1950'), day: 8, categoryId: home.id }),
    );
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      description: 'Aluguel',
      amount: brl('1950.00'),
      day: 8,
      yearlyMonth: null,
      accountId: nubank.id,
      categoryId: home.id,
      paymentMethod: 'boleto',
    });

    const path = `/fixed-bills/${created.body.id}`;
    const changed = await call<FixedBill>('PATCH', path, {
      amount: brl('2000'),
      categoryId: null,
      yearlyMonth: 3,
    });
    expect(changed.body).toMatchObject({
      description: 'Aluguel',
      amount: brl('2000.00'),
      day: 8,
      yearlyMonth: 3,
      categoryId: null,
    });
    expect((await call<FixedBill>('GET', path)).body).toEqual(changed.body);

    expect((await call('DELETE', path)).status).toBe(204);
    expect(await list('2026-12')).toEqual([]);
    expect((await call('DELETE', path)).status).toBe(404);
  });

  it('are listed by day, with yearly ones of other months last', async () => {
    const { addBill, list } = await setup();
    await addBill('IPVA', { day: 5, yearlyMonth: 1 });
    await addBill('Seguro', { day: 20, yearlyMonth: 12 });
    await addBill('Internet', { day: 31 });
    await addBill('Aluguel', { day: 8 });

    expect((await list('2026-12')).map((bill) => [bill.description, bill.dueDate])).toEqual([
      ['Aluguel', '2026-12-08'],
      ['Seguro', '2026-12-20'],
      ['Internet', '2026-12-31'],
      ['IPVA', null],
    ]);
    expect((await list('2027-01')).map((bill) => [bill.description, bill.dueDate])).toEqual([
      ['IPVA', '2027-01-05'],
      ['Aluguel', '2027-01-08'],
      ['Internet', '2027-01-31'],
      ['Seguro', null],
    ]);
  });

  it('refuse accounts and categories that do not fit', async () => {
    const { call, create, bill, salary } = await setup();
    const old = await create<Account>('/accounts', { name: 'Antiga', type: 'checking' });
    await call('PATCH', `/accounts/${old.id}`, { archived: true });
    const post = async (fields: object) =>
      code(await call('POST', '/fixed-bills', bill('Aluguel', fields)));

    expect(await post({ accountId: 'nope' })).toBe('unknown_account');
    expect(await post({ accountId: old.id })).toBe('account_archived');
    expect(await post({ categoryId: 'nope' })).toBe('unknown_category');
    expect(await post({ categoryId: salary.id })).toBe('category_kind_mismatch');
    expect(await post({ day: 32 })).toBe('invalid_input');
  });

  it('can still change after their account is archived', async () => {
    const { call, addBill, nubank } = await setup();
    const rent = await addBill('Aluguel');
    await call('PATCH', `/accounts/${nubank.id}`, { archived: true });

    const { status } = await call('PATCH', `/fixed-bills/${rent.id}`, { day: 9 });

    expect(status).toBe(200);
  });

  it('need a month to be listed', async () => {
    const { call } = await setup();
    expect((await call('GET', '/fixed-bills')).status).toBe(400);
    expect((await call('GET', '/fixed-bills?month=2026-13')).status).toBe(400);
  });
});

describe('what paid a fixed bill', () => {
  it('is the first expense of the month with its description, whatever the amount', async () => {
    const { addBill, spend, list } = await setup();
    await addBill('Energia Luz do Vale');
    await spend('2026-11-30', '90', 'ENERGIA LUZ DO VALE');
    const paid = await spend('2026-12-12', '183.40', 'DÉBITO ENERGIA LUZ DO VALE 12/26');
    await spend('2026-12-20', '10', 'Energia Luz do Vale');

    expect((await list('2026-12'))[0]?.payment).toEqual({
      transactionId: paid.id,
      date: '2026-12-12',
      amount: brl('-183.40'),
    });
    expect((await list('2027-01'))[0]?.payment).toBeNull();
  });

  it('is found whatever the case and accents', async () => {
    const { addBill, spend, list } = await setup();
    await addBill('Condomínio');
    await spend('2026-12-10', '480', 'CONDOMINIO ED AURORA');

    expect((await list('2026-12'))[0]?.payment?.date).toBe('2026-12-10');
  });

  it('comes from the bill’s own account, and is never income or a transfer', async () => {
    const { create, addBill, spend, list, nubank, card } = await setup();
    await addBill('Streaming', { accountId: card.id });
    await spend('2026-12-01', '40', 'Streaming');
    await create('/transactions', {
      accountId: card.id,
      kind: 'income',
      date: '2026-12-02',
      amount: brl('40'),
      description: 'Estorno Streaming',
    });
    await create('/transfers', {
      fromAccountId: card.id,
      toAccountId: nubank.id,
      date: '2026-12-03',
      amount: brl('40'),
      description: 'Streaming',
    });

    expect((await list('2026-12'))[0]?.payment).toBeNull();
  });

  it('pays one bill only, the one that describes it best', async () => {
    const { addBill, spend, list } = await setup();
    await addBill('Internet');
    await addBill('Internet do escritório');
    await spend('2026-12-05', '200', 'Internet do escritório');

    const paid = async () =>
      (await list('2026-12')).map((bill) => [bill.description, bill.payment?.date ?? null]);
    expect(await paid()).toEqual([
      ['Internet', null],
      ['Internet do escritório', '2026-12-05'],
    ]);

    await spend('2026-12-15', '120', 'Internet fibra');
    expect(await paid()).toEqual([
      ['Internet', '2026-12-15'],
      ['Internet do escritório', '2026-12-05'],
    ]);
  });

  it('is not looked for in a month when a yearly bill is not due', async () => {
    const { addBill, spend, list } = await setup();
    await addBill('IPVA', { yearlyMonth: 1 });
    await spend('2026-12-05', '200', 'IPVA');

    expect((await list('2026-12'))[0]).toMatchObject({ dueDate: null, payment: null });
  });
});
