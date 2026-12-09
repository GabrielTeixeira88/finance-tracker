import type { Account, PluggyConnection, PluggyConnectionDetails } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';
import { createPluggyClient } from './client.ts';
import { fakeAccount, fakeItem, fakePluggyClient } from './fake-client.ts';

const ITEM = 'item-1';
const CHECKING = 'pluggy-checking';
const CARD = 'pluggy-card';

/** The API with a fake Pluggy that has one item, with a checking account and a card. */
async function setup({ configured = true } = {}) {
  const { db } = openMigratedTestDatabase();
  const { client, fake } = fakePluggyClient({
    items: [fakeItem({ id: ITEM, connectorName: 'MeuPluggy' })],
    accounts: [
      fakeAccount({ id: CHECKING, itemId: ITEM, name: 'Conta Fictícia', number: '0000-0' }),
      fakeAccount({ id: CARD, itemId: ITEM, kind: 'credit_card', name: 'Cartão Fictício' }),
    ],
  });
  const app = createApp({ db, pluggy: configured ? client : null });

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

  const nubank = await post<Account>('/accounts', { name: 'Nubank', type: 'checking' });
  const card = await post<Account>('/accounts', { name: 'Cartão Nubank', type: 'credit_card' });
  const connect = () => call<PluggyConnection>('POST', '/pluggy/connections', { itemId: ITEM });
  const link = (connectionId: string, pluggyAccountId: string, accountId: string | null) =>
    call<PluggyConnection>(
      'PUT',
      `/pluggy/connections/${connectionId}/accounts/${pluggyAccountId}`,
      {
        accountId,
      },
    );

  return { db, fake, call, nubank, card, connect, link };
}

const errorOf = (response: { body: unknown }) => (response.body as ErrorBody).error;

describe('GET /api/pluggy/status', () => {
  it('says whether Pluggy is set up, and nothing else', async () => {
    const { db } = openMigratedTestDatabase();
    const credentials = { clientId: 'fake-client-id', clientSecret: 'fake-client-secret' };
    const withPluggy = createApp({ db, pluggy: createPluggyClient(credentials) });
    const without = createApp({ db });

    const answer = await withPluggy.request('/api/pluggy/status');
    const text = await answer.text();
    expect(JSON.parse(text)).toEqual({ configured: true });
    expect(text).not.toContain('fake-client');

    expect(await (await without.request('/api/pluggy/status')).json()).toEqual({
      configured: false,
    });
  });
});

describe('POST /api/pluggy/connections', () => {
  it('adds a connection Pluggy has, named after its institution', async () => {
    const { call, connect } = await setup();

    const response = await connect();

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ itemId: ITEM, name: 'MeuPluggy', links: [] });
    expect((await call<PluggyConnection[]>('GET', '/pluggy/connections')).body).toEqual([
      response.body,
    ]);
  });

  it('adds each connection once', async () => {
    const { connect } = await setup();
    await connect();

    const again = await connect();

    expect(again.status).toBe(409);
    expect(errorOf(again).code).toBe('connection_exists');
  });

  it('refuses an item Pluggy does not have', async () => {
    const { call } = await setup();

    const response = await call('POST', '/pluggy/connections', { itemId: 'item-unknown' });

    expect(response.status).toBe(422);
    expect(errorOf(response).code).toBe('unknown_pluggy_item');
  });

  it('refuses an empty item id', async () => {
    const { call } = await setup();

    const response = await call('POST', '/pluggy/connections', { itemId: '  ' });

    expect(response.status).toBe(400);
    expect(errorOf(response).issues?.map((issue) => issue.path)).toEqual(['itemId']);
  });

  it('needs Pluggy to be set up', async () => {
    const { connect } = await setup({ configured: false });

    const response = await connect();

    expect(response.status).toBe(503);
    expect(errorOf(response).code).toBe('pluggy_not_configured');
  });

  it.each([
    ['pluggy_unauthorized', 502],
    ['pluggy_unavailable', 503],
    ['pluggy_rate_limited', 503],
    ['pluggy_unexpected_response', 502],
  ] as const)('passes on %s from Pluggy, saving nothing', async (failure, status) => {
    const { fake, call, connect } = await setup();
    fake.failure = failure;

    const response = await connect();

    expect(response.status).toBe(status);
    expect(errorOf(response).code).toBe(failure);
    expect((await call('GET', '/pluggy/connections')).body).toEqual([]);
  });
});

