import { openTestApp } from '@finance-tracker/server/test-support';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** An element's text, with the no-break spaces Intl uses made plain ones. */
const textOf = (element: Element) => element.textContent?.replaceAll(/\s/g, ' ');

const region = (name: string) => screen.findByRole('region', { name });

/** The rows of the section called `name`, once they have loaded. */
async function rowsOf(name: string) {
  return (await within(await region(name)).findAllByRole('listitem')).map(textOf);
}

/** The income, spending and what was left, by label, once `title` is on the page. */
async function figuresOf(title: string) {
  await screen.findByRole('heading', { name: title });
  return Object.fromEntries(
    screen
      .getAllByRole('term')
      .map((term) => [textOf(term), term.nextElementSibling && textOf(term.nextElementSibling)]),
  );
}

/** Answers with an error to requests for `path` until `recover` is called. */
function failing(path: string) {
  const server = openTestApp();
  let fails = true;
  return {
    recover: () => {
      fails = false;
    },
    send: (url: string, init?: RequestInit) =>
      fails && url.includes(path)
        ? Promise.resolve(new Response(null, { status: 500 }))
        : Promise.resolve(server.request(url, init)),
  };
}

// The page shows this month up to today, so today is fixed.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12));
});
afterEach(() => vi.useRealTimers());

/**
 * A checking account with history since September, a card in debt and an empty wallet. The
 * opening balances and the transfer are never income or spending, and the last expense is
 * dated after today.
 */
async function seed(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const card = await api.accounts.create({ name: 'Cartão', type: 'credit_card' });
  const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
  const category = async (name: string, kind: 'income' | 'expense' = 'expense') =>
    (await api.categories.create({ name, kind })).id;
  const groceries = await category('Mercado');
  const transport = await category('Transporte');
  const leisure = await category('Lazer');
  const salary = await category('Salário', 'income');
  for (const [accountId, kind, date, amount, categoryId, description] of [
    [nubank.id, 'opening_balance', '2026-09-01', '1000', null, ''],
    [card.id, 'opening_balance', '2026-12-01', '-338.67', null, ''],
    [nubank.id, 'expense', '2026-10-15', '-250', groceries, 'Feira'],
    [nubank.id, 'income', '2026-11-05', '5000', salary, 'Salário'],
    [nubank.id, 'expense', '2026-11-05', '-400', groceries, 'Mercado Bom'],
    [nubank.id, 'expense', '2026-11-20', '-300', transport, 'Oficina'],
    [nubank.id, 'income', '2026-12-04', '6000', salary, 'Salário'],
    [nubank.id, 'expense', '2026-12-01', '-300', groceries, 'Mercado Bom'],
    [nubank.id, 'expense', '2026-12-06', '-120', transport, 'Posto'],
    [nubank.id, 'expense', '2026-12-07', '-60', null, 'Presente'],
    [nubank.id, 'expense', '2026-12-07', '-20', leisure, 'Cinema'],
    [nubank.id, 'expense', '2026-12-10', '-999', groceries, 'Futuro'],
  ] as const) {
    await api.transactions.create({
      accountId,
      kind,
      date,
      amount: brl(amount),
      categoryId,
      description,
    });
  }
  await api.transfers.create({
    fromAccountId: nubank.id,
    toAccountId: wallet.id,
    date: '2026-12-06',
    amount: brl('200'),
  });
  // Its expenses still happened.
  await api.categories.update(leisure, { archived: true });
}

