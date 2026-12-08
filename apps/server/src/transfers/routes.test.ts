import type {
  Account,
  AccountBalance,
  Transaction,
  TransactionPage,
  Transfer,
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

  const post = async <T>(path: string, body: unknown) => (await call<T>('POST', path, body)).body;
  const account = (name: string) =>
    post<Account>('/accounts', { name, type: 'checking', currency: 'BRL' });
  const nubank = await account('Nubank');
  const wallet = await account('Carteira');
  const inter = await account('Inter');

  const withdrawal = {
    fromAccountId: nubank.id,
    toAccountId: wallet.id,
    date: '2026-12-07',
    amount: brl('200'),
    description: 'Saque',
  };

  /** Every transaction, oldest first. */
  const transactions = async () =>
    (await call<TransactionPage>('GET', '/transactions')).body.items.reverse();
  const balances = async () => {
    const { body } = await call<AccountBalance[]>('GET', '/balances');
    return Object.fromEntries(body.map((item) => [item.accountId, item.balance.amount]));
  };

  return { call, post, nubank, wallet, inter, withdrawal, transactions, balances };
}

const errorCode = (response: { body: unknown }) => (response.body as ErrorBody).error.code;
const issuePaths = (response: { body: unknown }) =>
  (response.body as ErrorBody).error.issues?.map((issue) => issue.path);

describe('POST /api/transfers', () => {
  it('saves a transfer as a leg leaving one account and a leg arriving in the other', async () => {
    const { call, nubank, wallet, withdrawal, transactions, balances } = await setup();

    const { status, body } = await call<Transfer>('POST', '/transfers', withdrawal);

    expect(status).toBe(201);
    expect(body).toEqual({
      ...withdrawal,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      amount: brl('200.00'),
      createdAt: expect.any(String),
      updatedAt: body.createdAt,
    });
    const leg = { kind: 'transfer', transferId: body.id, categoryId: null, description: 'Saque' };
    expect(await transactions()).toEqual([
      expect.objectContaining({ ...leg, accountId: nubank.id, amount: brl('-200.00') }),
      expect.objectContaining({ ...leg, accountId: wallet.id, amount: brl('200.00') }),
    ]);
    expect(await balances()).toMatchObject({ [nubank.id]: '-200.00', [wallet.id]: '200.00' });
  });

  it('lists the broken rules', async () => {
    const { call, withdrawal } = await setup();

    const response = await call('POST', '/transfers', {
      ...withdrawal,
      toAccountId: withdrawal.fromAccountId,
      amount: brl('-200'),
    });

    expect(response.status).toBe(400);
    expect(issuePaths(response)).toEqual(['toAccountId', 'amount']);
  });

  it('refuses an unknown or archived account, saving neither leg', async () => {
    const { call, wallet, withdrawal, transactions } = await setup();
    await call('PATCH', `/accounts/${wallet.id}`, { archived: true });

    const archived = await call('POST', '/transfers', withdrawal);
    const unknown = await call('POST', '/transfers', { ...withdrawal, toAccountId: 'missing' });

    expect([archived.status, errorCode(archived)]).toEqual([422, 'account_archived']);
    expect([unknown.status, errorCode(unknown)]).toEqual([422, 'unknown_account']);
    expect(await transactions()).toEqual([]);
  });
});

describe('GET /api/transfers/:id', () => {
  it('returns a transfer, or 404', async () => {
    const { call, post, withdrawal } = await setup();
    const created = await post<Transfer>('/transfers', withdrawal);

    expect((await call('GET', `/transfers/${created.id}`)).body).toEqual(created);
    expect((await call('GET', '/transfers/missing')).status).toBe(404);
  });

  it('answers 404 for the id of a single transaction', async () => {
    const { call, post, nubank } = await setup();
    const opening = await post<Transaction>('/transactions', {
      accountId: nubank.id,
      kind: 'opening_balance',
      date: '2026-12-01',
      amount: brl('1500'),
    });

    expect((await call('GET', `/transfers/${opening.id}`)).status).toBe(404);
  });
});

