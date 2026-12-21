import type {
  Account,
  Import,
  ImportPreview,
  PluggyConnection,
  Transaction,
} from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';
import {
  fakeAccount,
  fakeItem,
  fakePluggyClient,
  fakeTransaction as transaction,
} from './fake-client.ts';

const ITEM = 'item-1';
const CHECKING = 'pluggy-checking';
const CARD = 'pluggy-card';
const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' };

const checkingTransactions = () => [
  // 23:30 on October 31st in São Paulo: outside November, though its UTC date is in it.
  transaction({ id: 'tx-early', date: '2026-11-01T02:30:00.000Z', amount: '-5.00' }),
  transaction({
    id: 'tx-salary',
    date: '2026-11-05T00:00:00.000Z',
    amount: '5000.00',
    description: 'Salário',
  }),
  transaction({
    id: 'tx-bakery',
    date: '2026-11-10T13:20:00.000Z',
    amount: '-12.50',
    description: 'Padaria',
  }),
  transaction({ id: 'tx-zero', date: '2026-11-15T00:00:00.000Z', amount: '0.00' }),
  transaction({
    id: 'tx-bill',
    date: '2026-11-20T00:00:00.000Z',
    amount: '-300.00',
    description: 'Pagamento de fatura',
  }),
  // 23:00 on November 30th in São Paulo: inside November, though its UTC date is not.
  transaction({
    id: 'tx-late',
    date: '2026-12-01T02:00:00.000Z',
    amount: '-80.00',
    description: 'Mercado',
  }),
];

const cardTransactions = () => [
  transaction({
    id: 'card-buy',
    date: '2026-11-12T00:00:00.000Z',
    amount: '89.90',
    description: 'Livraria',
  }),
  transaction({
    id: 'card-payment',
    date: '2026-11-20T00:00:00.000Z',
    amount: '-300.00',
    description: 'Pagamento recebido',
  }),
  transaction({
    id: 'card-pending',
    date: '2026-11-28T00:00:00.000Z',
    amount: '39.90',
    description: 'Streaming',
    pending: true,
  }),
];

/** The API with a fake Pluggy, and two accounts linked to its checking account and card. */
async function setup() {
  const { db } = openMigratedTestDatabase();
  const { client, fake } = fakePluggyClient({
    items: [fakeItem({ id: ITEM })],
    accounts: [
      fakeAccount({ id: CHECKING, itemId: ITEM, name: 'Conta Fictícia' }),
      fakeAccount({ id: CARD, itemId: ITEM, kind: 'credit_card', name: 'Cartão Fictício' }),
    ],
    transactions: { [CHECKING]: checkingTransactions(), [CARD]: cardTransactions() },
  });
  const app = createApp({ db, pluggy: client });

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
  const connection = await post<PluggyConnection>('/pluggy/connections', { itemId: ITEM });
  for (const [pluggyAccountId, accountId] of [
    [CHECKING, nubank.id],
    [CARD, card.id],
  ]) {
    await call('PUT', `/pluggy/connections/${connection.id}/accounts/${pluggyAccountId}`, {
      accountId,
    });
  }

  const preview = (accountId: string, days: object = NOVEMBER) =>
    call<ImportPreview>('POST', '/pluggy/sync/preview', { accountId, ...days });
  const sync = (accountId: string, rows: object[], days: object = NOVEMBER) =>
    call<Import>('POST', '/pluggy/sync', { accountId, ...days, rows });
  /** The account's transactions as [date, amount in micros, kind, Pluggy's id]. */
  const saved = (accountId: string) =>
    db
      .prepare(
        `SELECT date, amount_micros, kind, external_id FROM "transaction"
         WHERE account_id = ? ORDER BY date, id`,
      )
      .all(accountId)
      .map((row) => Object.values(row));
  const imports = () => db.prepare('SELECT count(*) AS count FROM import').get()?.count;

  return { db, fake, call, nubank, card, preview, sync, saved, imports };
}

