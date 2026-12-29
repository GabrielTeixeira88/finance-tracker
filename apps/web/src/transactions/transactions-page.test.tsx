import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

// The list opens on this month, so today is fixed.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12));
});
afterEach(() => vi.useRealTimers());

/** A Nubank account with a few transactions over three days of December. */
async function seedHistory(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const groceries = await api.categories.create({ name: 'Mercado', kind: 'expense' });
  await api.categories.create({ name: 'Lazer', kind: 'expense' });
  const salary = await api.categories.create({ name: 'Salário', kind: 'income' });
  const add = (fields: Omit<Parameters<Api['transactions']['create']>[0], 'accountId'>) =>
    api.transactions.create({ accountId: nubank.id, ...fields });
  await add({ kind: 'opening_balance', date: '2026-12-01', amount: brl('1500') });
  await add({
    kind: 'expense',
    date: '2026-12-05',
    amount: brl('-42.50'),
    categoryId: groceries.id,
    description: 'Padaria',
  });
  await add({ kind: 'expense', date: '2026-12-05', amount: brl('-7.50'), description: 'Banca' });
  await add({ kind: 'income', date: '2026-12-07', amount: brl('5000'), categoryId: salary.id });
}

/** A checking account, a credit card and a wallet, with a bill paid and some cash taken out. */
async function seedTransfers(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const card = await api.accounts.create({ name: 'Cartão', type: 'credit_card' });
  const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
  const move = (toAccountId: string, amount: string, description: string) =>
    api.transfers.create({
      fromAccountId: nubank.id,
      toAccountId,
      date: '2026-12-07',
      amount: brl(amount),
      description,
    });
  await move(wallet.id, '200', 'Saque');
  await move(card.id, '900', 'Fatura');
}

/** Each row's cells, day rows included, in the order shown and with plain spaces. */
function rows() {
  return within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1) // The column names, for screen readers.
    .map((row) =>
      [...row.children]
        .map((cell) => cell.textContent?.replaceAll('\u00a0', ' ').trim())
        .filter(Boolean)
        .join(' | '),
    );
}

const openPage = async (seed: (api: Api) => Promise<unknown>, path = '/transactions') => {
  const app = await renderApp(path, { seed });
  await screen.findByRole('table');
  return app;
};

