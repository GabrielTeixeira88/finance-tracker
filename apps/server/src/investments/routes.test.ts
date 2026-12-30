import type {
  Account,
  AccountBalance,
  Activity,
  Asset,
  CreateActivityInput,
  Portfolio,
} from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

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

  const broker = await post<Account>('/accounts', { name: 'Corretora', type: 'investment' });
  const bank = await post<Account>('/accounts', { name: 'Banco', type: 'checking' });
  const share = await post<Asset>('/assets', {
    code: 'xsan3',
    name: 'Saneamento Serra',
    class: 'stock',
  });
  const buy: CreateActivityInput = {
    accountId: broker.id,
    assetId: share.id,
    type: 'buy',
    date: '2026-12-01',
    quantity: '100',
    amount: brl('1000.00'),
    fees: brl('5.00'),
  };
  const add = (changes: Partial<CreateActivityInput> = {}) =>
    call<Activity>('POST', '/activities', { ...buy, ...changes });
  const sell = { type: 'sell', date: '2026-12-10', fees: null } as const;
  const portfolio = async (date = '2026-12-30') =>
    (await call<Portfolio>('GET', `/portfolio?date=${date}`)).body;
  const cash = async (date = '2026-12-30') => {
    const { body } = await call<AccountBalance[]>('GET', `/balances?date=${date}`);
    return body.find(({ accountId }) => accountId === broker.id)?.balance.amount;
  };

  return { call, post, broker, bank, share, buy, sell, add, portfolio, cash };
}

const errorCode = (response: { body: unknown }) => (response.body as ErrorBody).error.code;
const issuePaths = (response: { body: unknown }) =>
  (response.body as ErrorBody).error.issues?.map((issue) => issue.path);

describe('/api/assets', () => {
  it('creates, changes and lists assets by code', async () => {
    const { call, share } = await setup();
    expect(share).toMatchObject({ code: 'XSAN3', class: 'stock', currency: 'BRL' });
    await call('POST', '/assets', { code: 'BTC', name: 'Bitcoin', class: 'crypto' });

    const changed = await call<Asset>('PATCH', `/assets/${share.id}`, { name: 'Serra S.A.' });
    expect(changed.body).toMatchObject({ code: 'XSAN3', name: 'Serra S.A.' });
    const { body } = await call<Asset[]>('GET', '/assets');
    expect(body.map(({ code }) => code)).toEqual(['BTC', 'XSAN3']);
  });

  it('refuses a code already used, whatever its case', async () => {
    const { call } = await setup();
    const again = await call('POST', '/assets', { code: 'Xsan3', name: 'Outra', class: 'etf' });
    expect(again.status).toBe(409);
    expect(errorCode(again)).toBe('asset_code_taken');
  });

  it('deletes an asset only while it has no activities', async () => {
    const { call, add, share } = await setup();
    const { body: activity } = await add();
    await call('PUT', `/assets/${share.id}/prices/2026-12-05`, { price: brl('11') });
    expect(errorCode(await call('DELETE', `/assets/${share.id}`))).toBe('asset_in_use');
    await call('DELETE', `/activities/${activity.id}`);
    expect((await call('DELETE', `/assets/${share.id}`)).status).toBe(204);
    expect((await call('GET', `/assets/${share.id}`)).status).toBe(404);
  });
});