const errorOf = (response: { body: unknown }) => (response.body as ErrorBody).error;

/** Each row as [date, amount, description, Pluggy's id, pending, status]. */
const rowsOf = (preview: ImportPreview) =>
  preview.rows.map((row) => [
    row.date,
    row.amount.amount,
    row.description,
    row.externalId,
    row.pending,
    row.status,
  ]);

describe('POST /api/pluggy/sync/preview', () => {
  it('lists the transactions on the days asked, by their day in Brazil, saving nothing', async () => {
    const { preview, nubank, saved, imports } = await setup();

    const { status, body } = await preview(nubank.id);

    expect(status).toBe(200);
    expect(body.format).toBe('pluggy');
    expect(body.skipped).toBe(1);
    expect(body.rows.map((row) => row.index)).toEqual([0, 1, 2, 3]);
    expect(rowsOf(body)).toEqual([
      ['2026-11-05', '5000.00', 'Salário', 'tx-salary', false, 'new'],
      ['2026-11-10', '-12.50', 'Padaria', 'tx-bakery', false, 'new'],
      ['2026-11-20', '-300.00', 'Pagamento de fatura', 'tx-bill', false, 'new'],
      ['2026-11-30', '-80.00', 'Mercado', 'tx-late', false, 'new'],
    ]);
    expect(saved(nubank.id)).toEqual([]);
    expect(imports()).toBe(0n);
  });

  it('turns card charges into money going out, and marks pending ones', async () => {
    const { preview, card } = await setup();

    const { body } = await preview(card.id);

    expect(rowsOf(body)).toEqual([
      ['2026-11-12', '-89.90', 'Livraria', 'card-buy', false, 'new'],
      ['2026-11-20', '300.00', 'Pagamento recebido', 'card-payment', false, 'new'],
      ['2026-11-28', '-39.90', 'Streaming', 'card-pending', true, 'new'],
    ]);
  });

  it('takes a foreign purchase at its amount in reais, leaving out one without it', async () => {
    const { fake, preview, sync, card, saved } = await setup();
    const abroad = { date: '2026-11-15T00:00:00.000Z', currency: 'USD' };
    fake.data.transactions[CARD] = [
      transaction({ ...abroad, id: 'usd', amount: '20', amountInAccountCurrency: '108.46' }),
      transaction({ ...abroad, id: 'usd-pending', amount: '35', pending: true }),
    ];

    const { body } = await preview(card.id);

    expect(body.rows.map((row) => [row.externalId, row.amount])).toEqual([
      ['usd', { amount: '-108.46', currency: 'BRL' }],
    ]);
    expect([body.skipped, body.unconverted]).toEqual([0, 1]);
    await sync(card.id, [{ externalId: 'usd' }]);
    expect(saved(card.id)).toEqual([['2026-11-15', -108_460_000n, 'expense', 'usd']]);
  });

  it('marks what Pluggy calls a bill payment, whatever its description', async () => {
    const { fake, preview, card } = await setup();
    fake.data.transactions[CARD] = cardTransactions().map((item) =>
      item.id === 'card-payment' ? { ...item, description: 'Crédito', billPayment: true } : item,
    );

    const { body } = await preview(card.id);

    expect(body.rows.map((row) => [row.externalId, row.billPayment])).toEqual([
      ['card-buy', false],
      ['card-payment', true],
      ['card-pending', false],
    ]);
  });

  it('says which transactions are already in the account', async () => {
    const { preview, sync, nubank } = await setup();
    await sync(nubank.id, [{ externalId: 'tx-salary' }]);

    const { body } = await preview(nubank.id);

    expect(body.rows.map((row) => [row.externalId, row.status])).toEqual([
      ['tx-salary', 'duplicate'],
      ['tx-bakery', 'new'],
      ['tx-bill', 'new'],
      ['tx-late', 'new'],
    ]);
  });

  it('refuses an account that is unknown, not linked or archived', async () => {
    const { call, preview, nubank } = await setup();
    const cash = (await call<Account>('POST', '/accounts', { name: 'Dinheiro', type: 'cash' }))
      .body;

    expect(errorOf(await preview('nope')).code).toBe('unknown_account');
    expect(errorOf(await preview(cash.id)).code).toBe('account_not_linked');

    await call('PATCH', `/accounts/${nubank.id}`, { archived: true });
    const response = await preview(nubank.id);
    expect(response.status).toBe(422);
    expect(errorOf(response).code).toBe('account_archived');
  });

  it('says when Pluggy no longer has the connection or the linked account', async () => {
    const { fake, preview, nubank } = await setup();

    fake.data.accounts = fake.data.accounts.filter((account) => account.id !== CHECKING);
    expect(errorOf(await preview(nubank.id)).code).toBe('unknown_pluggy_account');

    fake.data.items = [];
    expect(errorOf(await preview(nubank.id)).code).toBe('unknown_pluggy_item');
  });

  it('needs Pluggy to be set up', async () => {
    const { db, nubank } = await setup();
    // The same database, served without Pluggy credentials.
    const withoutPluggy = createApp({ db });

    const response = await withoutPluggy.request('/api/pluggy/sync/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accountId: nubank.id, ...NOVEMBER }),
    });

    expect(response.status).toBe(503);
    expect(((await response.json()) as ErrorBody).error.code).toBe('pluggy_not_configured');
  });

  it('refuses days in the wrong order', async () => {
    const { preview, nubank, fake } = await setup();
    const calls = fake.calls;

    const response = await preview(nubank.id, { from: '2026-11-30', to: '2026-11-01' });

    expect(response.status).toBe(400);
    expect(fake.calls).toBe(calls);
  });
});

