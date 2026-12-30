import type {
  Account,
  AccountBalance,
  CardStatement,
  Category,
  Transaction,
  TransactionPage,
  TransactionSummary,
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
  const archive = (path: string) => call('PATCH', path, { archived: true });

  const nubank = await post<Account>('/accounts', {
    name: 'Nubank',
    type: 'checking',
    currency: 'BRL',
  });
  const wallet = await post<Account>('/accounts', {
    name: 'Carteira',
    type: 'cash',
    currency: 'BRL',
  });
  const groceries = await post<Category>('/categories', { name: 'Mercado', kind: 'expense' });
  const salary = await post<Category>('/categories', { name: 'Salário', kind: 'income' });

  const expense = {
    accountId: nubank.id,
    kind: 'expense',
    date: '2026-12-07',
    amount: brl('-42.50'),
    categoryId: groceries.id,
    description: 'Padaria',
  };
  const opening = {
    accountId: nubank.id,
    kind: 'opening_balance',
    date: '2026-12-01',
    amount: brl('1500'),
  };

  return { db, call, post, archive, nubank, wallet, groceries, salary, expense, opening };
}

const errorCode = (response: { body: unknown }) => (response.body as ErrorBody).error.code;
const issuePaths = (response: { body: unknown }) =>
  (response.body as ErrorBody).error.issues?.map((issue) => issue.path);

describe('POST /api/transactions', () => {
  it('creates an expense, with the amount as an exact decimal string', async () => {
    const { call, expense } = await setup();

    const { status, body } = await call<Transaction>('POST', '/transactions', expense);

    expect(status).toBe(201);
    expect(body).toEqual({
      ...expense,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      amount: { amount: '-42.50', currency: 'BRL' },
      transferId: null,
      otherAccountId: null,
      importedFrom: null,
      createdAt: expect.any(String),
      updatedAt: body.createdAt,
    });
  });

  it('creates an opening balance of any sign, without a category', async () => {
    const { call, opening } = await setup();

    const { status, body } = await call<Transaction>('POST', '/transactions', {
      ...opening,
      amount: brl('-320.10'),
    });

    expect(status).toBe(201);
    expect(body).toMatchObject({ categoryId: null, description: '', amount: brl('-320.10') });
  });

  it('lists the broken rules', async () => {
    const { call, expense } = await setup();

    const response = await call('POST', '/transactions', { ...expense, amount: brl('42.501') });

    expect(response.status).toBe(400);
    expect(issuePaths(response)).toEqual(['amount', 'amount']);
  });

  it('refuses an account or category that does not exist', async () => {
    const { call, expense } = await setup();

    const account = await call('POST', '/transactions', { ...expense, accountId: 'missing' });
    const category = await call('POST', '/transactions', { ...expense, categoryId: 'missing' });

    expect([account.status, errorCode(account)]).toEqual([422, 'unknown_account']);
    expect([category.status, errorCode(category)]).toEqual([422, 'unknown_category']);
  });

  it('refuses archived accounts and categories', async () => {
    const { call, archive, expense, nubank, groceries } = await setup();
    await archive(`/categories/${groceries.id}`);

    const category = await call('POST', '/transactions', expense);
    await archive(`/accounts/${nubank.id}`);
    const account = await call('POST', '/transactions', { ...expense, categoryId: null });

    expect([category.status, errorCode(category)]).toEqual([422, 'category_archived']);
    expect([account.status, errorCode(account)]).toEqual([422, 'account_archived']);
  });

  it('refuses a category of the other kind', async () => {
    const { call, expense, salary } = await setup();

    const response = await call('POST', '/transactions', { ...expense, categoryId: salary.id });

    expect([response.status, errorCode(response)]).toEqual([422, 'category_kind_mismatch']);
  });

  it('refuses an amount in a currency the account does not use', async () => {
    const { db, call, expense } = await setup();
    // Only BRL is supported for now, so the account is added straight to the table.
    db.exec(`INSERT INTO account (id, name, type, currency, created_at, updated_at)
             VALUES ('usd', 'Conta em dólar', 'checking', 'USD', '', '')`);

    const response = await call('POST', '/transactions', { ...expense, accountId: 'usd' });

    expect([response.status, errorCode(response)]).toEqual([422, 'currency_mismatch']);
  });

  it('allows one opening balance per account', async () => {
    const { call, opening } = await setup();
    await call('POST', '/transactions', opening);

    const response = await call('POST', '/transactions', opening);

    expect([response.status, errorCode(response)]).toEqual([409, 'opening_balance_exists']);
  });
});

