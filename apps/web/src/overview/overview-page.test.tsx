import { openTestApp } from '@finance-tracker/server/test-support';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** The link to the account called `name`, which also shows its balance. */
async function accountLink(name: string) {
  return within(await screen.findByRole('link', { name: new RegExp(`^${name}`) }));
}

/** Each account row's text, with the non-breaking space after "R$" made a plain one. */
function rowTexts(list: HTMLElement) {
  return within(list)
    .getAllByRole('link')
    .map((link) => link.textContent?.replaceAll(' ', ' '));
}

describe('OverviewPage, balances', () => {
  // A balance counts transactions up to today, so today is fixed.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 12));
  });
  afterEach(() => vi.useRealTimers());

  /** Three accounts: one with history, one card in debt, and one with nothing yet. */
  async function seedBalances(api: Api) {
    const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    const card = await api.accounts.create({ name: 'Cartão', type: 'credit_card' });
    await api.accounts.create({ name: 'Carteira', type: 'cash' });
    for (const [accountId, kind, date, amount] of [
      [nubank.id, 'opening_balance', '2026-12-01', '1500'],
      [nubank.id, 'expense', '2026-12-05', '-42.50'],
      // Dated after today, so not in today's balance yet.
      [nubank.id, 'expense', '2026-12-10', '-100'],
      [card.id, 'opening_balance', '2026-12-01', '-338.67'],
    ] as const) {
      await api.transactions.create({ accountId, kind, date, amount: brl(amount) });
    }
  }

  it('leads to Contas while there are no accounts', async () => {
    const { router, user } = await renderApp('/');

    expect(await screen.findByText('Nenhuma conta ainda')).toBeDefined();
    await user.click(screen.getByRole('link', { name: 'Ir para Contas' }));

    expect(router.state.location.pathname).toBe('/accounts');
  });

  it('adds up every account as of today, and lists them by name', async () => {
    await renderApp('/', { seed: seedBalances });

    const total = await screen.findByRole('region', { name: 'Saldo total' });
    expect(within(total).getByText('R$ 1.118,83')).toBeDefined();

    const list = screen.getByRole('region', { name: 'Saldo por conta' });
    expect(rowTexts(list)).toEqual([
      'CartãoCartão de crédito-R$ 338,67',
      'CarteiraDinheiroR$ 0,00',
      'NubankConta correnteR$ 1.457,50',
    ]);
  });

  it('shows how the total changed over the last three months, with a chart of it', async () => {
    await renderApp('/', { seed: seedBalances });

    const total = await screen.findByRole('region', { name: 'Saldo total' });
    // Nothing was there three months ago, so there is no percentage.
    expect(await within(total).findByText('+R$ 1.118,83')).toBeDefined();
    expect(within(total).queryByText(/%/)).toBeNull();
    expect(within(total).getByRole('button', { name: 'Últimos 3 meses' })).toHaveProperty(
      'ariaPressed',
      'true',
    );
    expect(
      within(total).getByRole('img', {
        name: /^Saldo total de .+: de R\$\s0,00 para R\$\s1\.118,83\.$/,
      }),
    ).toBeDefined();
  });

  it('shows the change as a percentage for another period, when it starts above zero', async () => {
    const { user } = await renderApp('/', {
      seed: async (api) => {
        const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
        await api.transactions.create({
          accountId: nubank.id,
          kind: 'opening_balance',
          date: '2026-10-01',
          amount: brl('1000'),
        });
        await api.transactions.create({
          accountId: nubank.id,
          kind: 'income',
          date: '2026-12-05',
          amount: brl('100'),
        });
      },
    });
    const total = await screen.findByRole('region', { name: 'Saldo total' });

    await user.click(within(total).getByRole('button', { name: 'Último mês' }));

    expect(await within(total).findByText('+10,00%')).toBeDefined();
    expect(within(total).getByText('+R$ 100,00')).toBeDefined();
    expect(within(total).getByRole('button', { name: 'Último mês' })).toHaveProperty(
      'ariaPressed',
      'true',
    );
  });

  it('counts archived accounts, listing those that still hold money', async () => {
    await renderApp('/', {
      seed: async (api) => {
        await seedBalances(api);
        const savings = await api.accounts.create({ name: 'Poupança', type: 'savings' });
        await api.transactions.create({
          accountId: savings.id,
          kind: 'opening_balance',
          date: '2026-12-01',
          amount: brl('200'),
        });
        const wallet = (await api.accounts.list()).find((item) => item.name === 'Carteira');
        await api.accounts.update(savings.id, { archived: true });
        await api.accounts.update(wallet?.id ?? '', { archived: true });
      },
    });

    const total = await screen.findByRole('region', { name: 'Saldo total' });
    expect(within(total).getByText('R$ 1.318,83')).toBeDefined();

    // Archived accounts come last, after the ones in use.
    const list = screen.getByRole('region', { name: 'Saldo por conta' });
    expect(rowTexts(list)).toEqual([
      'CartãoCartão de crédito-R$ 338,67',
      'NubankConta correnteR$ 1.457,50',
      'PoupançaPoupança · arquivadaR$ 200,00',
    ]);
  });

  it('opens the transactions of an account', async () => {
    const { api, router, user } = await renderApp('/', { seed: seedBalances });
    const nubank = (await api.accounts.list()).find((item) => item.name === 'Nubank');

    await user.click(await screen.findByRole('link', { name: /^Nubank/ }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe(`?account=${nubank?.id}`);
    expect(await screen.findByLabelText('Conta')).toHaveProperty('value', nubank?.id);
  });

  it('offers to try again when the balances cannot be loaded', async () => {
    const server = openTestApp();
    let balancesFail = true;
    const { user } = await renderApp('/', {
      seed: seedBalances,
      send: (path, init) =>
        balancesFail && path.includes('/balances')
          ? Promise.resolve(new Response(null, { status: 500 }))
          : Promise.resolve(server.request(path, init)),
    });

    expect(await screen.findByText('Algo deu errado. Tente de novo.')).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Saldo total' })).toBeNull();

    balancesFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await (await accountLink('Nubank')).findByText('R$ 1.457,50')).toBeDefined();
  });
});

