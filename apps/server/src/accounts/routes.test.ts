import type { Account, AccountBalance, TransactionPage } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

function setup() {
  const { db } = openMigratedTestDatabase();
  const app = createApp({ db });

  async function call<T>(method: string, path: string, body?: unknown) {
    const response = await app.request(`/api/accounts${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as T };
  }

  async function create(name: string, type = 'checking') {
    return (await call<Account>('POST', '', { name, type })).body;
  }

  async function names(query = '') {
    return (await call<Account[]>('GET', query)).body.map((account) => account.name);
  }

  /** Reads another part of the API, such as the transactions an account creation added. */
  async function get<T>(path: string) {
    return (await (await app.request(`/api${path}`)).json()) as T;
  }

  return { call, create, names, get };
}

describe('POST /api/accounts', () => {
  it('creates an account', async () => {
    const { call } = setup();

    const { status, body } = await call<Account>('POST', '', {
      name: ' Nubank ',
      type: 'checking',
    });

    expect(status).toBe(201);
    expect(body).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Nubank',
      type: 'checking',
      currency: 'BRL',
      archived: false,
      card: null,
      createdAt: expect.any(String),
      updatedAt: body.createdAt,
    });
  });

  it('lists the invalid fields', async () => {
    const { call } = setup();

    const { status, body } = await call<ErrorBody>('POST', '', { name: '', type: 'brokerage' });

    expect(status).toBe(400);
    expect(body.error.code).toBe('invalid_input');
    expect(body.error.issues?.map((issue) => issue.path)).toEqual(['name', 'type']);
  });

  it('refuses a name that is already used, ignoring case', async () => {
    const { call, create } = setup();
    await create('Nubank');

    const { status, body } = await call<ErrorBody>('POST', '', {
      name: 'NUBANK',
      type: 'credit_card',
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe('account_name_taken');
  });

  it('saves an opening balance with the account', async () => {
    const { call, get } = setup();

    const { status, body: account } = await call<Account>('POST', '', {
      name: 'Cartão Nubank',
      type: 'credit_card',
      openingBalance: { date: '2026-12-01', amount: { amount: '-1338.67', currency: 'BRL' } },
    });

    expect(status).toBe(201);
    expect(account).not.toHaveProperty('openingBalance');
    expect((await get<TransactionPage>('/transactions')).items).toMatchObject([
      { accountId: account.id, kind: 'opening_balance', date: '2026-12-01' },
    ]);
    expect(await get<AccountBalance[]>('/balances')).toEqual([
      { accountId: account.id, balance: { amount: '-1338.67', currency: 'BRL' } },
    ]);
  });

  it('refuses an opening balance without a date, and saves nothing', async () => {
    const { call, names } = setup();

    const { status, body } = await call<ErrorBody>('POST', '', {
      name: 'Nubank',
      type: 'checking',
      openingBalance: { amount: { amount: '100', currency: 'BRL' } },
    });

    expect(status).toBe(400);
    expect(body.error.code).toBe('invalid_input');
    expect(await names('?includeArchived=true')).toEqual([]);
  });
});

describe('GET /api/accounts', () => {
  it('lists active accounts by name, ignoring case', async () => {
    const { create, names } = setup();
    await create('nubank');
    await create('Carteira', 'cash');
    await create('Banco Inter');

    expect(await names()).toEqual(['Banco Inter', 'Carteira', 'nubank']);
  });

  it('includes archived accounts only when asked, after the active ones', async () => {
    const { call, create, names } = setup();
    const old = await create('Antigo');
    await create('Nubank');
    await call('PATCH', `/${old.id}`, { archived: true });

    expect(await names()).toEqual(['Nubank']);
    expect(await names('?includeArchived=true')).toEqual(['Nubank', 'Antigo']);
  });
});

describe('GET /api/accounts/:id', () => {
  it('returns one account', async () => {
    const { call, create } = setup();
    const account = await create('Nubank');

    expect(await call<Account>('GET', `/${account.id}`)).toEqual({ status: 200, body: account });
  });

  it('answers 404 for an unknown id', async () => {
    const { call } = setup();

    const { status, body } = await call<ErrorBody>('GET', '/0193a5b2-0000-7000-8000-000000000000');

    expect(status).toBe(404);
    expect(body.error).toEqual({ code: 'not_found', message: 'Account not found' });
  });
});

describe('PATCH /api/accounts/:id', () => {
  it('renames, retypes and archives', async () => {
    const { call, create } = setup();
    const account = await create('Nubank');

    const { status, body } = await call<Account>('PATCH', `/${account.id}`, {
      name: 'Cartão Nubank',
      type: 'credit_card',
      archived: true,
    });

    expect(status).toBe(200);
    expect(body).toMatchObject({
      id: account.id,
      name: 'Cartão Nubank',
      type: 'credit_card',
      archived: true,
      createdAt: account.createdAt,
    });
  });

  it('allows changing only the letter case of the same account', async () => {
    const { call, create } = setup();
    const account = await create('nubank');

    const { status, body } = await call<Account>('PATCH', `/${account.id}`, { name: 'Nubank' });

    expect(status).toBe(200);
    expect(body.name).toBe('Nubank');
  });

  it('refuses to take the name of another account', async () => {
    const { call, create } = setup();
    await create('Nubank');
    const other = await create('Inter');

    const { status } = await call('PATCH', `/${other.id}`, { name: 'nubank' });

    expect(status).toBe(409);
  });

  it('refuses to change the currency', async () => {
    const { call, create } = setup();
    const account = await create('Nubank');

    const { status, body } = await call<ErrorBody>('PATCH', `/${account.id}`, { currency: 'USD' });

    expect(status).toBe(400);
    expect(body.error.code).toBe('invalid_input');
  });

  it('answers 404 for an unknown id', async () => {
    const { call } = setup();

    const { status } = await call('PATCH', '/missing', { archived: true });

    expect(status).toBe(404);
  });
});