describe('POST /api/transactions/installments', () => {
  const purchase = {
    date: '2026-12-31',
    amount: brl('-100'),
    description: 'Sofá',
    count: 3,
  };

  it('saves one expense for each part', async () => {
    const { call, nubank, groceries } = await setup();

    const { status, body } = await call<Transaction[]>('POST', '/transactions/installments', {
      ...purchase,
      accountId: nubank.id,
      categoryId: groceries.id,
    });

    expect(status).toBe(201);
    expect(
      body.map(({ kind, date, amount, description, categoryId }) => [
        kind,
        date,
        amount.amount,
        description,
        categoryId,
      ]),
    ).toEqual([
      ['expense', '2026-12-31', '-33.34', 'Sofá - Parcela 1/3', groceries.id],
      ['expense', '2027-01-31', '-33.33', 'Sofá - Parcela 2/3', groceries.id],
      ['expense', '2027-02-28', '-33.33', 'Sofá - Parcela 3/3', groceries.id],
    ]);
    expect((await call<TransactionPage>('GET', '/transactions')).body.items).toHaveLength(3);
  });

  it('puts each part in the bill after the one before', async () => {
    const { call, post } = await setup();
    const card = await post<Account>('/accounts', {
      name: 'Cartão',
      type: 'credit_card',
      currency: 'BRL',
      card: { closingDay: 30, dueDay: 7, limit: brl('1000') },
    });

    await call('POST', '/transactions/installments', {
      ...purchase,
      accountId: card.id,
      date: '2027-01-29',
    });

    const { body } = await call<CardStatement[]>('GET', '/cards?date=2027-01-29');
    expect(body[0]?.bills.map(({ month, total }) => [month, total.amount])).toEqual([
      ['2027-02', '33.34'],
      ['2027-03', '33.33'],
      ['2027-04', '33.33'],
    ]);
    expect(body[0]?.available?.amount).toBe('900.00');
    expect(body[0]?.installments).toMatchObject([{ name: 'Sofá', number: 1, count: 3 }]);
  });

  it('saves nothing when a part is refused', async () => {
    const { call, archive, nubank, salary } = await setup();
    const add = (changes: object) =>
      call('POST', '/transactions/installments', { ...purchase, accountId: nubank.id, ...changes });

    expect(errorCode(await add({ categoryId: salary.id }))).toBe('category_kind_mismatch');
    expect(errorCode(await add({ accountId: 'missing' }))).toBe('unknown_account');
    expect(issuePaths(await add({ amount: brl('-0.02') }))).toEqual(['amount']);
    await archive(`/accounts/${nubank.id}`);
    expect(errorCode(await add({}))).toBe('account_archived');
    expect((await call<TransactionPage>('GET', '/transactions')).body.items).toEqual([]);
  });
});

describe('GET /api/transactions/:id', () => {
  it('returns a transaction, or 404', async () => {
    const { call, post, expense } = await setup();
    const created = await post<Transaction>('/transactions', expense);

    expect((await call('GET', `/transactions/${created.id}`)).body).toEqual(created);
    expect((await call('GET', '/transactions/missing')).status).toBe(404);
  });
});

