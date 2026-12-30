import type {
  Account,
  Category,
  CategoryRule,
  RuleMatches,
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
  const transport = await create<Category>('/categories', { name: 'Transporte', kind: 'expense' });
  const food = await create<Category>('/categories', { name: 'Mercado', kind: 'expense' });
  const salary = await create<Category>('/categories', { name: 'Salário', kind: 'income' });

  const rule = (text: string, category: Category, fields: object = {}) =>
    call<CategoryRule>('POST', '/category-rules', {
      match: 'contains',
      text,
      categoryId: category.id,
      ...fields,
    });
  const spend = (description: string, fields: object = {}) =>
    create<Transaction>('/transactions', {
      accountId: nubank.id,
      kind: 'expense',
      date: '2026-12-07',
      amount: brl('-42.50'),
      description,
      ...fields,
    });
  const categoryOf = async ({ id }: Transaction) =>
    (await call<Transaction>('GET', `/transactions/${id}`)).body.categoryId;
  const rules = async () => (await call<CategoryRule[]>('GET', '/category-rules')).body;

  return { call, rule, rules, spend, categoryOf, nubank, card, transport, food, salary };
}

const code = (response: { body: unknown }) => (response.body as ErrorBody).error.code;

describe('category rules', () => {
  it('are created, listed by text, changed and deleted', async () => {
    const { call, rule, rules, card, transport, food } = await setup();

    const created = await rule('Uber', transport, {
      match: 'starts_with',
      accountId: card.id,
      minAmount: '5',
      maxAmount: '80.50',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      match: 'starts_with',
      text: 'Uber',
      accountId: card.id,
      minAmount: '5.00',
      maxAmount: '80.50',
      categoryId: transport.id,
      active: true,
      appliedCount: 0,
    });
    await rule('padaria', food);
    expect((await rules()).map(({ text }) => text)).toEqual(['padaria', 'Uber']);

    const path = `/category-rules/${created.body.id}`;
    const changed = await call<CategoryRule>('PATCH', path, {
      accountId: null,
      minAmount: null,
      active: false,
    });
    expect(changed.body).toMatchObject({
      text: 'Uber',
      accountId: null,
      minAmount: null,
      maxAmount: '80.50',
      active: false,
    });

    expect((await call('DELETE', path)).status).toBe(204);
    expect(await rules()).toHaveLength(1);
    expect((await call('DELETE', path)).status).toBe(404);
  });

  it('refuse unknown accounts, unknown or archived categories and amounts out of order', async () => {
    const { call, rule, transport, food } = await setup();
    await call('PATCH', `/categories/${food.id}`, { archived: true });
    const uber = (await rule('Uber', transport, { minAmount: '10' })).body;

    expect(code(await rule('a', transport, { accountId: 'nope' }))).toBe('unknown_account');
    expect(code(await rule('a', { ...food, id: 'nope' }))).toBe('unknown_category');
    expect(code(await rule('a', food))).toBe('category_archived');
    const changed = await call<ErrorBody>('PATCH', `/category-rules/${uber.id}`, {
      maxAmount: '9',
    });
    expect(changed.status).toBe(400);
    expect(changed.body.error.issues?.[0]?.path).toBe('maxAmount');
  });

  it('can say what they would categorize, without changing it', async () => {
    const { call, spend, categoryOf, card, food } = await setup();
    const first = await spend('PADARIA SOL');
    await spend('Padaria Lua', { date: '2026-12-08' });
    await spend('Padaria Lua', { accountId: card.id });
    await spend('Padaria já escolhida', { categoryId: food.id });
    await spend('Mercado');
    await spend('Venda da padaria', { kind: 'income', amount: brl('10') });
    const matches = async (query: string) =>
      (await call<RuleMatches>('GET', `/category-rules/matches?match=contains&${query}`)).body;

    expect(await matches('text=padaria&kind=expense')).toEqual({
      count: 3,
      examples: ['Padaria Lua', 'PADARIA SOL'],
    });
    expect(await matches(`text=padaria&kind=expense&accountId=${card.id}`)).toMatchObject({
      count: 1,
    });
    expect(await matches('text=padaria&kind=expense&minAmount=43')).toEqual({
      count: 0,
      examples: [],
    });
    expect(await matches('text=padaria&kind=income')).toMatchObject({ count: 1 });
    expect(await categoryOf(first)).toBeNull();
    expect((await call('GET', '/category-rules/matches?match=contains&kind=expense')).status).toBe(
      400,
    );
  });

  it('leave what is already in the app alone, unless asked, and never replace a category', async () => {
    const { call, rule, rules, spend, categoryOf, transport, food } = await setup();
    const ride = await spend('Uber viagem');
    const chosen = await spend('Uber Eats', { categoryId: food.id });

    const { id } = (await rule('uber', transport)).body;
    expect(await categoryOf(ride)).toBeNull();

    const applied = await call<CategoryRule>('PATCH', `/category-rules/${id}`, {
      applyToExisting: true,
    });
    expect(applied.body.appliedCount).toBe(1);
    expect(await categoryOf(ride)).toBe(transport.id);
    expect(await categoryOf(chosen)).toBe(food.id);
    expect(await rules()).toMatchObject([{ appliedCount: 1 }]);
  });

  it('stop counting a transaction once someone chooses another category', async () => {
    const { call, rule, rules, spend, transport, food } = await setup();
    const [first, second] = [await spend('Uber 1'), await spend('Uber 2')];
    await rule('uber', transport, { applyToExisting: true });

    await call('PATCH', `/transactions/${first.id}`, { description: 'Uber até o centro' });
    expect(await rules()).toMatchObject([{ appliedCount: 2 }]);

    await call('PATCH', `/transactions/${first.id}`, { categoryId: food.id });
    await call('POST', '/transactions/categorize', { ids: [second.id], categoryId: null });
    expect(await rules()).toMatchObject([{ appliedCount: 0 }]);
  });

  it('leave the category behind when deleted', async () => {
    const { call, rule, spend, categoryOf, transport } = await setup();
    const ride = await spend('Uber');
    const { id } = (await rule('uber', transport, { applyToExisting: true })).body;

    await call('DELETE', `/category-rules/${id}`);

    expect(await categoryOf(ride)).toBe(transport.id);
  });
});