describe('OverviewPage, month', () => {
  // This month is the one the overview opens on, so today is fixed.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 12));
  });
  afterEach(() => vi.useRealTimers());

  /**
   * December and November with income and expenses, October with only an expense, and
   * September with nothing. The opening balance and the transfer never count.
   */
  async function seedMonths(api: Api) {
    const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
    for (const [kind, date, amount] of [
      ['opening_balance', '2026-09-01', '1000'],
      ['expense', '2026-10-15', '-250'],
      ['income', '2026-11-10', '5000'],
      ['expense', '2026-11-20', '-300'],
      ['income', '2026-12-05', '6500'],
      ['expense', '2026-12-05', '-42.50'],
      ['expense', '2026-12-31', '-1414.82'],
    ] as const) {
      await api.transactions.create({ accountId: nubank.id, kind, date, amount: brl(amount) });
    }
    await api.transfers.create({
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-06',
      amount: brl('200'),
    });
  }

  /** The figures shown under the heading `month`, by label. */
  async function figures(month: string) {
    const region = await screen.findByRole('region', { name: month });
    const terms = await within(region).findAllByRole('term');
    return Object.fromEntries(
      terms.map((term) => [
        term.textContent,
        term.nextElementSibling?.textContent?.replaceAll(' ', ' '),
      ]),
    );
  }

  it('opens on this month’s income, expenses and result', async () => {
    await renderApp('/', { seed: seedMonths });

    expect(await figures('dezembro de 2026')).toEqual({
      Receitas: 'R$ 6.500,00',
      Despesas: 'R$ 1.457,32',
      Resultado: 'R$ 5.042,68',
    });
    expect(screen.queryByRole('button', { name: 'Este mês' })).toBeNull();
  });

  it('moves between months, keeping the month in the address', async () => {
    const { router, user } = await renderApp('/', { seed: seedMonths });
    await figures('dezembro de 2026');

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));
    expect(router.state.location.search).toBe('?month=2026-11');
    expect(await figures('novembro de 2026')).toEqual({
      Receitas: 'R$ 5.000,00',
      Despesas: 'R$ 300,00',
      Resultado: 'R$ 4.700,00',
    });

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));
    expect(await figures('outubro de 2026')).toEqual({
      Receitas: 'R$ 0,00',
      Despesas: 'R$ 250,00',
      Resultado: '-R$ 250,00',
    });

    await user.click(screen.getByRole('button', { name: 'Este mês' }));
    expect(router.state.location.search).toBe('');
    expect(await figures('dezembro de 2026')).toMatchObject({ Receitas: 'R$ 6.500,00' });

    await user.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(router.state.location.search).toBe('?month=2027-01');
    expect(await figures('janeiro de 2027')).toMatchObject({ Resultado: 'R$ 0,00' });
  });

  /** The history's rows, header first, each as its cells' texts and its bars' lengths. */
  async function history() {
    const region = await screen.findByRole('region', { name: 'Últimos 6 meses' });
    return within(region)
      .getAllByRole('row')
      .map((row) => ({
        cells: [...row.children].map((cell) => cell.textContent?.replaceAll(' ', ' ')),
        bars: [...row.querySelectorAll<HTMLElement>('[style]')].map((bar) => bar.style.width),
      }));
  }

  it('compares the six months up to the chosen one, newest first', async () => {
    const { user } = await renderApp('/', { seed: seedMonths });

    expect(await history()).toEqual([
      { cells: ['Mês', 'Receitas', 'Despesas', 'Resultado'], bars: [] },
      {
        cells: ['dez. de 2026', 'R$ 6.500,00', 'R$ 1.457,32', 'R$ 5.042,68'],
        // Both columns share one scale: the largest amount of all is the longest bar.
        bars: ['100%', '22.42%'],
      },
      {
        cells: ['nov. de 2026', 'R$ 5.000,00', 'R$ 300,00', 'R$ 4.700,00'],
        bars: ['76.92%', '4.61%'],
      },
      { cells: ['out. de 2026', 'R$ 0,00', 'R$ 250,00', '-R$ 250,00'], bars: ['3.84%'] },
      { cells: ['set. de 2026', 'R$ 0,00', 'R$ 0,00', 'R$ 0,00'], bars: [] },
      { cells: ['ago. de 2026', 'R$ 0,00', 'R$ 0,00', 'R$ 0,00'], bars: [] },
      { cells: ['jul. de 2026', 'R$ 0,00', 'R$ 0,00', 'R$ 0,00'], bars: [] },
    ]);

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await figures('novembro de 2026');
    const months = (await history()).slice(1).map(({ cells }) => cells[0]);
    expect(months).toEqual([
      'nov. de 2026',
      'out. de 2026',
      'set. de 2026',
      'ago. de 2026',
      'jul. de 2026',
      'jun. de 2026',
    ]);
  });

  it('opens a bookmarked month', async () => {
    await renderApp('/?month=2026-09', { seed: seedMonths });

    expect(await figures('setembro de 2026')).toEqual({
      Receitas: 'R$ 0,00',
      Despesas: 'R$ 0,00',
      Resultado: 'R$ 0,00',
    });
  });

  it('opens on this month when the address has no valid month', async () => {
    await renderApp('/?month=2026-13', { seed: seedMonths });

    expect(await figures('dezembro de 2026')).toMatchObject({ Receitas: 'R$ 6.500,00' });
  });

  it('leads to the month’s transactions', async () => {
    const { router, user } = await renderApp('/?month=2026-11', { seed: seedMonths });

    await user.click(await screen.findByRole('link', { name: 'Ver as transações do mês' }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe('?from=2026-11-01&to=2026-11-30');
  });

  it('offers to try again when the figures cannot be loaded', async () => {
    const server = openTestApp();
    let reportsFail = true;
    const { user } = await renderApp('/', {
      seed: seedMonths,
      send: (path, init) =>
        reportsFail && path.includes('/reports/cash-flow')
          ? Promise.resolve(new Response(null, { status: 500 }))
          : Promise.resolve(server.request(path, init)),
    });

    const month = await screen.findByRole('region', { name: 'dezembro de 2026' });
    expect(await within(month).findByText('Algo deu errado. Tente de novo.')).toBeDefined();
    // The balances do not depend on it.
    expect(await (await accountLink('Nubank')).findByText(/R\$/)).toBeDefined();

    reportsFail = false;
    await user.click(within(month).getByRole('button', { name: 'Tentar de novo' }));

    expect(await figures('dezembro de 2026')).toMatchObject({ Receitas: 'R$ 6.500,00' });
  });
});