describe('PATCH /api/transactions/:id', () => {
  it('changes only the fields sent', async () => {
    const { call, post, expense } = await setup();
    const created = await post<Transaction>('/transactions', expense);

    const { status, body } = await call<Transaction>('PATCH', `/transactions/${created.id}`, {
      description: 'Padaria Pão Quente',
      categoryId: null,
    });

    expect(status).toBe(200);
    expect(body).toEqual({
      ...created,
      description: 'Padaria Pão Quente',
      categoryId: null,
      updatedAt: expect.any(String),
    });
  });

  it('checks the rules on the transaction as it would be saved', async () => {
    const { call, post, expense, salary } = await setup();
    const { id } = await post<Transaction>('/transactions', expense);

    const kindOnly = await call('PATCH', `/transactions/${id}`, { kind: 'income' });
    const complete = await call<Transaction>('PATCH', `/transactions/${id}`, {
      kind: 'income',
      amount: brl('5000'),
      categoryId: salary.id,
    });

    expect(issuePaths(kindOnly)).toEqual(['amount']);
    expect(errorCode(kindOnly)).toBe('invalid_input');
    expect(complete.body).toMatchObject({ kind: 'income', amount: brl('5000.00') });
  });

  it('refuses a category that no longer matches a changed kind', async () => {
    const { call, post, expense } = await setup();
    const { id } = await post<Transaction>('/transactions', expense);

    const response = await call('PATCH', `/transactions/${id}`, {
      kind: 'income',
      amount: brl('42.50'),
    });

    expect(errorCode(response)).toBe('category_kind_mismatch');
  });

  it('keeps an archived account and category it already had, but cannot move to them', async () => {
    const { call, post, archive, expense, nubank, wallet, groceries } = await setup();
    const { id } = await post<Transaction>('/transactions', expense);
    const other = await post<Transaction>('/transactions', {
      ...expense,
      accountId: wallet.id,
      categoryId: null,
    });
    await archive(`/accounts/${nubank.id}`);
    await archive(`/categories/${groceries.id}`);

    const edit = await call('PATCH', `/transactions/${id}`, { description: 'Mercado' });
    const moveAccount = await call('PATCH', `/transactions/${other.id}`, { accountId: nubank.id });
    const moveCategory = await call('PATCH', `/transactions/${other.id}`, {
      categoryId: groceries.id,
    });

    expect(edit.status).toBe(200);
    expect(errorCode(moveAccount)).toBe('account_archived');
    expect(errorCode(moveCategory)).toBe('category_archived');
  });

  it('keeps an opening balance an opening balance, one per account', async () => {
    const { call, post, opening, wallet } = await setup();
    const { id } = await post<Transaction>('/transactions', opening);
    await post('/transactions', { ...opening, accountId: wallet.id });

    const kind = await call('PATCH', `/transactions/${id}`, { kind: 'income' });
    const move = await call('PATCH', `/transactions/${id}`, { accountId: wallet.id });

    expect(issuePaths(kind)).toEqual(['kind']);
    expect([move.status, errorCode(move)]).toEqual([409, 'opening_balance_exists']);
  });

  it('answers 404 for a transaction that does not exist', async () => {
    const { call } = await setup();

    const response = await call('PATCH', '/transactions/missing', { description: 'x' });

    expect(response.status).toBe(404);
  });
});

describe('DELETE /api/transactions/:id', () => {
  it('deletes a transaction', async () => {
    const { call, post, expense } = await setup();
    const { id } = await post<Transaction>('/transactions', expense);

    const deleted = await call('DELETE', `/transactions/${id}`);

    expect(deleted).toEqual({ status: 204, body: undefined });
    expect((await call('GET', `/transactions/${id}`)).status).toBe(404);
    expect((await call('DELETE', `/transactions/${id}`)).status).toBe(404);
  });
});

/** Two expenses, an income and a transfer. */
async function setupSeveral() {
  const context = await setup();
  const { post, expense, nubank, wallet, salary } = context;
  const first = await post<Transaction>('/transactions', expense);
  const second = await post<Transaction>('/transactions', { ...expense, categoryId: null });
  const income = await post<Transaction>('/transactions', {
    ...expense,
    kind: 'income',
    amount: brl('5000'),
    categoryId: salary.id,
  });
  await post('/transfers', {
    fromAccountId: nubank.id,
    toAccountId: wallet.id,
    date: '2026-12-08',
    amount: brl('200'),
  });
  const list = async () => (await context.call<TransactionPage>('GET', '/transactions')).body.items;
  const [leg] = (await list()).filter((item) => item.kind === 'transfer');
  return { ...context, first, second, income, legId: leg?.id ?? '', list };
}

describe('POST /api/transactions/categorize', () => {
  it('gives several transactions the same category, or takes it away', async () => {
    const { call, post, first, second, list } = await setupSeveral();
    const categoriesOf = async (wanted: string[]) =>
      (await list()).filter((item) => wanted.includes(item.id)).map((item) => item.categoryId);
    const fun = await post<Category>('/categories', { name: 'Lazer', kind: 'expense' });
    const ids = [first.id, second.id];

    const given = await call('POST', '/transactions/categorize', { ids, categoryId: fun.id });
    expect(given).toEqual({ status: 200, body: { count: 2 } });
    expect(await categoriesOf(ids)).toEqual([fun.id, fun.id]);

    await call('POST', '/transactions/categorize', { ids, categoryId: null });
    expect(await categoriesOf(ids)).toEqual([null, null]);
  });

  it('changes nothing when one of them cannot have the category', async () => {
    const { call, first, second, income, legId, groceries, list } = await setupSeveral();
    const before = await list();
    const attempt = async (id: string) => {
      const body = { ids: [second.id, first.id, id], categoryId: groceries.id };
      const response = await call('POST', '/transactions/categorize', body);
      return [response.status, errorCode(response)];
    };

    expect(await attempt(income.id)).toEqual([422, 'category_kind_mismatch']);
    expect(await attempt(legId)).toEqual([409, 'part_of_transfer']);
    expect(await attempt('gone')).toEqual([404, 'not_found']);
    expect(await list()).toEqual(before);
  });

  it('refuses an empty selection, and one that repeats a transaction', async () => {
    const { call, first } = await setupSeveral();

    for (const ids of [[], [first.id, first.id]]) {
      const response = await call('POST', '/transactions/categorize', { ids, categoryId: null });
      expect([response.status, issuePaths(response)]).toEqual([400, ['ids']]);
    }
  });
});

