import { readFileSync } from 'node:fs';
import type {
  Account,
  AccountBalance,
  Import,
  ImportPreview,
  Transaction,
  TransactionPage,
} from '@finance-tracker/core';
import { MAX_IMPORT_FILE_BYTES } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/synthetic/${name}`, import.meta.url), 'utf8');
const checking = fixture('checking-sgml.ofx');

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
    (await preview(content)).body.rows.map(({ status, match }) => ({
      status,
      matchId: match?.id ?? null,
    }));

  type Choice = { index: number; transferAccountId?: string };
  const importRows = (rows: Choice[], content = checking, accountId = nubank.id) =>
    call<Import>('POST', '/imports', { accountId, fileName: 'extrato.ofx', content, rows });
  /** Every transaction, oldest first, as the API shows it. */
  const transactions = async () =>
    (await call<TransactionPage>('GET', '/transactions')).body.items.reverse();
  /** Where each transaction came from, by its amount. */
  const provenance = () =>
    db
      .prepare(
        'SELECT amount_micros, import_id, external_id FROM "transaction" ORDER BY amount_micros',
      )
      .all();
  const importCount = () => db.prepare('SELECT count(*) AS count FROM import').get();
  const balances = async () => {
    const { body } = await call<AccountBalance[]>('GET', '/balances');
    return Object.fromEntries(body.map((item) => [item.accountId, item.balance.amount]));
  };

  return {
    db,
    call,
    post,
    nubank,
    wallet,
    expense,
    giveBankId,
    preview,
    statuses,
    importRows,
    transactions,
    provenance,
    importCount,
    balances,
  };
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
      pending: false,
      billPayment: false,
      status: 'new',
      match: null,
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
    // The day may be edited in the app; only another amount is worth a second look.
    const edited = await expense('2026-11-01', '-120.00');
    giveBankId(edited.id, 'synthetic-checking-0005');
    // The same id in another account is another bank account's transaction.
    const elsewhere = await expense('2026-11-15', '-89.90', wallet.id);
    giveBankId(elsewhere.id, 'synthetic-checking-0002');

    const rows = await statuses(checking);

    expect(rows[0]).toEqual({ status: 'duplicate', matchId: imported.id });
    expect(rows[3]).toEqual({ status: 'changed', matchId: edited.id });
    expect(rows[1]).toEqual({ status: 'new', matchId: null });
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

  it('tells apart two transactions the file lists with different bank ids', async () => {
    const { expense, giveBankId, statuses } = await setup();
    const coffee = await expense('2026-12-01', '-5.00');
    giveBankId(coffee.id, 'cafe-1');

    expect(
      await statuses(ofx(row('20261201', '-5.00', 'cafe-1') + row('20261201', '-5.00', 'cafe-2'))),
    ).toEqual([
      { status: 'duplicate', matchId: coffee.id },
      { status: 'new', matchId: null },
    ]);
  });

  it('does not trust a new bank id when the file no longer lists the old one', async () => {
    const { expense, giveBankId, statuses } = await setup();
    const coffee = await expense('2026-12-01', '-5.00');
    giveBankId(coffee.id, 'cafe-1');

    // Some banks number the same transaction again in each file.
    expect(await statuses(ofx(row('20261201', '-5.00', 'cafe-2')))).toEqual([
      { status: 'possible_duplicate', matchId: coffee.id },
    ]);
  });

  it('finds a transaction typed in, or the other side of a transfer, a few days apart', async () => {
    const { post, nubank, wallet, expense, statuses } = await setup();
    const typed = await expense('2026-12-04', '-80.00');
    await expense('2026-12-05', '-90.00');
    // Paid from the wallet on a Friday, and received in Nubank the Monday after.
    await post('/transfers', {
      fromAccountId: wallet.id,
      toAccountId: nubank.id,
      date: '2026-12-04',
      amount: brl('300'),
    });

    const rows = await statuses(
      ofx(
        row('20261207', '-80.00', 'a') +
          row('20261209', '-90.00', 'b') +
          row('20261207', '300.00', 'c'),
      ),
    );

    expect(rows[0]).toEqual({ status: 'possible_duplicate', matchId: typed.id });
    // Four days apart is too far.
    expect(rows[1]).toEqual({ status: 'new', matchId: null });
    expect(rows[2]?.status).toBe('possible_duplicate');
  });

  it('prefers the transaction of the same day, then the nearest', async () => {
    const { expense, statuses } = await setup();
    const far = await expense('2026-12-01', '-5.00');
    const near = await expense('2026-12-02', '-5.00');
    const same = await expense('2026-12-04', '-5.00');

    const rows = await statuses(
      ofx(
        row('20261203', '-5.00', 'a') +
          row('20261204', '-5.00', 'b') +
          row('20261204', '-5.00', 'c'),
      ),
    );

    expect(rows.map((item) => item.matchId)).toEqual([near.id, same.id, far.id]);
  });

  it('keeps equal amounts on nearby days apart when they come from files', async () => {
    const { importRows, statuses } = await setup();
    // A daily bus fare, in one file per week, with and without bank ids.
    const week = ofx(row('20261201', '-5.00', 'bus-1') + row('20261202', '-5.00'));
    await importRows([{ index: 0 }, { index: 1 }], week);

    expect(
      await statuses(ofx(row('20261203', '-5.00', 'bus-3') + row('20261204', '-5.00'))),
    ).toEqual([
      { status: 'new', matchId: null },
      { status: 'new', matchId: null },
    ]);
  });

  it('says which day and amount the matched transaction has', async () => {
    const { expense, preview } = await setup();
    const typed = await expense('2026-12-04', '-80.00');

    const { body } = await preview(ofx(row('20261207', '-80.00', 'a')));

    expect(body.rows[0]?.match).toEqual({
      id: typed.id,
      date: '2026-12-04',
      amount: brl('-80.00'),
    });
  });

  it("marks a card's bill being paid, from the card or from the account that paid", async () => {
    const { post, preview } = await setup();
    const payments = async (content: string, accountId?: string) =>
      (await preview(content, accountId)).body.rows
        .filter((item) => item.billPayment)
        .map((item) => item.description);

    // Without a card in the app, the payment is the only record of that spending.
    expect(await payments(checking)).toEqual([]);

    const card = await post<Account>('/accounts', { name: 'Cartão', type: 'credit_card' });
    expect(await payments(checking)).toEqual(['Pagamento de fatura']);
    expect(await payments(fixture('card-xml.ofx'), card.id)).toEqual(['Pagamento recebido']);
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

describe('POST /api/imports', () => {
  it('imports the chosen rows as income and expenses, recording where they came from', async () => {
    const { db, nubank, importRows, transactions, provenance } = await setup();

    const response = await importRows([{ index: 3 }, { index: 0 }, { index: 1 }]);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      accountId: nubank.id,
      format: 'ofx',
      fileName: 'extrato.ofx',
      rowCount: 3,
      updatedCount: 0,
      categorizedCount: 0,
      uncategorizedCount: 3,
    });
    expect(
      (await transactions()).map(({ kind, date, amount, description, categoryId }) => ({
        kind,
        date,
        amount: amount.amount,
        description,
        categoryId,
      })),
    ).toEqual([
      {
        kind: 'expense',
        date: '2026-11-03',
        amount: '-45.90',
        description: 'Compra no débito - Padaria Pão Doce',
        categoryId: null,
      },
      {
        kind: 'income',
        date: '2026-11-05',
        amount: '6500.00',
        description: 'Transferência recebida pelo Pix - EMPRESA FICTÍCIA LTDA',
        categoryId: null,
      },
      {
        kind: 'expense',
        date: '2026-11-15',
        amount: '-89.90',
        description: 'Compra no débito - Mercado Bom & Barato',
        categoryId: null,
      },
    ]);
    const { id } = response.body;
    expect(provenance()).toEqual([
      { amount_micros: -89_900_000n, import_id: id, external_id: 'synthetic-checking-0005' },
      { amount_micros: -45_900_000n, import_id: id, external_id: 'synthetic-checking-0001' },
      { amount_micros: 6_500_000_000n, import_id: id, external_id: 'synthetic-checking-0002' },
    ]);
    expect(db.prepare('SELECT account_id, format, file_name FROM import').all()).toEqual([
      { account_id: nubank.id, format: 'ofx', file_name: 'extrato.ofx' },
    ]);
  });

  it('gives each row the category of the rule it matches', async () => {
    const { call, importRows, transactions, wallet } = await setup();
    const category = async (name: string, kind: string) =>
      (await call<{ id: string }>('POST', '/categories', { name, kind })).body.id;
    const [food, bakery] = [await category('Mercado', 'expense'), await category('Pão', 'expense')];
    const salary = await category('Salário', 'income');
    const rule = (text: string, categoryId: string, fields: object = {}) =>
      call('POST', '/category-rules', { match: 'contains', text, categoryId, ...fields });
    await rule('compra', food);
    await rule('padaria pao doce', bakery);
    await rule('empresa ficticia', salary, { active: false });

    const response = await importRows([
      { index: 0 },
      { index: 1 },
      { index: 3 },
      { index: 2, transferAccountId: wallet.id },
    ]);

    // The more specific rule wins, one turned off is skipped, and transfers have no category.
    expect(response.body).toMatchObject({
      rowCount: 4,
      categorizedCount: 2,
      uncategorizedCount: 1,
    });
    const found = (await transactions()).filter(({ kind }) => kind !== 'transfer');
    expect(found.map(({ categoryId }) => categoryId)).toEqual([bakery, null, food]);
    const { body } = await call<{ appliedCount: number }[]>('GET', '/category-rules');
    expect(body.map(({ appliedCount }) => appliedCount)).toEqual([1, 0, 1]);
  });

  it('knows imported rows afterwards, and refuses to import them again', async () => {
    const { importRows, statuses, importCount } = await setup();
    await importRows([{ index: 0 }]);

    expect((await statuses(checking))[0]?.status).toBe('duplicate');

    const again = await importRows([{ index: 1 }, { index: 0 }]);
    expect(again.status).toBe(409);
    expect(errorOf(again)).toMatchObject({
      code: 'already_imported',
      issues: [{ path: 'rows.1.index' }],
    });
    expect(importCount()).toEqual({ count: 1n });
  });

  it('imports a possible duplicate when the person chooses it', async () => {
    const { expense, importRows, transactions } = await setup();
    await expense('2026-11-15', '-89.90');

    expect((await importRows([{ index: 3 }])).status).toBe(201);

    expect((await transactions()).map((item) => item.amount.amount)).toEqual(['-89.90', '-89.90']);
  });

  it('makes a row going out a transfer to another account', async () => {
    const { post, nubank, importRows, transactions, provenance, balances } = await setup();
    const card = await post<Account>('/accounts', { name: 'Cartão', type: 'credit_card' });

    const response = await importRows([{ index: 2, transferAccountId: card.id }]);

    expect(response.body.rowCount).toBe(1);
    const legs = await transactions();
    expect(
      legs.map(({ kind, accountId, amount, description }) => [
        kind,
        accountId,
        amount.amount,
        description,
      ]),
    ).toEqual([
      ['transfer', nubank.id, '-1200.00', 'Pagamento de fatura'],
      ['transfer', card.id, '1200.00', 'Pagamento de fatura'],
    ]);
    expect(legs[0]?.transferId).toBe(legs[1]?.transferId);
    const { format, fileName } = response.body;
    expect(legs.map((leg) => leg.importedFrom)).toEqual([
      { format, fileName },
      { format, fileName },
    ]);
    // Both legs were made by the import; the bank id belongs to the file's account.
    expect(provenance()).toEqual([
      {
        amount_micros: -1_200_000_000n,
        import_id: response.body.id,
        external_id: 'synthetic-checking-0003',
      },
      { amount_micros: 1_200_000_000n, import_id: response.body.id, external_id: null },
    ]);
    expect(await balances()).toMatchObject({ [nubank.id]: '-1200.00', [card.id]: '1200.00' });
  });

  it('makes a row coming in a transfer from another account', async () => {
    const { post, nubank, importRows, balances } = await setup();
    const card = await post<Account>('/accounts', { name: 'Cartão', type: 'credit_card' });

    await importRows(
      [{ index: 0 }, { index: 2, transferAccountId: nubank.id }],
      fixture('card-xml.ofx'),
      card.id,
    );

    // The bill was paid from Nubank: the card's purchase and payment add up to its balance.
    expect(await balances()).toMatchObject({ [nubank.id]: '-1200.00', [card.id]: '1167.50' });
  });

  it('saves nothing when one choice is refused', async () => {
    const { call, wallet, importRows, transactions, importCount } = await setup();
    await call('PATCH', `/accounts/${wallet.id}`, { archived: true });

    const response = await importRows([{ index: 0 }, { index: 2, transferAccountId: wallet.id }]);

    expect(response.status).toBe(422);
    expect(errorOf(response).code).toBe('account_archived');
    expect(await transactions()).toEqual([]);
    expect(importCount()).toEqual({ count: 0n });
  });

  it('refuses rows the file does not have, and a transfer to the same account', async () => {
    const { nubank, importRows } = await setup();

    const missing = await importRows([{ index: 0 }, { index: 5 }]);
    expect(missing.status).toBe(400);
    expect(errorOf(missing).issues?.map((issue) => issue.path)).toEqual(['rows.1.index']);

    const itself = await importRows([{ index: 2, transferAccountId: nubank.id }]);
    expect(itself.status).toBe(400);
    expect(errorOf(itself).issues?.map((issue) => issue.path)).toEqual([
      'rows.0.transferAccountId',
    ]);
  });
});