describe('GET /api/pluggy/connections/:id', () => {
  it('adds what Pluggy says of the connection now, with its accounts and their links', async () => {
    const { call, nubank, connect, link } = await setup();
    const { body: connection } = await connect();
    await link(connection.id, CHECKING, nubank.id);

    const { body } = await call<PluggyConnectionDetails>(
      'GET',
      `/pluggy/connections/${connection.id}`,
    );

    expect(body).toEqual({
      ...connection,
      links: [{ pluggyAccountId: CHECKING, accountId: nubank.id }],
      status: 'UPDATED',
      errorCode: null,
      lastUpdatedAt: '2026-12-08T06:00:00.000Z',
      consentExpiresAt: null,
      accounts: [
        {
          pluggyAccountId: CHECKING,
          name: 'Conta Fictícia',
          number: '0000-0',
          kind: 'bank',
          currency: 'BRL',
          accountId: nubank.id,
        },
        {
          pluggyAccountId: CARD,
          name: 'Cartão Fictício',
          number: null,
          kind: 'credit_card',
          currency: 'BRL',
          accountId: null,
        },
      ],
    });
  });

  it('says when Pluggy no longer has the connection', async () => {
    const { fake, call, connect } = await setup();
    const { body: connection } = await connect();
    fake.data.items = [];

    const response = await call('GET', `/pluggy/connections/${connection.id}`);

    expect(response.status).toBe(422);
    expect(errorOf(response).code).toBe('unknown_pluggy_item');
  });

  it('answers 404 for a connection the app does not have, without asking Pluggy', async () => {
    const { fake, call } = await setup();

    expect((await call('GET', '/pluggy/connections/nope')).status).toBe(404);
    expect(fake.calls).toBe(0);
  });
});

describe('PUT /api/pluggy/connections/:id/accounts/:pluggyAccountId', () => {
  it('links a Pluggy account to an account, then moves or removes the link', async () => {
    const { call, nubank, card, connect, link } = await setup();
    const { body: connection } = await connect();

    expect((await link(connection.id, CARD, card.id)).body.links).toEqual([
      { pluggyAccountId: CARD, accountId: card.id },
    ]);
    // Linking it again moves the link.
    const wallet = (
      await call<Account>('POST', '/accounts', { name: 'Outro cartão', type: 'credit_card' })
    ).body;
    expect((await link(connection.id, CARD, wallet.id)).body.links).toEqual([
      { pluggyAccountId: CARD, accountId: wallet.id },
    ]);
    expect((await link(connection.id, CARD, null)).body.links).toEqual([]);
    // Removing a link that isn't there is fine.
    expect((await link(connection.id, CARD, null)).status).toBe(200);
    expect((await link(connection.id, CHECKING, nubank.id)).status).toBe(200);
  });

  it('links each account to one Pluggy account at most', async () => {
    const { nubank, connect, link } = await setup();
    const { body: connection } = await connect();
    await link(connection.id, CHECKING, nubank.id);

    const response = await link(connection.id, CARD, nubank.id);

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('account_already_linked');
  });

  it('refuses an account that is missing, archived or in another currency', async () => {
    const { fake, call, nubank, connect, link } = await setup();
    const { body: connection } = await connect();

    expect(errorOf(await link(connection.id, CHECKING, 'nope')).code).toBe('unknown_account');

    await call('PATCH', `/accounts/${nubank.id}`, { archived: true });
    expect(errorOf(await link(connection.id, CHECKING, nubank.id)).code).toBe('account_archived');

    await call('PATCH', `/accounts/${nubank.id}`, { archived: false });
    fake.data.accounts = fake.data.accounts.map((account) => ({ ...account, currency: 'USD' }));
    const response = await link(connection.id, CHECKING, nubank.id);
    expect(response.status).toBe(422);
    expect(errorOf(response).code).toBe('currency_mismatch');
  });

  it('answers 404 for a Pluggy account the connection does not have', async () => {
    const { nubank, connect, link } = await setup();
    const { body: connection } = await connect();

    expect((await link(connection.id, 'pluggy-other', nubank.id)).status).toBe(404);
    expect((await link('nope', CHECKING, nubank.id)).status).toBe(404);
  });
});

describe('DELETE /api/pluggy/connections/:id', () => {
  it('forgets the connection and its links, without asking Pluggy', async () => {
    const { db, fake, call, nubank, connect, link } = await setup();
    const { body: connection } = await connect();
    await link(connection.id, CHECKING, nubank.id);
    const calls = fake.calls;

    expect((await call('DELETE', `/pluggy/connections/${connection.id}`)).status).toBe(204);

    expect((await call('GET', '/pluggy/connections')).body).toEqual([]);
    expect(db.prepare('SELECT count(*) AS count FROM pluggy_account_link').get()).toEqual({
      count: 0n,
    });
    expect(fake.calls).toBe(calls);
    expect((await call('DELETE', `/pluggy/connections/${connection.id}`)).status).toBe(404);
  });
});