describe('POST /api/transactions/delete', () => {
  it('deletes several transactions, and a transfer from both accounts', async () => {
    const { call, first, second, income, legId, list } = await setupSeveral();

    // One was deleted in another tab.
    await call('DELETE', `/transactions/${second.id}`);
    const body = { ids: [first.id, second.id, legId] };
    const deleted = await call('POST', '/transactions/delete', body);

    expect(deleted).toEqual({ status: 200, body: { count: 2 } });
    expect((await list()).map((item) => item.id)).toEqual([income.id]);
  });
});

describe('GET /api/transactions', () => {
  async function setupList() {
    const context = await setup();
    const add = (description: string, date: string, fields: object = {}) =>
      context.post<Transaction>('/transactions', {
        ...context.expense,
        description,
        date,
        ...fields,
      });
    const list = async (query: Record<string, string> = {}) =>
      (await context.call<TransactionPage>('GET', `/transactions?${new URLSearchParams(query)}`))
        .body;
    const descriptions = async (query: Record<string, string> = {}) =>
      (await list(query)).items.map((transaction) => transaction.description);
    return { ...context, add, list, descriptions };
  }

  it('lists newest first, keeping same-day transactions in the order they were created', async () => {
    const { add, descriptions } = await setupList();
    await add('first', '2026-12-05');
    await add('newest', '2026-12-07');
    await add('second', '2026-12-05');

    expect(await descriptions()).toEqual(['newest', 'second', 'first']);
  });

  it('filters by account, category, kind and period', async () => {
    const { add, descriptions, nubank, wallet, groceries, salary } = await setupList();
    await add('Padaria', '2026-12-05');
    await add('Feira', '2026-12-06', { accountId: wallet.id, categoryId: null });
    await add('Salário', '2026-12-07', {
      kind: 'income',
      amount: brl('5000'),
      categoryId: salary.id,
    });

    expect(await descriptions({ accountId: wallet.id })).toEqual(['Feira']);
    expect(await descriptions({ categoryId: groceries.id })).toEqual(['Padaria']);
    expect(await descriptions({ kind: 'income' })).toEqual(['Salário']);
    expect(await descriptions({ from: '2026-12-06', to: '2026-12-06' })).toEqual(['Feira']);
    expect(await descriptions({ accountId: nubank.id, kind: 'expense' })).toEqual(['Padaria']);
  });

  it('searches descriptions, ignoring case and accents', async () => {
    const { add, descriptions } = await setupList();
    await add('PADARIA PÃO QUENTE', '2026-12-05');
    await add('Pao de Açúcar', '2026-12-06');
    await add('100% Natural', '2026-12-07');

    expect(await descriptions({ search: 'pão' })).toEqual(['Pao de Açúcar', 'PADARIA PÃO QUENTE']);
    expect(await descriptions({ search: ' ACUCAR ' })).toEqual(['Pao de Açúcar']);
    // Not a wildcard.
    expect(await descriptions({ search: '%' })).toEqual(['100% Natural']);
    expect(await descriptions({ search: '' })).toHaveLength(3);
  });

  it('filters by the size of the amount, whatever its sign', async () => {
    const { add, descriptions, salary } = await setupList();
    await add('small', '2026-12-05', { amount: brl('-9.99') });
    await add('expense', '2026-12-06', { amount: brl('-10') });
    const income = { kind: 'income', categoryId: salary.id };
    await add('income', '2026-12-07', { ...income, amount: brl('20') });
    await add('large', '2026-12-08', { ...income, amount: brl('20.01') });

    expect(await descriptions({ minAmount: '10', maxAmount: '20' })).toEqual(['income', 'expense']);
    expect(await descriptions({ maxAmount: '9.99' })).toEqual(['small']);
    expect(await descriptions({ minAmount: '20.01' })).toEqual(['large']);
  });

  it('finds income and expenses without a category', async () => {
    const { add, post, opening, descriptions } = await setupList();
    await post('/transactions', opening);
    await add('Padaria', '2026-12-05');
    await add('Presente', '2026-12-06', { categoryId: null });
    await add('Pix', '2026-12-07', { categoryId: null, kind: 'income', amount: brl('30') });

    expect(await descriptions({ uncategorized: 'true' })).toEqual(['Pix', 'Presente']);
    expect(await descriptions({ uncategorized: 'true', kind: 'expense' })).toEqual(['Presente']);
  });

  it('pages through every transaction exactly once', async () => {
    const { add, list } = await setupList();
    for (const [description, date] of [
      ['a', '2026-12-05'],
      ['b', '2026-12-07'],
      ['c', '2026-12-05'],
      ['d', '2026-12-07'],
      ['e', '2026-12-06'],
    ] as const) {
      await add(description, date);
    }

    const pages: string[][] = [];
    let cursor: string | null = null;
    do {
      const page: TransactionPage = await list({ limit: '2', ...(cursor ? { cursor } : {}) });
      pages.push(page.items.map((transaction) => transaction.description));
      cursor = page.nextCursor;
    } while (cursor);

    expect(pages).toEqual([['d', 'b'], ['e', 'c'], ['a']]);
    expect((await list({ limit: '5' })).nextCursor).toBeNull();
  });

  it('keeps its place when a transaction before it is deleted', async () => {
    const { call, add, list, descriptions } = await setupList();
    for (const description of ['a', 'b', 'c', 'd']) await add(description, '2026-12-05');
    const first = await list({ limit: '2' });

    await call('DELETE', `/transactions/${first.items[0]?.id}`);

    // Counting from the start instead would now skip b.
    expect(await descriptions({ limit: '2', cursor: first.nextCursor ?? '' })).toEqual(['b', 'a']);
  });

  it('refuses invalid filters and unknown cursors', async () => {
    const { call } = await setupList();

    for (const [query, path] of [
      ['limit=0', 'limit'],
      ['kind=gift', 'kind'],
      ['cursor=nonsense', 'cursor'],
      ['minAmount=-1', 'minAmount'],
      ['maxAmount=1,50', 'maxAmount'],
      ['minAmount=20&maxAmount=10', 'maxAmount'],
      ['uncategorized=true&categoryId=x', 'uncategorized'],
    ]) {
      const response = await call('GET', `/transactions?${query}`);
      expect([response.status, issuePaths(response)]).toEqual([400, [path]]);
    }
  });
});