describe('OverviewPage', () => {
  it('leads to Contas while there are no accounts', async () => {
    const { router, user } = await renderApp('/');

    expect(await screen.findByText('Nenhuma conta ainda')).toBeDefined();
    await user.click(screen.getByRole('link', { name: 'Ir para Contas' }));

    expect(router.state.location.pathname).toBe('/settings/accounts');
  });

  it('opens on what was spent this month up to today', async () => {
    await renderApp('/', { seed });

    expect(await figuresOf('Gasto em dezembro')).toEqual({
      Entradas: 'R$ 6.000,00',
      Gastos: 'R$ 500,00',
      Sobra: 'R$ 5.500,00',
      'Taxa de poupança': '91,66%',
    });
    // Against November's first seven days, not all of it.
    const change = screen.getByText(/em relação a novembro até o dia 7/);
    expect(textOf(change)).toBe('+100,00+25,00%em relação a novembro até o dia 7');
    expect(screen.getByRole('img').getAttribute('aria-label')?.replaceAll(/\s/g, ' ')).toBe(
      'Gastos por dia. O maior foi R$ 300,00, em terça-feira, 1 de dezembro de 2026.',
    );
  });

  it('shows a bar’s amount when pointed at', async () => {
    await renderApp('/', { seed });
    const chart = await screen.findByRole('img');

    const sunday = chart.children[5];
    if (!sunday) throw new Error('The chart has no sixth day');
    fireEvent.pointerEnter(sunday);
    expect(textOf(chart)).toBe('domingo, 6 de dezembro de 2026R$ 120,00');

    fireEvent.pointerLeave(chart);
    expect(textOf(chart)).toBe('');
  });

  it('changes the period, keeping it in the address', async () => {
    const { router, user } = await renderApp('/', { seed });
    await figuresOf('Gasto em dezembro');

    await user.click(screen.getByRole('button', { name: 'Mês passado' }));
    expect(router.state.location.search).toBe('?period=last-month');
    expect(await figuresOf('Gasto em novembro')).toMatchObject({
      Entradas: 'R$ 5.000,00',
      Gastos: 'R$ 700,00',
    });
    expect(screen.getByText('em relação a outubro')).toBeDefined();
    expect(await rowsOf('Para onde foi')).toEqual([
      'Mercado57,14%R$ 400,00',
      'Transporte42,85%R$ 300,00',
    ]);

    await user.click(screen.getByRole('button', { name: 'Últimos 3 meses' }));
    expect(router.state.location.search).toBe('?period=3m');
    expect(await figuresOf('Gasto · últimos 3 meses')).toMatchObject({ Gastos: 'R$ 1.450,00' });
    // The three months before start before the first transaction, so nothing is compared.
    expect(screen.queryByText(/em relação/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'O que mudou' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Este mês' }));
    expect(router.state.location.search).toBe('');
    expect(await figuresOf('Gasto em dezembro')).toMatchObject({ Gastos: 'R$ 500,00' });
  });

  it('shows any days the person picks, once they make sense', async () => {
    const { router, user } = await renderApp('/', { seed });
    await figuresOf('Gasto em dezembro');

    await user.click(screen.getByRole('button', { name: 'Escolher datas' }));
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-30' } });
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-01' } });
    expect(screen.getByRole('button', { name: 'Aplicar' })).toHaveProperty('disabled', true);

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-10-20' } });
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-25' } });
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(router.state.location.search).toBe('?from=2026-10-20&to=2026-11-25');
    expect(screen.queryByRole('dialog', { name: 'Escolher datas' })).toBeNull();
    const heading = await screen.findByRole('heading', { name: /^Gasto · 20 de out/ });
    expect(textOf(heading)).toBe('Gasto · 20 de out. – 25 de nov. de 2026');
  });

  it('closes the dates with Escape', async () => {
    const { user } = await renderApp('/', { seed });
    const button = await screen.findByRole('button', { name: 'Escolher datas' });

    await user.click(button);
    expect(screen.getByRole('dialog', { name: 'Escolher datas' })).toBeDefined();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog', { name: 'Escolher datas' })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('compares categories with the period before, over longer periods', async () => {
    await renderApp('/?from=2026-11-01&to=2026-12-07', { seed });

    // The 37 days before go back to 25 September.
    expect(await rowsOf('O que mudou')).toEqual([
      'MercadoR$ 250,00 → R$ 700,00+450,00',
      'TransporteR$ 0,00 → R$ 420,00+420,00',
      'LazerR$ 0,00 → R$ 20,00+20,00',
    ]);
  });

  it('opens on this month when the address has no valid period', async () => {
    await renderApp('/?from=2026-12-31&to=2026-12-01&period=century', { seed });

    expect(await figuresOf('Gasto em dezembro')).toMatchObject({ Gastos: 'R$ 500,00' });
  });

  it('offers to try again when the figures cannot be loaded', async () => {
    const reports = failing('/reports/daily-cash-flow');
    const { user } = await renderApp('/', { seed, send: reports.send });

    expect(await screen.findAllByText('Algo deu errado. Tente de novo.')).toHaveLength(2);
    // The other sections do not depend on it.
    expect(await rowsOf('Para onde foi')).toHaveLength(4);

    reports.recover();
    const [retry] = screen.getAllByRole('button', { name: 'Tentar de novo' });
    if (!retry) throw new Error('There is no retry button');
    await user.click(retry);

    expect(await figuresOf('Gasto em dezembro')).toMatchObject({ Gastos: 'R$ 500,00' });
  });
});

describe('OverviewPage, where it went', () => {
  it('lists categories most first, archived ones too, then what has none', async () => {
    await renderApp('/', { seed });

    expect(await rowsOf('Para onde foi')).toEqual([
      'Mercado60,00%R$ 300,00',
      'Transporte24,00%R$ 120,00',
      'Lazer4,00%R$ 20,00',
      'Sem categoria12,00%R$ 60,00',
    ]);
  });

  it('opens a category’s transactions in the period', async () => {
    const { api, router, user } = await renderApp('/', { seed });
    const groceries = (await api.categories.list()).find((item) => item.name === 'Mercado');
    const section = await region('Para onde foi');

    await user.click(await within(section).findByRole('link', { name: /^Mercado/ }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe(
      `?category=${groceries?.id}&from=2026-12-01&to=2026-12-07`,
    );
  });

  it('opens the expenses that have no category', async () => {
    const { router, user } = await renderApp('/', { seed });
    const section = within(await region('Para onde foi'));

    await user.click(await section.findByRole('link', { name: /^Sem categoria/ }));

    expect(router.state.location.search).toBe(
      '?category=none&kind=expense&from=2026-12-01&to=2026-12-07',
    );
  });

  it('folds the smaller categories into one row that opens', async () => {
    const { user } = await renderApp('/', {
      seed: async (api) => {
        const { id } = await api.accounts.create({ name: 'Nubank', type: 'checking' });
        for (let size = 1; size <= 8; size++) {
          const category = await api.categories.create({ name: `C${size}`, kind: 'expense' });
          await api.transactions.create({
            accountId: id,
            kind: 'expense',
            date: '2026-12-02',
            amount: brl(`-${size}`),
            categoryId: category.id,
          });
        }
      },
    });

    const rows = await rowsOf('Para onde foi');
    expect(rows).toHaveLength(7);
    expect(rows.at(-1)).toBe('Outras 2 categorias8,33%R$ 3,00');

    await user.click(screen.getByRole('button', { name: /^Outras 2 categorias/ }));
    expect((await rowsOf('Para onde foi')).slice(-2)).toEqual(['C25,55%R$ 2,00', 'C12,77%R$ 1,00']);
  });

  it('says so when nothing was spent', async () => {
    await renderApp('/?from=2026-09-01&to=2026-09-30', { seed });

    expect(await within(await region('Para onde foi')).findByText(/Nenhum gasto/)).toBeDefined();
    expect(screen.getByRole('img', { name: 'Nenhum gasto no período.' })).toBeDefined();
  });
});

describe('OverviewPage, recent activity', () => {
  it('lists the latest income and expenses by day, without transfers', async () => {
    await renderApp('/', { seed });
    const section = await region('Atividade recente');

    expect(await rowsOf('Atividade recente')).toEqual([
      'CinemaLazer-R$ 20,00',
      'PresenteSem categoria-R$ 60,00',
      'PostoTransporte-R$ 120,00',
      'SalárioSalário+R$ 6.000,00',
      'Mercado BomMercado-R$ 300,00',
      'OficinaTransporte-R$ 300,00',
      'Mercado BomMercado-R$ 400,00',
      'SalárioSalário+R$ 5.000,00',
      'FeiraMercado-R$ 250,00',
    ]);
    expect(within(section).getAllByRole('heading', { level: 3 }).map(textOf)).toEqual([
      'Hoje',
      'Ontem',
      'sex 4 dez',
      'ter 1 dez',
      'sex 20 nov',
      'qui 5 nov',
      'qui 15 out',
    ]);
  });
});

describe('OverviewPage, accounts', () => {
  it('adds up every account as of today, and lists them by name', async () => {
    await renderApp('/', { seed });
    const section = await region('Contas');

    expect(await rowsOf('Contas')).toEqual([
      'CartãoCartão de crédito-R$ 338,67',
      'CarteiraDinheiroR$ 200,00',
      'NubankConta correnteR$ 10.350,00',
    ]);
    expect(within(section).getByText(/10\.211,33/)).toBeDefined();
  });

  it('counts archived accounts, listing those that still hold money', async () => {
    await renderApp('/', {
      seed: async (api) => {
        await seed(api);
        await api.accounts.create({ name: 'Antiga', type: 'savings' });
        for (const account of await api.accounts.list()) {
          if (account.name === 'Antiga' || account.name === 'Carteira') {
            await api.accounts.update(account.id, { archived: true });
          }
        }
      },
    });

    expect(await rowsOf('Contas')).toEqual([
      'CartãoCartão de crédito-R$ 338,67',
      'NubankConta correnteR$ 10.350,00',
      'CarteiraDinheiro · arquivadaR$ 200,00',
    ]);
    expect(within(await region('Contas')).getByText(/10\.211,33/)).toBeDefined();
  });

  it('opens the transactions of an account', async () => {
    const { api, router, user } = await renderApp('/', { seed });
    const nubank = (await api.accounts.list()).find((item) => item.name === 'Nubank');

    await user.click(await screen.findByRole('link', { name: /^Nubank/ }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe(`?account=${nubank?.id}&period=all`);
  });

  it('offers to try again when the balances cannot be loaded', async () => {
    const balances = failing('/balances');
    const { user } = await renderApp('/', { seed, send: balances.send });
    const section = within(await region('Contas'));

    expect(await section.findByText('Algo deu errado. Tente de novo.')).toBeDefined();
    balances.recover();
    await user.click(section.getByRole('button', { name: 'Tentar de novo' }));

    expect(await rowsOf('Contas')).toHaveLength(3);
  });
});

describe('OverviewPage, last months', () => {
  it('compares six months, newest first, this one up to today', async () => {
    await renderApp('/', { seed });
    const section = await region('Últimos 6 meses');
    await within(section).findByRole('table');

    const [header, ...rows] = [...section.querySelectorAll('tr')].map((row) => ({
      cells: [...row.children].map(textOf).filter(Boolean),
      bars: [...row.querySelectorAll<HTMLElement>('[style]')].map((bar) => bar.style.width),
    }));
    expect(header?.cells).toEqual(['Mês', 'Entradas', 'Gastos', 'Sobra']);
    expect(rows.slice(0, 6)).toEqual([
      { cells: ['dez', 'R$ 6.000,00', 'R$ 500,00', 'R$ 5.500,00'], bars: [] },
      // Both bars share one scale: the largest amount of all is the longest bar.
      { cells: [], bars: ['100%', '8.33%'] },
      { cells: ['nov', 'R$ 5.000,00', 'R$ 700,00', 'R$ 4.300,00'], bars: [] },
      { cells: [], bars: ['83.33%', '11.66%'] },
      { cells: ['out', 'R$ 0,00', 'R$ 250,00', '-R$ 250,00'], bars: [] },
      { cells: [], bars: ['0%', '4.16%'] },
    ]);
    expect(rows).toHaveLength(12);
  });
});