describe('TransactionsPage', () => {
  it('is reachable from the menu', async () => {
    const { router, user } = await renderApp();

    await user.click(screen.getByRole('link', { name: 'Movimentações' }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(await screen.findByRole('heading', { level: 1, name: 'Movimentações' })).toBeDefined();
  });

  it('says when there are no transactions yet, with nothing to filter', async () => {
    await renderApp('/transactions');

    expect(await screen.findByText('Nenhum lançamento ainda')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Conta' })).toBeNull();
  });

  it('lists transactions under each day, newest first', async () => {
    await openPage(seedHistory);

    expect(rows()).toEqual([
      'segunda-feira, 7 de dezembro | R$ 5.000,00',
      // No description: the category names it.
      'Salário | Lançado à mãoNubank | Salário | +R$ 5.000,00',
      'sábado, 5 de dezembro2 lançamentos | -R$ 50,00',
      'Banca | Lançado à mãoNubank | + Categorizar | -R$ 7,50',
      'Padaria | Lançado à mãoNubank | Mercado | -R$ 42,50',
      // An opening balance is neither income nor an expense, so its day has no total.
      'terça-feira, 1 de dezembro',
      'Saldo inicial | Lançado à mãoNubank | Saldo inicial | R$ 1.500,00',
    ]);
  });

  it('shows a transfer once, with both accounts, outside the totals', async () => {
    await openPage(seedTransfers);

    expect(rows()).toEqual([
      'segunda-feira, 7 de dezembro2 lançamentos',
      'Faturanão conta como gasto | Lançado à mãoNubank → Cartão | Pagamento de fatura | -R$ 900,00',
      'Saquenão conta como gasto | Lançado à mãoNubank → Carteira | Transferência | -R$ 200,00',
    ]);
    const main = within(screen.getByRole('main'));
    expect(main.getByText('gastos').textContent).toBe('gastos R$\u00a00,00');
    expect(main.getByText(/^transferências/).textContent).toBe('transferências R$\u00a01.100,00');
  });

  it('shows a transfer from the side of the account it is narrowed to', async () => {
    const { api, router } = await openPage(seedTransfers);
    const wallet = (await api.accounts.list()).find((account) => account.name === 'Carteira');

    await router.navigate(`/transactions?account=${wallet?.id}`);

    await waitFor(() =>
      expect(rows().slice(1)).toEqual([
        'Saquenão conta como gasto | Lançado à mãoNubank → Carteira | Transferência | +R$ 200,00',
      ]),
    );
  });

  it('adds up what is listed', async () => {
    await openPage(seedHistory);

    const main = within(screen.getByRole('main'));
    expect(main.getByText('4 lançamentos')).toBeDefined();
    expect(main.getByText('gastos').textContent).toBe('gastos R$\u00a050,00');
    expect(main.getByText('entradas').textContent).toBe('entradas R$\u00a05.000,00');
  });

  it('says which file a transaction was imported from', async () => {
    await openPage(async (api) => {
      const { id } = await api.accounts.create({ name: 'Nubank', type: 'checking' });
      const content = [
        '<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKTRANLIST>',
        '<STMTTRN><TRNTYPE>OTHER<DTPOSTED>20261205<TRNAMT>-42.50<FITID>synthetic-1<MEMO>Padaria</STMTTRN>',
        '</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>',
      ].join('\n');
      await api.imports.create({
        accountId: id,
        fileName: 'dezembro.ofx',
        content,
        rows: [{ index: 0 }],
      });
    });

    expect(screen.getByTitle('Importado de dezembro.ofx')).toBeDefined();
  });

  it('leaves out the total of a day that goes on in what is still to be loaded', async () => {
    const { user } = await openPage(async (api) => {
      const { id } = await api.accounts.create({ name: 'Nubank', type: 'checking' });
      // 100 are loaded at a time: two of the older day's three are in the first page.
      for (let index = 1; index <= 101; index++) {
        await api.transactions.create({
          accountId: id,
          kind: 'expense',
          date: index <= 3 ? '2026-12-04' : '2026-12-05',
          amount: brl('-1'),
          description: `Compra ${index}`,
        });
      }
    });

    expect(screen.getAllByText(/^Compra /)).toHaveLength(100);
    expect(rows()[0]).toBe('sábado, 5 de dezembro98 lançamentos | -R$ 98,00');
    expect(rows()[99]).toBe('sexta-feira, 4 de dezembro');
    // The summary is about all of them.
    expect(screen.getByText('101 lançamentos')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

    expect(await screen.findByText('Compra 1')).toBeDefined();
    expect(rows()[99]).toBe('sexta-feira, 4 de dezembro3 lançamentos | -R$ 3,00');
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('offers to try again when the server cannot be reached', async () => {
    await renderApp('/transactions', {
      send: () => Promise.reject(new TypeError('Failed to fetch')),
    });

    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDefined();
  });
});

describe('TransactionsPage, categories in the list', () => {
  const picker = () => within(screen.getByRole('dialog'));
  const saved = async (api: Api, description: string) => {
    const { items } = await api.transactions.list({ search: description });
    const names = new Map((await api.categories.list()).map((item) => [item.id, item.name]));
    return items.map((item) => names.get(item.categoryId ?? '') ?? null);
  };

  it('gives a transaction a category, offering those of its kind', async () => {
    const { api, user } = await openPage(seedHistory);
    expect(screen.getByRole('link', { name: '1 para categorizar' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Escolher a categoria de Banca' }));
    expect(
      picker()
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Lazer', 'Mercado']);
    await user.click(picker().getByRole('button', { name: 'Lazer' }));

    expect(await screen.findByRole('button', { name: 'Categoria de Banca: Lazer' })).toBeDefined();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Tudo categorizado')).toBeDefined();
    expect(await saved(api, 'Banca')).toEqual(['Lazer']);
  });

  it('takes a category away', async () => {
    const { api, user } = await openPage(seedHistory);

    await user.click(screen.getByRole('button', { name: 'Categoria de Padaria: Mercado' }));
    await user.click(picker().getByRole('button', { name: 'Tirar a categoria' }));

    expect(await screen.findByRole('link', { name: '2 para categorizar' })).toBeDefined();
    expect(await saved(api, 'Padaria')).toEqual([null]);
  });

  it('keeps the choices open with what went wrong', async () => {
    const { api, user } = await openPage(seedHistory);
    await user.click(screen.getByRole('button', { name: 'Escolher a categoria de Banca' }));
    // Archived in another tab since the list loaded.
    const lazer = (await api.categories.list()).find((item) => item.name === 'Lazer');
    await api.categories.update(lazer?.id ?? '', { archived: true });

    await user.click(picker().getByRole('button', { name: 'Lazer' }));

    expect(await picker().findByRole('alert')).toBeDefined();
    expect(await saved(api, 'Banca')).toEqual([null]);
  });

  it('leads to every expense without a category, whatever its month, and back', async () => {
    const { router, user } = await openPage(async (api) => {
      await seedHistory(api);
      const [nubank] = await api.accounts.list();
      await api.transactions.create({
        accountId: nubank?.id ?? '',
        kind: 'expense',
        date: '2026-10-02',
        amount: brl('-9'),
        description: 'Chaveiro',
      });
    });

    await user.click(screen.getByRole('link', { name: '2 para categorizar' }));
    await waitFor(() =>
      expect(rows().filter((row) => row.includes('Nubank'))).toEqual([
        'Banca | Lançado à mãoNubank | + Categorizar | -R$ 7,50',
        'Chaveiro | Lançado à mãoNubank | + Categorizar | -R$ 9,00',
      ]),
    );

    await user.click(screen.getByRole('link', { name: '2 para categorizar' }));
    expect(router.state.location.search).toBe('');
    expect(await screen.findByText('4 lançamentos')).toBeDefined();
  });
});

describe('TransactionsPage, row actions', () => {
  const openMenu = async (name: string, seed = seedHistory) => {
    const app = await openPage(seed);
    await app.user.click(screen.getByRole('button', { name: `Ações de ${name}` }));
    return { ...app, menu: within(screen.getByRole('dialog', { name: `Ações de ${name}` })) };
  };

  it('opens the form from the menu', async () => {
    const { menu, user } = await openMenu('Padaria');

    await user.click(menu.getByRole('button', { name: 'Editar' }));

    const form = within(await screen.findByRole('dialog', { name: 'Editar lançamento' }));
    expect((await form.findByLabelText<HTMLInputElement>('Descrição')).value).toBe('Padaria');
  });

  it('asks before deleting', async () => {
    const { api, menu, user } = await openMenu('Padaria');

    await user.click(menu.getByRole('button', { name: 'Excluir' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Excluir lançamento' }));
    expect((await api.transactions.list()).items).toHaveLength(4);
    await user.click(dialog.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByText('Padaria')).toBeNull());
    expect((await api.transactions.list()).items).toHaveLength(3);
  });

  it('deletes a transfer from both accounts', async () => {
    const { api, menu, user } = await openMenu('Saque', seedTransfers);

    await user.click(menu.getByRole('button', { name: 'Excluir' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Excluir transferência' }));
    await user.click(dialog.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByText('Saque')).toBeNull());
    // Only the bill's two legs are left.
    expect((await api.transactions.list()).items.map((leg) => leg.description)).toEqual([
      'Fatura',
      'Fatura',
    ]);
  });
});

describe('TransactionsPage, several at once', () => {
  const box = (name: string) =>
    screen.getByRole<HTMLInputElement>('checkbox', { name: `Selecionar ${name}` });
  const bar = () => within(screen.getByRole('region', { name: 'Seleção' }));
  const text = (element: HTMLElement) => element.textContent?.replaceAll('\u00a0', ' ');

  it('adds up what is chosen, a day at a time or one by one', async () => {
    const { user } = await openPage(seedHistory);
    expect(screen.queryByRole('region', { name: 'Seleção' })).toBeNull();

    await user.click(box('sábado, 5 de dezembro'));
    expect([box('Banca').checked, box('Padaria').checked]).toEqual([true, true]);
    expect(bar().getByRole('status').textContent).toBe('2 selecionados');
    expect(bar().getByText('-R$ 50,00')).toBeDefined();

    await user.click(box('Padaria'));
    expect(bar().getByRole('status').textContent).toBe('1 selecionado');
    expect(box('sábado, 5 de dezembro').indeterminate).toBe(true);

    await user.click(bar().getByRole('button', { name: 'Limpar seleção' }));
    expect(screen.queryByRole('region', { name: 'Seleção' })).toBeNull();
    expect(box('Banca').checked).toBe(false);
  });

  it('gives them all a category', async () => {
    const { api, user } = await openPage(seedHistory);
    await user.click(box('sábado, 5 de dezembro'));

    await user.click(bar().getByRole('button', { name: 'Categoria' }));
    const choices = within(screen.getByRole('dialog', { name: 'Categoria dos selecionados' }));
    await user.click(choices.getByRole('button', { name: 'Lazer' }));

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Seleção' })).toBeNull());
    const fun = (await api.categories.list()).find((item) => item.name === 'Lazer');
    const { items } = await api.transactions.list({ kind: 'expense' });
    expect(items.map((item) => item.categoryId)).toEqual([fun?.id, fun?.id]);
    expect(screen.getByText('Tudo categorizado')).toBeDefined();
  });

  it('offers categories only when they can all have the same', async () => {
    const { user } = await openPage(seedHistory);
    const category = () => bar().getByRole<HTMLButtonElement>('button', { name: 'Categoria' });

    // An opening balance has none, so it is left out.
    await user.click(box('Saldo inicial'));
    expect(category().disabled).toBe(true);
    await user.click(box('Padaria'));
    expect(category().disabled).toBe(false);
    expect(bar().getByText('categoria só vale para despesas e receitas')).toBeDefined();

    await user.click(box('Salário'));
    expect(category().disabled).toBe(true);
    expect(bar().getByText('para categorizar, escolha só despesas ou só receitas')).toBeDefined();
  });

  it('asks once before deleting them all, transfers included', async () => {
    const { api, user } = await openPage(async (api) => {
      await seedTransfers(api);
      const [nubank] = await api.accounts.list();
      await api.transactions.create({
        accountId: nubank?.id ?? '',
        kind: 'expense',
        date: '2026-12-06',
        amount: brl('-10'),
        description: 'Café',
      });
    });
    await user.click(box('Saque'));
    await user.click(box('Café'));
    // Transfers are no spending, so they are not in the total.
    expect(text(bar().getByText(/^-R\$/))).toBe('-R$ 10,00');

    await user.click(bar().getByRole('button', { name: 'Excluir' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Excluir 2 lançamentos' }));
    expect(dialog.getByText(/As transferências saem das duas contas/)).toBeDefined();
    await user.click(dialog.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByText('Café')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Seleção' })).toBeNull();
    expect((await api.transactions.list()).items.map((item) => item.description)).toEqual([
      'Fatura',
      'Fatura',
    ]);
  });

  it('starts over when the list shows something else', async () => {
    const { user } = await openPage(seedHistory);
    await user.click(box('Padaria'));

    await user.click(screen.getByRole('button', { name: /^Tipo/ }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Tipo' })).getByRole('button', {
        name: 'Despesas',
      }),
    );

    await waitFor(() => expect(screen.queryByText('Salário')).toBeNull());
    expect(box('Padaria').checked).toBe(false);
  });
});