describe('/api/activities', () => {
  it('saves exact values', async () => {
    const { add, buy } = await setup();
    const { status, body } = await add({ quantity: '0.0421' });
    expect(status).toBe(201);
    expect(body).toMatchObject({ ...buy, quantity: '0.0421' });
  });

  it('lists them newest first', async () => {
    const { call, add } = await setup();
    await add({ date: '2026-12-02' });
    await add({ date: '2026-12-03', type: 'dividend', quantity: null, fees: null });
    await add({ date: '2026-12-01' });
    const { body } = await call<Activity[]>('GET', '/activities');
    expect(body.map(({ date, type }) => `${date} ${type}`)).toEqual([
      '2026-12-03 dividend',
      '2026-12-02 buy',
      '2026-12-01 buy',
    ]);
  });

  it('checks the account and the asset', async () => {
    const { call, add, bank, broker } = await setup();
    expect(errorCode(await add({ accountId: 'missing' }))).toBe('unknown_account');
    expect(errorCode(await add({ accountId: bank.id }))).toBe('not_an_investment_account');
    expect(errorCode(await add({ assetId: 'missing' }))).toBe('unknown_asset');
    expect(issuePaths(await add({ quantity: null }))).toEqual(['quantity']);
    await call('PATCH', `/accounts/${broker.id}`, { archived: true });
    expect(errorCode(await add())).toBe('account_archived');
  });

  it('never leaves more sold than was held', async () => {
    const { call, add, sell, buy } = await setup();
    const { body: bought } = await add();
    expect(errorCode(await add({ ...sell, quantity: '101' }))).toBe('oversold');
    expect(errorCode(await add({ ...sell, date: '2026-11-30' }))).toBe('oversold');
    await add({ ...sell, quantity: '100' });

    const path = `/activities/${bought.id}`;
    expect(errorCode(await call('PATCH', path, { quantity: '99' }))).toBe('oversold');
    expect(errorCode(await call('PATCH', path, { date: '2026-12-11' }))).toBe('oversold');
    expect(errorCode(await call('DELETE', path))).toBe('oversold');
    // Nothing changed.
    expect((await call<Activity>('GET', path)).body).toMatchObject(buy);
    expect((await call<Activity[]>('GET', '/activities')).body).toHaveLength(2);
  });

  it('checks the rules again after a change', async () => {
    const { call, add } = await setup();
    const { body: bought } = await add();
    const change = (changes: object) => call('PATCH', `/activities/${bought.id}`, changes);
    expect(issuePaths(await change({ type: 'dividend' }))).toEqual(['quantity', 'fees']);
    const income = await change({ type: 'dividend', quantity: null, fees: null });
    expect(income.body).toMatchObject({ type: 'dividend', quantity: null, fees: brl('0.00') });
  });

  it('refuses a position worth more than can be added up', async () => {
    const { call, add, share } = await setup();
    await add({ quantity: '1000000000' });
    const priced = await call('PUT', `/assets/${share.id}/prices/2026-12-05`, {
      price: brl('1000000'),
    });
    expect(errorCode(priced)).toBe('value_too_large');
  });

  it('keeps the type of an account that has them', async () => {
    const { call, add, broker } = await setup();
    await add();
    const changed = await call('PATCH', `/accounts/${broker.id}`, { type: 'checking' });
    expect(errorCode(changed)).toBe('account_has_activities');
  });
});

describe('GET /api/portfolio', () => {
  it('moves the cash of the account once', async () => {
    const { call, add, bank, broker, sell, cash } = await setup();
    await call('POST', '/transfers', {
      fromAccountId: bank.id,
      toAccountId: broker.id,
      date: '2026-11-30',
      amount: brl('2000'),
    });
    await add({ type: 'opening', date: '2026-11-01', fees: null });
    expect(await cash()).toBe('2000.00');
    await add();
    expect(await cash()).toBe('995.00');
    await add({ ...sell, quantity: '50', amount: brl('600'), fees: brl('1') });
    await add({ type: 'dividend', quantity: null, amount: brl('30'), fees: null });
    await add({ type: 'fee', assetId: null, quantity: null, amount: brl('9'), fees: null });
    expect(await cash()).toBe('1615.00');
    expect(await cash('2026-11-30')).toBe('2000.00');
  });

  it('values positions at the last price known that day', async () => {
    const { call, add, share, broker, portfolio } = await setup();
    await add();
    const price = (date: string, amount: string) =>
      call('PUT', `/assets/${share.id}/prices/${date}`, { price: brl(amount) });
    await price('2026-12-05', '11');
    await price('2026-12-20', '12.345678');
    await price('2026-12-20', '12.5');

    expect((await portfolio('2026-12-04')).positions).toMatchObject([
      { price: brl('10.00'), priceDate: '2026-12-01', value: brl('1000.00') },
    ]);
    expect((await portfolio('2026-12-19')).positions).toMatchObject([{ value: brl('1100.00') }]);
    const { positions, totals } = await portfolio();
    expect(positions).toEqual([
      {
        accountId: broker.id,
        assetId: share.id,
        openedOn: '2026-12-01',
        quantity: '100',
        cost: brl('1005.00'),
        averagePrice: brl('10.05'),
        price: brl('12.50'),
        priceDate: '2026-12-20',
        value: brl('1250.00'),
        income: brl('0.00'),
        realized: brl('0.00'),
        totalReturn: brl('245.00'),
      },
    ]);
    // The account was never given the money, so its cash is negative.
    expect(totals).toEqual([
      {
        currency: 'BRL',
        value: brl('245.00'),
        cost: brl('1005.00'),
        income: brl('0.00'),
        totalReturn: brl('245.00'),
      },
    ]);
    expect((await portfolio('2026-11-01')).positions).toEqual([]);

    expect((await call('DELETE', `/assets/${share.id}/prices/2026-12-20`)).status).toBe(204);
    expect((await portfolio()).positions).toMatchObject([{ value: brl('1100.00') }]);
    expect((await price('2026-13-01', '1')).status).toBe(400);
  });

  it('lists what was sold apart', async () => {
    const { add, sell, portfolio } = await setup();
    await add();
    await add({ ...sell, quantity: '100', amount: brl('1200') });
    const { positions, closed, cash } = await portfolio();
    expect(positions).toEqual([]);
    expect(closed).toMatchObject([
      { closedOn: '2026-12-10', proceeds: brl('1200.00'), result: brl('195.00') },
    ]);
    expect(cash).toMatchObject([{ balance: brl('195.00') }]);
    expect((await portfolio('2026-12-09')).closed).toEqual([]);
  });
});