describe('POST /api/pluggy/sync', () => {
  it("imports the chosen transactions by Pluggy's id, named after the Pluggy account", async () => {
    const { sync, nubank, saved } = await setup();

    const response = await sync(nubank.id, [
      { externalId: 'tx-late' },
      { externalId: 'tx-salary' },
    ]);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      accountId: nubank.id,
      format: 'pluggy',
      fileName: 'Conta Fictícia',
      rowCount: 2,
    });
    expect(saved(nubank.id)).toEqual([
      ['2026-11-05', 5_000_000_000n, 'income', 'tx-salary'],
      ['2026-11-30', -80_000_000n, 'expense', 'tx-late'],
    ]);
  });

  it('imports a card bill paid from checking as a transfer, not spending', async () => {
    const { sync, preview, nubank, card, saved } = await setup();

    await sync(nubank.id, [{ externalId: 'tx-bill', transferAccountId: card.id }]);

    expect(saved(nubank.id)).toEqual([['2026-11-20', -300_000_000n, 'transfer', 'tx-bill']]);
    expect(saved(card.id)).toEqual([['2026-11-20', 300_000_000n, 'transfer', null]]);
    // The card's side of the payment is then a possible duplicate, for the person to skip.
    const payment = (await preview(card.id)).body.rows[1];
    expect([payment?.externalId, payment?.status]).toEqual(['card-payment', 'possible_duplicate']);
  });

  it('recognizes a pending transaction it imported once Pluggy posts it', async () => {
    const { fake, sync, preview, card } = await setup();
    await sync(card.id, [{ externalId: 'card-pending' }]);

    fake.data.transactions[CARD] = cardTransactions().map((item) => ({ ...item, pending: false }));

    const posted = (await preview(card.id)).body.rows[2];
    expect([posted?.externalId, posted?.pending, posted?.status]).toEqual([
      'card-pending',
      false,
      'duplicate',
    ]);
  });

  it('finds the other side of a transfer that the card dates a day later', async () => {
    const { fake, sync, preview, nubank, card } = await setup();
    await sync(nubank.id, [{ externalId: 'tx-bill', transferAccountId: card.id }]);
    fake.data.transactions[CARD] = cardTransactions().map((item) =>
      item.id === 'card-payment' ? { ...item, date: '2026-11-21T00:00:00.000Z' } : item,
    );

    const payment = (await preview(card.id)).body.rows[1];

    expect([payment?.date, payment?.status, payment?.match?.date]).toEqual([
      '2026-11-21',
      'possible_duplicate',
      '2026-11-20',
    ]);
  });

  it('does not take what a bank file already brought in as new', async () => {
    const { call, preview, nubank } = await setup();
    const file = {
      accountId: nubank.id,
      fileName: 'extrato.ofx',
      // The bank dates the bakery a day before Pluggy does.
      content: `<OFX><STMTRS><CURDEF>BRL<BANKTRANLIST>
        <STMTTRN><DTPOSTED>20261105<TRNAMT>5000.00<FITID>fit-1<MEMO>Salário</STMTTRN>
        <STMTTRN><DTPOSTED>20261109<TRNAMT>-12.50<FITID>fit-2<MEMO>Padaria</STMTTRN>
        </BANKTRANLIST></STMTRS></OFX>`,
    };
    const rows = [{ index: 0 }, { index: 1 }];
    expect((await call('POST', '/imports', { ...file, rows })).status).toBe(201);

    const { body } = await preview(nubank.id);

    expect(body.rows.map((row) => [row.externalId, row.status])).toEqual([
      ['tx-salary', 'possible_duplicate'],
      ['tx-bakery', 'possible_duplicate'],
      ['tx-bill', 'new'],
      ['tx-late', 'new'],
    ]);
  });

  it('notices a transaction Pluggy lists again under a new id', async () => {
    const { fake, sync, preview, nubank } = await setup();
    await sync(nubank.id, [{ externalId: 'tx-bakery' }]);
    fake.data.transactions[CHECKING] = checkingTransactions().map((item) =>
      item.id === 'tx-bakery' ? { ...item, id: 'tx-bakery-again' } : item,
    );

    const bakery = (await preview(nubank.id)).body.rows[1];

    expect([bakery?.externalId, bakery?.status]).toEqual(['tx-bakery-again', 'possible_duplicate']);
  });

  it('offers the new amount of a purchase that changed at the bank, and updates it', async () => {
    const { fake, call, sync, preview, card, saved } = await setup();
    await sync(card.id, [{ externalId: 'card-pending' }, { externalId: 'card-buy' }]);
    fake.data.transactions[CARD] = cardTransactions().map((item) =>
      item.id === 'card-pending' ? { ...item, amount: '52.30', pending: false } : item,
    );

    const row = (await preview(card.id)).body.rows[2];
    expect(row).toMatchObject({
      externalId: 'card-pending',
      amount: { amount: '-52.30' },
      status: 'changed',
      match: { date: '2026-11-28', amount: { amount: '-39.90' } },
    });

    // Its category stays: only the amount is the bank's to change.
    const category = await call<{ id: string }>('POST', '/categories', {
      name: 'Assinaturas',
      kind: 'expense',
    });
    await call('PATCH', `/transactions/${row?.match?.id}`, { categoryId: category.body.id });
    const response = await sync(card.id, [{ externalId: 'card-pending' }]);

    expect(response.body).toMatchObject({ rowCount: 0, updatedCount: 1 });
    expect(saved(card.id)).toEqual([
      ['2026-11-12', -89_900_000n, 'expense', 'card-buy'],
      ['2026-11-28', -52_300_000n, 'expense', 'card-pending'],
    ]);
    expect(
      (await call<Transaction>('GET', `/transactions/${row?.match?.id}`)).body.categoryId,
    ).toBe(category.body.id);
    expect((await preview(card.id)).body.rows[2]?.status).toBe('duplicate');
  });

  it('updates both sides of a transfer whose amount changed', async () => {
    const { fake, sync, preview, nubank, card, saved } = await setup();
    await sync(nubank.id, [{ externalId: 'tx-bill', transferAccountId: card.id }]);
    fake.data.transactions[CHECKING] = checkingTransactions().map((item) =>
      item.id === 'tx-bill' ? { ...item, amount: '-310.00' } : item,
    );
    expect((await preview(nubank.id)).body.rows[2]?.status).toBe('changed');

    await sync(nubank.id, [{ externalId: 'tx-bill' }, { externalId: 'tx-bakery' }]);

    expect(saved(nubank.id)).toEqual([
      ['2026-11-10', -12_500_000n, 'expense', 'tx-bakery'],
      ['2026-11-20', -310_000_000n, 'transfer', 'tx-bill'],
    ]);
    expect(saved(card.id)).toEqual([['2026-11-20', 310_000_000n, 'transfer', null]]);
  });

  it('refuses to make a transfer of a transaction it already imported', async () => {
    const { fake, sync, nubank, card, saved } = await setup();
    await sync(nubank.id, [{ externalId: 'tx-bill' }]);
    fake.data.transactions[CHECKING] = checkingTransactions().map((item) =>
      item.id === 'tx-bill' ? { ...item, amount: '-310.00' } : item,
    );

    const response = await sync(nubank.id, [{ externalId: 'tx-bill', transferAccountId: card.id }]);

    expect(errorOf(response).code).toBe('already_imported');
    expect(saved(nubank.id)).toEqual([['2026-11-20', -300_000_000n, 'expense', 'tx-bill']]);
  });

  it('refuses a transaction Pluggy no longer lists, saving nothing', async () => {
    const { fake, sync, nubank, saved, imports } = await setup();
    fake.data.transactions[CHECKING] = checkingTransactions().filter(
      (item) => item.id !== 'tx-bakery',
    );

    const response = await sync(nubank.id, [
      { externalId: 'tx-salary' },
      { externalId: 'tx-bakery' },
    ]);

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('row_gone');
    expect(errorOf(response).issues?.map((issue) => issue.path)).toEqual(['rows.1.externalId']);
    expect(saved(nubank.id)).toEqual([]);
    expect(imports()).toBe(0n);
  });

  it('refuses a transaction outside the days asked', async () => {
    const { sync, nubank } = await setup();

    const response = await sync(nubank.id, [{ externalId: 'tx-early' }]);

    expect(errorOf(response).code).toBe('row_gone');
  });

  it('refuses a transaction already imported', async () => {
    const { sync, nubank, saved } = await setup();
    await sync(nubank.id, [{ externalId: 'tx-salary' }]);

    const response = await sync(nubank.id, [
      { externalId: 'tx-bakery' },
      { externalId: 'tx-salary' },
    ]);

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('already_imported');
    expect(errorOf(response).issues?.map((issue) => issue.path)).toEqual(['rows.1.externalId']);
    expect(saved(nubank.id)).toHaveLength(1);
  });

  it("refuses a transfer to the row's own account without asking Pluggy", async () => {
    const { fake, sync, nubank } = await setup();
    const calls = fake.calls;

    const response = await sync(nubank.id, [
      { externalId: 'tx-bill', transferAccountId: nubank.id },
    ]);

    expect(response.status).toBe(400);
    expect(errorOf(response).issues?.map((issue) => issue.path)).toEqual([
      'rows.0.transferAccountId',
    ]);
    expect(fake.calls).toBe(calls);
  });

  it.each([
    ['pluggy_unavailable', 503],
    ['pluggy_unauthorized', 502],
  ] as const)('passes on %s from Pluggy, saving nothing', async (failure, status) => {
    const { fake, sync, nubank, imports } = await setup();
    fake.failure = failure;

    const response = await sync(nubank.id, [{ externalId: 'tx-salary' }]);

    expect(response.status).toBe(status);
    expect(errorOf(response).code).toBe(failure);
    expect(imports()).toBe(0n);
  });
});
