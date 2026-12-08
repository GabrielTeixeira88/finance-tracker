import { readFileSync } from 'node:fs';
import type { Account, ImportPreview, Transaction, TransactionPage } from '@finance-tracker/core';
import { MAX_IMPORT_FILE_BYTES } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });
const checking = readFileSync(
  new URL('./fixtures/synthetic/checking-sgml.ofx', import.meta.url),
  'utf8',
);

/** A one-statement OFX file around the given transactions. */
const ofx = (transactions: string) =>
  `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKTRANLIST>${transactions}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const row = (posted: string, amount: string, id?: string) =>
  `<STMTTRN><DTPOSTED>${posted}<TRNAMT>${amount}${id ? `<FITID>${id}` : ''}<MEMO>Café</STMTTRN>`;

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

  const nubank = await post<Account>('/accounts', { name: 'Nubank', type: 'checking' });
  const wallet = await post<Account>('/accounts', { name: 'Carteira', type: 'cash' });

  /** A transaction in Nubank, or another account, created the usual way. */
  const expense = (date: string, amount: string, accountId = nubank.id) =>
    post<Transaction>('/transactions', { accountId, kind: 'expense', date, amount: brl(amount) });
  /** Gives a transaction a bank id, as an import will. */
  const giveBankId = (id: string, externalId: string) =>
    db.prepare('UPDATE "transaction" SET external_id = ? WHERE id = ?').run(externalId, id);
  const preview = (content: string, accountId = nubank.id) =>
    call<ImportPreview>('POST', '/imports/preview', {
      accountId,
      fileName: 'extrato.ofx',
      content,
    });
  /** The rows' statuses, and the transactions they match. */
  const statuses = async (content: string) =>
    (await preview(content)).body.rows.map(({ status, matchId }) => ({ status, matchId }));

  return { db, call, post, nubank, wallet, expense, giveBankId, preview, statuses };
}

const errorOf = (response: { body: unknown }) => (response.body as ErrorBody).error;

describe('POST /api/imports/preview', () => {
  it('lists each row of the file, all new in an empty account', async () => {
    const { preview } = await setup();

    const response = await preview(checking);

    expect(response.status).toBe(200);
    expect(response.body.format).toBe('ofx');
    expect(response.body.skipped).toBe(1);
    expect(response.body.rows[0]).toEqual({
      index: 0,
      date: '2026-11-03',
      amount: brl('-45.90'),
      description: 'Compra no débito - Padaria Pão Doce',
      externalId: 'synthetic-checking-0001',
      status: 'new',
      matchId: null,
    });
    expect(response.body.rows.map((item) => [item.index, item.status])).toEqual([
      [0, 'new'],
      [1, 'new'],
      [2, 'new'],
      [3, 'new'],
      [4, 'new'],
    ]);
  });

  it('marks a row whose bank id the account already has as a duplicate', async () => {
    const { expense, giveBankId, wallet, statuses } = await setup();
    const imported = await expense('2026-11-03', '-45.90');
    giveBankId(imported.id, 'synthetic-checking-0001');
    // The same id in another account is another bank account's transaction.
    const elsewhere = await expense('2026-11-15', '-89.90', wallet.id);
    giveBankId(elsewhere.id, 'synthetic-checking-0005');

    const rows = await statuses(checking);

    expect(rows[0]).toEqual({ status: 'duplicate', matchId: imported.id });
    expect(rows[3]).toEqual({ status: 'new', matchId: null });
  });

  it('marks a row with the day and amount of a transaction as a possible duplicate', async () => {
    const { post, nubank, wallet, expense, statuses } = await setup();
    const typed = await expense('2026-11-15', '-89.90');
    // A transfer leg counts too: the bill payment may have been entered as a transfer.
    await post('/transfers', {
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-11-10',
      amount: brl('1200'),
    });
    // An opening balance never matches: no bank lists one.
    await post('/transactions', {
      accountId: nubank.id,
      kind: 'opening_balance',
      date: '2026-11-05',
      amount: brl('6500'),
    });

    const rows = await statuses(checking);

    expect(rows[3]).toEqual({ status: 'possible_duplicate', matchId: typed.id });
    expect(rows[2]?.status).toBe('possible_duplicate');
    expect(rows[1]).toEqual({ status: 'new', matchId: null });
  });

  it('matches each transaction to one row at most', async () => {
    const { expense, statuses } = await setup();
    const coffee = await expense('2026-12-01', '-5.00');

    const rows = await statuses(ofx(row('20261201', '-5.00') + row('20261201', '-5.00')));

    expect(rows).toEqual([
      { status: 'possible_duplicate', matchId: coffee.id },
      { status: 'new', matchId: null },
    ]);
  });

  it('does not take a transaction another row names by its bank id', async () => {
    const { expense, giveBankId, statuses } = await setup();
    const coffee = await expense('2026-12-01', '-5.00');
    giveBankId(coffee.id, 'cafe-2');

    const rows = await statuses(ofx(row('20261201', '-5.00') + row('20261201', '-5.00', 'cafe-2')));

    expect(rows).toEqual([
      { status: 'new', matchId: null },
      { status: 'duplicate', matchId: coffee.id },
    ]);
  });

  it('does not guess when both have different bank ids', async () => {
    const { expense, giveBankId, statuses } = await setup();
    const coffee = await expense('2026-12-01', '-5.00');
    giveBankId(coffee.id, 'cafe-1');

    expect(await statuses(ofx(row('20261201', '-5.00', 'cafe-2')))).toEqual([
      { status: 'new', matchId: null },
    ]);
  });

  it('saves nothing', async () => {
    const { db, call, preview } = await setup();

    await preview(checking);

    expect((await call<TransactionPage>('GET', '/transactions')).body.items).toEqual([]);
    expect(db.prepare('SELECT count(*) AS count FROM import').get()).toEqual({ count: 0n });
  });

  it('refuses an account that does not exist or is archived', async () => {
    const { call, wallet, preview } = await setup();
    await call('PATCH', `/accounts/${wallet.id}`, { archived: true });

    expect(errorOf(await preview(checking, 'nowhere')).code).toBe('unknown_account');
    expect(errorOf(await preview(checking, wallet.id)).code).toBe('account_archived');
  });

  it('refuses a file it cannot read, saying which row is wrong', async () => {
    const { preview } = await setup();

    const unknown = await preview('Data,Valor\n01/12/2026,-5.00');
    expect(unknown.status).toBe(422);
    expect(errorOf(unknown).code).toBe('unknown_format');

    const badRow = await preview(
      ofx(row('20261201', '-5.00', 'a') + row('20261332', '-5.00', 'b')),
    );
    expect(badRow.status).toBe(422);
    expect(errorOf(badRow)).toMatchObject({
      code: 'invalid_row',
      issues: [{ path: 'content.2', message: 'DTPOSTED is not a valid date' }],
    });
  });

  it('refuses a file over 2 MB', async () => {
    const { call, nubank, preview } = await setup();

    const tooLong = await preview(`<OFX>${'x'.repeat(MAX_IMPORT_FILE_BYTES)}`);
    expect(tooLong.status).toBe(400);
    expect(errorOf(tooLong).issues?.map((issue) => issue.path)).toEqual(['content']);

    // Far larger, the request is stopped before it is read.
    const huge = await call('POST', '/imports/preview', {
      accountId: nubank.id,
      fileName: 'extrato.ofx',
      content: 'x'.repeat(4 * MAX_IMPORT_FILE_BYTES),
    });
    expect(huge.status).toBe(413);
    expect(errorOf(huge).code).toBe('file_too_large');
  });
});