describe('GET /api/transactions/summary', () => {
  it('adds up what the filters match, however many there are', async () => {
    const { call, post, expense, opening, nubank, wallet, salary } = await setup();
    const summary = async (query = '') =>
      (await call<TransactionSummary>('GET', `/transactions/summary?transfers=once${query}`)).body;
    const none = { firstDay: null, lastDay: null, uncategorizedExpenses: 0 };
    expect(await summary()).toEqual({ count: 0, totals: [], overall: none });

    await post('/transactions', opening);
    await post('/transactions', expense);
    await post('/transactions', { ...expense, categoryId: null, amount: brl('-0.50') });
    const income = { kind: 'income', categoryId: salary.id, amount: brl('5000') };
    await post('/transactions', { ...expense, ...income, date: '2026-12-10' });
    await post('/transfers', {
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-08',
      amount: brl('200'),
    });

    const overall = { firstDay: '2026-12-01', lastDay: '2026-12-10', uncategorizedExpenses: 1 };
    const totals = (income: string, expenses: string, transfers: string) => [
      { currency: 'BRL', income: brl(income), expenses: brl(expenses), transfers: brl(transfers) },
    ];
    // The opening balance is one of the five, but is neither income nor an expense.
    expect(await summary()).toEqual({
      count: 5,
      totals: totals('5000.00', '-43.00', '200.00'),
      overall,
    });
    expect(await summary('&to=2026-12-07&kind=expense')).toEqual({
      count: 2,
      totals: totals('0.00', '-43.00', '0.00'),
      overall,
    });
    expect(await summary(`&accountId=${wallet.id}`)).toEqual({
      count: 1,
      totals: totals('0.00', '0.00', '200.00'),
      overall,
    });
  });

  it('refuses the filters the list refuses', async () => {
    const { call } = await setup();

    const response = await call('GET', '/transactions/summary?from=2026-12-02&to=2026-12-01');

    expect([response.status, issuePaths(response)]).toEqual([400, ['to']]);
  });
});

