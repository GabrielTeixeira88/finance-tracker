import { openTestApp } from '@finance-tracker/server/test-support';
import { describe, expect, it } from 'vitest';
import { ApiError, createApi, NetworkError } from './client.ts';

function realApi() {
  const app = openTestApp();
  return createApi((path, init) => Promise.resolve(app.request(path, init)));
}

describe('createApi', () => {
  it('creates, lists and updates accounts on the real API', async () => {
    const api = realApi();

    const created = await api.accounts.create({ name: ' Nubank ', type: 'checking' });
    await api.accounts.create({ name: 'Carteira', type: 'cash' });
    const archived = await api.accounts.update(created.id, { archived: true });

    expect(created).toMatchObject({ name: 'Nubank', type: 'checking', currency: 'BRL' });
    expect(archived.archived).toBe(true);
    expect((await api.accounts.list()).map((a) => a.name)).toEqual(['Carteira']);
    expect((await api.accounts.list({ includeArchived: true })).map((a) => a.name)).toEqual([
      'Carteira',
      'Nubank',
    ]);
    expect(await api.accounts.get(created.id)).toEqual(archived);
  });

  it('creates, filters and updates categories on the real API', async () => {
    const api = realApi();

    const groceries = await api.categories.create({ name: 'Mercado', kind: 'expense' });
    await api.categories.create({ name: 'Salário', kind: 'income' });
    const renamed = await api.categories.update(groceries.id, { name: 'Supermercado' });

    expect(renamed).toMatchObject({ id: groceries.id, name: 'Supermercado', kind: 'expense' });
    expect((await api.categories.list({ kind: 'income' })).map((c) => c.name)).toEqual(['Salário']);
    expect((await api.categories.list()).map((c) => c.name)).toEqual(['Supermercado', 'Salário']);

    await api.categories.update(groceries.id, { archived: true });
    expect(await api.categories.list({ kind: 'expense' })).toEqual([]);
    expect(await api.categories.list({ kind: 'expense', includeArchived: true })).toHaveLength(1);
    expect(await api.categories.get(groceries.id)).toMatchObject({ archived: true });
  });

  it('creates, pages through, updates and deletes transactions on the real API', async () => {
    const api = realApi();
    const account = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    const expense = (description: string, date: string) =>
      api.transactions.create({
        accountId: account.id,
        kind: 'expense',
        date,
        amount: { amount: '-42.50', currency: 'BRL' },
        description,
      });
    const bakery = await expense('Padaria', '2026-12-05');
    await expense('Feira', '2026-12-06');

    const first = await api.transactions.list({ limit: 1 });
    const second = await api.transactions.list({ limit: 1, cursor: first.nextCursor ?? '' });
    const renamed = await api.transactions.update(bakery.id, { description: 'Padaria Pão Quente' });
    await api.transactions.delete(bakery.id);

    expect(bakery).toMatchObject({ categoryId: null, amount: { amount: '-42.50' } });
    expect(first.items.map((t) => t.description)).toEqual(['Feira']);
    expect(second).toEqual({ items: [bakery], nextCursor: null });
    expect(renamed.description).toBe('Padaria Pão Quente');
    expect((await api.transactions.list()).items.map((t) => t.description)).toEqual(['Feira']);
    await expect(api.transactions.get(bakery.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('creates, reads, updates and deletes transfers on the real API', async () => {
    const api = realApi();
    const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });

    const created = await api.transfers.create({
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-07',
      amount: { amount: '200', currency: 'BRL' },
    });
    const changed = await api.transfers.update(created.id, { description: 'Saque' });

    expect(await api.transfers.get(created.id)).toEqual(changed);
    expect((await api.transactions.list()).items.map((leg) => leg.transferId)).toEqual([
      created.id,
      created.id,
    ]);
    await api.transfers.delete(created.id);
    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('reads account balances on the real API', async () => {
    const api = realApi();
    const account = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    await api.transactions.create({
      accountId: account.id,
      kind: 'opening_balance',
      date: '2026-12-01',
      amount: { amount: '1500', currency: 'BRL' },
    });

    expect(await api.balances.list()).toEqual([
      { accountId: account.id, balance: { amount: '1500.00', currency: 'BRL' } },
    ]);
    expect(await api.balances.list({ date: '2026-11-30' })).toEqual([
      { accountId: account.id, balance: { amount: '0.00', currency: 'BRL' } },
    ]);
  });

  it('turns error answers into an ApiError with their code', async () => {
    const api = realApi();
    await api.accounts.create({ name: 'Nubank', type: 'checking' });

    const error = await api.accounts.create({ name: 'nubank', type: 'checking' }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'account_name_taken' });
  });

  it('keeps the list of invalid fields', async () => {
    const api = realApi();

    const error = await api.accounts.create({ name: '', type: 'checking' }).catch((e) => e);

    expect(error).toMatchObject({ status: 400, code: 'invalid_input' });
    expect(error.issues.map((issue: { path: string }) => issue.path)).toEqual(['name']);
  });

  it('reports a NetworkError when the server cannot be reached', async () => {
    const api = createApi(() => Promise.reject(new TypeError('Failed to fetch')));

    await expect(api.accounts.list()).rejects.toBeInstanceOf(NetworkError);
  });

  it('reports an unexpected answer that is not the usual error shape', async () => {
    const api = createApi(() => Promise.resolve(new Response('Bad gateway', { status: 502 })));

    await expect(api.accounts.list()).rejects.toMatchObject({
      status: 502,
      code: 'unexpected_response',
    });
  });
});
