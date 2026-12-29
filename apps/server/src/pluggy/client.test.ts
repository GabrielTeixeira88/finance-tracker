import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPluggyClient, type Fetch, PluggyError } from './client.ts';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/synthetic/${name}`, import.meta.url), 'utf8');

const ITEM = '00000000-0000-4000-8000-00000000a001';
const CHECKING = '00000000-0000-4000-8000-00000000b001';
const CARD = '00000000-0000-4000-8000-00000000b002';
const credentials = { clientId: 'fake-client-id', clientSecret: 'fake-client-secret' };

interface Call {
  method: string;
  path: string;
  query: Record<string, string>;
  key: string | null;
  body: unknown;
}

type Answer = Response | (() => Response) | Error;

const json = (text: string, status = 200) =>
  new Response(text, { status, headers: { 'content-type': 'application/json' } });

/**
 * A fake Pluggy: answers each "METHOD /path" from `routes`, and hands out a new API key on
 * every authentication. Calls are recorded, query strings apart.
 */
function fakePluggy(routes: Record<string, Answer | Answer[]> = {}) {
  const calls: Call[] = [];
  let keys = 0;
  const fetch: Fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    const method = init.method ?? 'GET';
    const headers = new Headers(init.headers);
    calls.push({
      method,
      path: pathname,
      query: Object.fromEntries(searchParams),
      key: headers.get('x-api-key'),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const route = `${method} ${pathname}`;
    let answer = routes[route];
    if (Array.isArray(answer)) answer = answer.shift();
    if (answer === undefined && route === 'POST /auth') {
      keys += 1;
      return json(JSON.stringify({ apiKey: `key-${keys}` }));
    }
    if (answer instanceof Error) throw answer;
    if (typeof answer === 'function') return answer();
    return answer ?? new Response(null, { status: 404 });
  };
  return { fetch, calls };
}

async function failure(promise: Promise<unknown>): Promise<PluggyError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PluggyError) return error;
    throw error;
  }
  throw new Error('Expected a PluggyError');
}

describe('createPluggyClient', () => {
  it('reads a connection', async () => {
    const pluggy = fakePluggy({ [`GET /items/${ITEM}`]: json(fixture('item.json')) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect(await client.getItem(ITEM)).toEqual({
      id: ITEM,
      connectorName: 'MeuPluggy',
      status: 'UPDATED',
      errorCode: null,
      lastUpdatedAt: '2026-12-08T06:00:00.000Z',
      consentExpiresAt: '2027-11-01T12:00:00.000Z',
    });
  });

  it('lists accounts, telling cards from bank accounts', async () => {
    const pluggy = fakePluggy({ 'GET /accounts': json(fixture('accounts.json')) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect(await client.listAccounts(ITEM)).toEqual([
      {
        id: CHECKING,
        itemId: ITEM,
        kind: 'bank',
        name: 'Conta Fictícia',
        number: '0000-0',
        currency: 'BRL',
      },
      {
        id: CARD,
        itemId: ITEM,
        kind: 'credit_card',
        name: 'Cartão Fictício',
        number: '0000',
        currency: 'BRL',
      },
    ]);
    expect(pluggy.calls.at(-1)?.query).toEqual({ itemId: ITEM, pageSize: '500', page: '1' });
  });

  it('lists accounts over several pages', async () => {
    const page = (n: number) =>
      json(
        JSON.stringify({
          totalPages: 2,
          results: [
            {
              id: `account-${n}`,
              itemId: ITEM,
              type: 'BANK',
              name: `Conta ${n}`,
              currencyCode: 'BRL',
            },
          ],
        }),
      );
    const pluggy = fakePluggy({ 'GET /accounts': [page(1), page(2)] });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect((await client.listAccounts(ITEM)).map((account) => account.id)).toEqual([
      'account-1',
      'account-2',
    ]);
  });

  it('lists transactions over every page, with their exact amounts', async () => {
    const pluggy = fakePluggy({
      'GET /v2/transactions': [
        json(fixture('transactions-checking-1.json')),
        json(fixture('transactions-checking-2.json')),
      ],
    });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    const transactions = await client.listTransactions(CHECKING, {
      from: '2026-11-01',
      to: '2026-12-08',
    });

    expect(transactions).toEqual([
      {
        id: '00000000-0000-4000-8000-00000000c001',
        date: '2026-11-03T00:00:00.000Z',
        description: 'Padaria Pão Doce',
        amount: '-45.9',
        currency: 'BRL',
        amountInAccountCurrency: null,
        pending: false,
        billPayment: false,
      },
      {
        id: '00000000-0000-4000-8000-00000000c002',
        date: '2026-11-05T13:12:44.000Z',
        description: 'Transferência recebida - Empresa Fictícia',
        amount: '6500',
        currency: 'BRL',
        amountInAccountCurrency: null,
        pending: false,
        billPayment: false,
      },
      {
        id: '00000000-0000-4000-8000-00000000c003',
        date: '2026-11-30T02:30:00.000Z',
        description: 'Rendimento',
        amount: '0.1',
        currency: 'BRL',
        amountInAccountCurrency: null,
        pending: false,
        billPayment: false,
      },
      {
        id: '00000000-0000-4000-8000-00000000c004',
        date: '2026-12-01T00:00:00.000Z',
        description: '',
        amount: '-1234567.89',
        currency: 'BRL',
        amountInAccountCurrency: null,
        pending: true,
        billPayment: false,
      },
    ]);
    const queries = pluggy.calls.filter((call) => call.path === '/v2/transactions');
    expect(queries.map((call) => call.query)).toEqual([
      { accountId: CHECKING, dateFrom: '2026-11-01', dateTo: '2026-12-08' },
      { accountId: CHECKING, dateFrom: '2026-11-01', dateTo: '2026-12-08', after: 'cursor-page-2' },
    ]);
  });

  it('reads amounts from their digits, never through a binary fraction', async () => {
    const answer = {
      next: null,
      results: ['100.10', '0.30', '-1234567.89', '9007199254740993.01'].map((amount, n) => ({
        id: `t${n}`,
        date: '2026-11-01T00:00:00.000Z',
        amount,
      })),
    };
    // Written as JSON numbers, digits and all.
    const text = JSON.stringify(answer).replace(/"amount":"([^"]+)"/g, '"amount":$1');
    const pluggy = fakePluggy({ 'GET /v2/transactions': json(text) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    const transactions = await client.listTransactions(CHECKING, {
      from: '2026-11-01',
      to: '2026-11-30',
    });

    expect(transactions.map((transaction) => transaction.amount)).toEqual([
      '100.10',
      '0.30',
      '-1234567.89',
      '9007199254740993.01',
    ]);
  });

  it('keeps card amounts signed as Pluggy sends them, and knows a bill payment', async () => {
    const pluggy = fakePluggy({ 'GET /v2/transactions': json(fixture('transactions-card.json')) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    const transactions = await client.listTransactions(CARD, {
      from: '2026-11-01',
      to: '2026-12-08',
    });

    expect(
      transactions.map(({ amount, pending, billPayment }) => [amount, pending, billPayment]),
    ).toEqual([
      ['75.0', false, false],
      ['-150.0', false, true],
      ['89.9', true, false],
      ['20.0', false, false],
    ]);
  });

  it("gives a foreign purchase's currency and its exact amount in the account's", async () => {
    const pluggy = fakePluggy({ 'GET /v2/transactions': json(fixture('transactions-card.json')) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    const transactions = await client.listTransactions(CARD, {
      from: '2026-11-01',
      to: '2026-12-08',
    });

    expect(
      transactions
        .slice(2)
        .map(({ amount, currency, amountInAccountCurrency }) => [
          amount,
          currency,
          amountInAccountCurrency,
        ]),
    ).toEqual([
      ['89.9', 'BRL', null],
      ['20.0', 'USD', '108.46'],
    ]);
  });

  it('sends the credentials only to authenticate, and the API key with every other call', async () => {
    const pluggy = fakePluggy({ [`GET /items/${ITEM}`]: json(fixture('item.json')) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    await client.getItem(ITEM);

    expect(pluggy.calls).toEqual([
      { method: 'POST', path: '/auth', query: {}, key: null, body: credentials },
      { method: 'GET', path: `/items/${ITEM}`, query: {}, key: 'key-1', body: undefined },
    ]);
  });

  it('keeps the API key until shortly before it expires', async () => {
    let now = 0;
    const item = () => json(fixture('item.json'));
    const pluggy = fakePluggy({ [`GET /items/${ITEM}`]: item });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch, now: () => now });

    await client.getItem(ITEM);
    now = 109 * 60 * 1000;
    await client.getItem(ITEM);
    now = 111 * 60 * 1000;
    await client.getItem(ITEM);

    expect(pluggy.calls.map((call) => call.key ?? call.path)).toEqual([
      '/auth',
      'key-1',
      'key-1',
      '/auth',
      'key-2',
    ]);
  });

  it('replaces a key Pluggy refuses before it should expire, once', async () => {
    const pluggy = fakePluggy({
      [`GET /items/${ITEM}`]: [new Response(null, { status: 401 }), json(fixture('item.json'))],
    });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect((await client.getItem(ITEM)).id).toBe(ITEM);
    expect(pluggy.calls.map((call) => call.key ?? call.path)).toEqual([
      '/auth',
      'key-1',
      '/auth',
      'key-2',
    ]);
  });

  it('says when the credentials are refused', async () => {
    const pluggy = fakePluggy({
      'POST /auth': json('{"code":401,"codeDescription":"CLIENT_KEYS_UNAUTHORIZED"}', 401),
    });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    const error = await failure(client.getItem(ITEM));

    expect(error.code).toBe('pluggy_unauthorized');
    // Tried once: a refused authentication is not retried.
    expect(pluggy.calls).toHaveLength(1);
  });

  it.each([
    [404, 'pluggy_not_found'],
    [429, 'pluggy_rate_limited'],
    [500, 'pluggy_unavailable'],
    [503, 'pluggy_unavailable'],
    [400, 'pluggy_unexpected_response'],
  ] as const)('turns a %i answer into %s', async (status, code) => {
    const pluggy = fakePluggy({ [`GET /items/${ITEM}`]: new Response('{}', { status }) });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect((await failure(client.getItem(ITEM))).code).toBe(code);
  });

  it('says when Pluggy cannot be reached', async () => {
    const pluggy = fakePluggy({ 'POST /auth': new TypeError('fetch failed') });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect((await failure(client.getItem(ITEM))).code).toBe('pluggy_unavailable');
  });

  it('refuses answers it does not understand', async () => {
    const answers = [
      json('not json'),
      json('{"id": "x"}'),
      // An amount written with an exponent is not taken as money.
      json('{"results":[{"id":"t","date":"2026-11-01T00:00:00.000Z","amount":1e3}],"next":null}'),
    ];
    const pluggy = fakePluggy({
      [`GET /items/${ITEM}`]: answers.slice(0, 2),
      'GET /v2/transactions': answers[2] as Response,
    });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    expect((await failure(client.getItem(ITEM))).code).toBe('pluggy_unexpected_response');
    expect((await failure(client.getItem(ITEM))).code).toBe('pluggy_unexpected_response');
    const range = { from: '2026-11-01', to: '2026-11-30' };
    expect((await failure(client.listTransactions(CHECKING, range))).code).toBe(
      'pluggy_unexpected_response',
    );
  });

  it('never puts what Pluggy sent, the credentials or the address in its messages', async () => {
    const secret = 'Padaria Pão Doce -45.90';
    const pluggy = fakePluggy({
      [`GET /items/${ITEM}`]: [
        json(JSON.stringify({ message: secret }), 400),
        json(JSON.stringify({ id: ITEM, connector: { name: 1 }, status: secret })),
      ],
    });
    const client = createPluggyClient(credentials, { fetch: pluggy.fetch });

    for (const error of [
      await failure(client.getItem(ITEM)),
      await failure(client.getItem(ITEM)),
    ]) {
      expect(error.message).not.toContain('Padaria');
      expect(error.message).not.toContain(ITEM);
      expect(error.message).not.toContain('fake-client');
      expect(error.message).not.toContain('pluggy.ai');
    }
  });
});