describe('GET /api/balances', () => {
  it('adds up every account, up to and including a day', async () => {
    const { call, post, archive, expense, opening, nubank, wallet } = await setup();
    await post('/transactions', opening);
    await post('/transactions', expense);
    await post('/transactions', { ...expense, date: '2026-12-08', amount: brl('-0.01') });
    await archive(`/accounts/${wallet.id}`);
    const balances = async (query = '') =>
      (await call<AccountBalance[]>('GET', `/balances${query}`)).body;
    const both = (nubankBalance: string) => [
      { accountId: nubank.id, balance: brl(nubankBalance) },
      { accountId: wallet.id, balance: brl('0.00') },
    ];

    expect(await balances()).toEqual(both('1457.49'));
    expect(await balances('?date=2026-12-07')).toEqual(both('1457.50'));
    expect(await balances('?date=2026-11-30')).toEqual(both('0.00'));
  });

  it('refuses an invalid day', async () => {
    const { call } = await setup();

    const response = await call('GET', '/balances?date=2026-02-30');

    expect([response.status, issuePaths(response)]).toEqual([400, ['date']]);
  });
});

describe('transfer legs', () => {
  // Transfers are created through their own API; here the legs go straight into the table.
  async function setupTransfer() {
    const context = await setup();
    const leg = context.db.prepare(
      `INSERT INTO "transaction" (id, account_id, currency, kind, date, amount_micros,
                                  description, transfer_id, created_at, updated_at)
       VALUES (?, ?, 'BRL', 'transfer', '2026-12-07', ?, 'Saque', 'saque', ?, ?)`,
    );
    const now = new Date().toISOString();
    leg.run('saque-out', context.nubank.id, -100_000_000n, now, now);
    leg.run('saque-in', context.wallet.id, 100_000_000n, now, now);
    return context;
  }

  it('lists both legs, sharing their transfer, and counts them in balances', async () => {
    const { call, nubank, wallet } = await setupTransfer();
    const [out, into] = [
      { id: 'saque-out', amount: brl('-100.00'), otherAccountId: wallet.id },
      { id: 'saque-in', amount: brl('100.00'), otherAccountId: nubank.id },
    ];

    const { body } = await call<TransactionPage>('GET', '/transactions?kind=transfer');
    const balances = await call<AccountBalance[]>('GET', '/balances');

    // Both on the same day, so ordered by id.
    expect(body.items).toEqual([
      expect.objectContaining({ ...out, kind: 'transfer', transferId: 'saque' }),
      expect.objectContaining({ ...into, kind: 'transfer', transferId: 'saque' }),
    ]);
    expect(balances.body).toEqual([
      { accountId: nubank.id, balance: brl('-100.00') },
      { accountId: wallet.id, balance: brl('100.00') },
    ]);
  });

  it('lists a transfer once when asked, by the leg that fits', async () => {
    const { call, wallet, nubank } = await setupTransfer();
    const ids = async (query: string) =>
      (await call<TransactionPage>('GET', `/transactions?transfers=once${query}`)).body.items.map(
        (item) => item.id,
      );

    expect(await ids('')).toEqual(['saque-out']);
    expect(await ids(`&accountId=${nubank.id}`)).toEqual(['saque-out']);
    expect(await ids(`&accountId=${wallet.id}`)).toEqual(['saque-in']);
  });

  it('refuses to create a leg on its own', async () => {
    const { call, expense } = await setup();

    const response = await call('POST', '/transactions', {
      ...expense,
      kind: 'transfer',
      categoryId: null,
    });

    expect(response.status).toBe(400);
    expect(issuePaths(response)).toEqual(['kind']);
  });

  it('refuses to change or delete a leg on its own', async () => {
    const { call } = await setupTransfer();

    const changed = await call('PATCH', '/transactions/saque-out', { description: 'Pix' });
    const deleted = await call('DELETE', '/transactions/saque-out');

    expect([changed.status, errorCode(changed)]).toEqual([409, 'part_of_transfer']);
    expect([deleted.status, errorCode(deleted)]).toEqual([409, 'part_of_transfer']);
    expect((await call<Transaction>('GET', '/transactions/saque-out')).body.description).toBe(
      'Saque',
    );
  });
});