describe('OverviewPage, spending by category', () => {
  // The overview opens on this month, so today is fixed.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 12));
  });
  afterEach(() => vi.useRealTimers());

  /**
   * December's expenses in three categories, one of them archived since, and one without a
   * category. November has one more expense; income and a transfer never count.
   */
  async function seedSpending(api: Api) {
    const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
    const category = async (name: string, kind: 'income' | 'expense' = 'expense') =>
      (await api.categories.create({ name, kind })).id;
    const groceries = await category('Mercado');
    const transport = await category('Transporte');
    const leisure = await category('Lazer');
    const salary = await category('Salário', 'income');
    for (const [kind, date, amount, categoryId] of [
      ['expense', '2026-11-30', '-500', groceries],
      ['expense', '2026-12-01', '-300', groceries],
      ['expense', '2026-12-03', '-120', transport],
      ['expense', '2026-12-10', '-80', leisure],
      ['expense', '2026-12-15', '-542.10', groceries],
      ['expense', '2026-12-31', '-60', null],
      ['income', '2026-12-05', '6500', salary],
    ] as const) {
      await api.transactions.create({
        accountId: nubank.id,
        kind,
        date,
        amount: brl(amount),
        categoryId,
      });
    }
    await api.transfers.create({
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-06',
      amount: brl('200'),
    });
    await api.categories.update(leisure, { archived: true });
  }

  /** Each category's row, as its text and its bar's length. */
  async function spendingRows() {
    const region = await screen.findByRole('region', { name: 'Gastos por categoria' });
    return (await within(region).findAllByRole('listitem')).map((item) => ({
      text: item.textContent?.replaceAll(' ', ' '),
      bar: item.querySelector<HTMLElement>('[style]')?.style.width,
    }));
  }

  it('shows where the month’s money went, most first', async () => {
    await renderApp('/', { seed: seedSpending });

    // The share is of the month's expenses; the bar compares with the largest category.
    expect(await spendingRows()).toEqual([
      { text: 'MercadoR$ 842,1076,4%', bar: '100%' },
      { text: 'TransporteR$ 120,0010,9%', bar: '14.25%' },
      { text: 'LazerR$ 80,007,3%', bar: '9.5%' },
      { text: 'Sem categoriaR$ 60,005,4%', bar: '7.12%' },
    ]);
  });

  it('opens a category’s transactions in the month', async () => {
    const { api, router, user } = await renderApp('/', { seed: seedSpending });
    const groceries = (await api.categories.list()).find((item) => item.name === 'Mercado');
    const region = await screen.findByRole('region', { name: 'Gastos por categoria' });

    // The transaction list cannot show only the ones without a category.
    expect(within(region).queryByRole('link', { name: /^Sem categoria/ })).toBeNull();
    await user.click(await within(region).findByRole('link', { name: /^Mercado/ }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe(
      `?category=${groceries?.id}&from=2026-12-01&to=2026-12-31`,
    );
  });

  it('follows the chosen month', async () => {
    await renderApp('/?month=2026-11', { seed: seedSpending });

    expect(await spendingRows()).toEqual([{ text: 'MercadoR$ 500,00100%', bar: '100%' }]);
  });

  it('says so when nothing was spent', async () => {
    await renderApp('/?month=2026-10', { seed: seedSpending });

    expect(await screen.findByText('Nenhuma despesa em outubro de 2026.')).toBeDefined();
  });

  it('offers to try again when the spending cannot be loaded', async () => {
    const server = openTestApp();
    let spendingFails = true;
    const { user } = await renderApp('/', {
      seed: seedSpending,
      send: (path, init) =>
        spendingFails && path.includes('/reports/spending')
          ? Promise.resolve(new Response(null, { status: 500 }))
          : Promise.resolve(server.request(path, init)),
    });

    const region = await screen.findByRole('region', { name: 'Gastos por categoria' });
    expect(await within(region).findByText('Algo deu errado. Tente de novo.')).toBeDefined();

    spendingFails = false;
    await user.click(within(region).getByRole('button', { name: 'Tentar de novo' }));

    expect(await spendingRows()).toHaveLength(4);
  });
});