describe('PATCH /api/transfers/:id', () => {
  it('changes both legs together', async () => {
    const { call, post, nubank, inter, withdrawal, transactions, balances } = await setup();
    const created = await post<Transfer>('/transfers', withdrawal);

    const { status, body } = await call<Transfer>('PATCH', `/transfers/${created.id}`, {
      toAccountId: inter.id,
      date: '2026-12-08',
      amount: brl('350.10'),
      description: 'Pix',
    });

    expect(status).toBe(200);
    expect(body).toMatchObject({
      fromAccountId: nubank.id,
      toAccountId: inter.id,
      date: '2026-12-08',
      amount: brl('350.10'),
      description: 'Pix',
    });
    expect(
      (await transactions()).map(({ accountId, date, description }) => ({
        accountId,
        date,
        description,
      })),
    ).toEqual([
      { accountId: nubank.id, date: '2026-12-08', description: 'Pix' },
      { accountId: inter.id, date: '2026-12-08', description: 'Pix' },
    ]);
    expect(await balances()).toMatchObject({
      [nubank.id]: '-350.10',
      [withdrawal.toAccountId]: '0.00',
      [inter.id]: '350.10',
    });
  });

  it('can swap the accounts, reversing the transfer', async () => {
    const { call, post, nubank, wallet, withdrawal, balances } = await setup();
    const created = await post<Transfer>('/transfers', withdrawal);

    const { body } = await call<Transfer>('PATCH', `/transfers/${created.id}`, {
      fromAccountId: wallet.id,
      toAccountId: nubank.id,
    });

    expect(body).toMatchObject({ fromAccountId: wallet.id, toAccountId: nubank.id });
    expect(await balances()).toMatchObject({ [nubank.id]: '200.00', [wallet.id]: '-200.00' });
  });

  it('checks the rules on the transfer as it would be saved', async () => {
    const { call, post, withdrawal } = await setup();
    const created = await post<Transfer>('/transfers', withdrawal);

    const response = await call('PATCH', `/transfers/${created.id}`, {
      toAccountId: withdrawal.fromAccountId,
    });

    expect(response.status).toBe(400);
    expect(issuePaths(response)).toEqual(['toAccountId']);
  });

  it('keeps an archived account it already has, but cannot move to one', async () => {
    const { call, post, wallet, inter, withdrawal } = await setup();
    const created = await post<Transfer>('/transfers', withdrawal);
    await call('PATCH', `/accounts/${wallet.id}`, { archived: true });
    await call('PATCH', `/accounts/${inter.id}`, { archived: true });

    const kept = await call('PATCH', `/transfers/${created.id}`, { description: 'Saque 24h' });
    const moved = await call('PATCH', `/transfers/${created.id}`, { toAccountId: inter.id });

    expect(kept.status).toBe(200);
    expect([moved.status, errorCode(moved)]).toEqual([422, 'account_archived']);
    expect((await call<Transfer>('GET', `/transfers/${created.id}`)).body).toMatchObject({
      toAccountId: wallet.id,
      description: 'Saque 24h',
    });
  });

  it('answers 404 for a transfer that does not exist', async () => {
    const { call } = await setup();

    expect((await call('PATCH', '/transfers/missing', { description: 'x' })).status).toBe(404);
  });
});

describe('DELETE /api/transfers/:id', () => {
  it('deletes both legs', async () => {
    const { call, post, withdrawal, transactions } = await setup();
    const { id } = await post<Transfer>('/transfers', withdrawal);

    const deleted = await call('DELETE', `/transfers/${id}`);

    expect(deleted).toEqual({ status: 204, body: undefined });
    expect(await transactions()).toEqual([]);
    expect((await call('DELETE', `/transfers/${id}`)).status).toBe(404);
  });
});
