import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** Two accounts, with transactions of every kind. */
async function seedTwoAccounts(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
  const groceries = await api.categories.create({ name: 'Mercado', kind: 'expense' });
  const transport = await api.categories.create({ name: 'Transporte', kind: 'expense' });
  const salary = await api.categories.create({ name: 'Salário', kind: 'income' });
  for (const transaction of [
    { accountId: nubank.id, kind: 'opening_balance', date: '2026-12-01', amount: brl('1500') },
    {
      accountId: nubank.id,
      kind: 'expense',
      date: '2026-12-05',
      amount: brl('-42.50'),
      categoryId: groceries.id,
      description: 'Padaria',
    },
    {
      accountId: wallet.id,
      kind: 'expense',
      date: '2026-12-06',
      amount: brl('-23.90'),
      categoryId: transport.id,
      description: 'Uber',
    },
    {
      accountId: nubank.id,
      kind: 'income',
      date: '2026-12-07',
      amount: brl('5000'),
      categoryId: salary.id,
    },
  ] as const) {
    await api.transactions.create(transaction);
  }
}

/** Each listed transaction's first line, in the order shown. */
const TITLES = ['Salário', 'Uber', 'Padaria', 'Saldo inicial'];
function listed(titles = TITLES) {
  return within(screen.getByRole('main'))
    .queryAllByRole('listitem')
    .map((row) => titles.find((title) => row.textContent?.startsWith(title)));
}

async function openList(path = '/transactions') {
  const app = await renderApp(path, { seed: seedTwoAccounts });
  await screen.findByLabelText('Conta');
  const accountId = async (name: string) =>
    (await app.api.accounts.list()).find((account) => account.name === name)?.id;
  return { ...app, accountId };
}

const value = (label: string) => screen.getByLabelText<HTMLSelectElement>(label).value;
const options = (label: string) =>
  within(screen.getByLabelText(label))
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('TransactionFilters', () => {
  it('shows one account and keeps the choice in the address', async () => {
    const { accountId, router, user } = await openList();
    expect(listed()).toEqual(TITLES);

    await user.selectOptions(screen.getByLabelText('Conta'), 'Carteira');

    await waitFor(() => expect(listed()).toEqual(['Uber']));
    expect(router.state.location.search).toBe(`?account=${await accountId('Carteira')}`);
  });

  it('opens with the filters in the address, as from a bookmark', async () => {
    await openList('/transactions?kind=income');

    await waitFor(() => expect(listed()).toEqual(['Salário']));
    expect(value('Tipo')).toBe('income');
  });

  it('combines filters', async () => {
    const { user } = await openList();

    await user.selectOptions(screen.getByLabelText('Conta'), 'Nubank');
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Despesas');

    await waitFor(() => expect(listed()).toEqual(['Padaria']));
  });

  it('offers only the categories of the chosen kind', async () => {
    const { user } = await openList();
    expect(options('Categoria')).toEqual([
      'Todas as categorias',
      'Mercado',
      'Transporte',
      'Salário',
    ]);

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Receitas');
    expect(options('Categoria')).toEqual(['Todas as categorias', 'Salário']);

    // Opening balances and transfers have no category.
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Saldos iniciais');
    expect(screen.getByLabelText('Categoria')).toHaveProperty('disabled', true);
    await waitFor(() => expect(listed()).toEqual(['Saldo inicial']));
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Transferências');
    expect(screen.getByLabelText('Categoria')).toHaveProperty('disabled', true);
  });

  it('lets go of the category when switching to another kind', async () => {
    const { router, user } = await openList();

    await user.selectOptions(screen.getByLabelText('Categoria'), 'Mercado');
    await waitFor(() => expect(listed()).toEqual(['Padaria']));
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Receitas');

    await waitFor(() => expect(listed()).toEqual(['Salário']));
    expect(value('Categoria')).toBe('');
    expect(router.state.location.search).toBe('?kind=income');
  });

  it('says when nothing matches, and clears the filters', async () => {
    const { router, user } = await openList();

    await user.selectOptions(screen.getByLabelText('Conta'), 'Carteira');
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Receitas');
    expect(await screen.findByText('Nada encontrado')).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    await waitFor(() => expect(listed()).toEqual(TITLES));
    expect(router.state.location.search).toBe('');
    expect(value('Conta')).toBe('');
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull();
  });

  it('goes back to the previous filters with the browser’s back button', async () => {
    const { router, user } = await openList();

    await user.selectOptions(screen.getByLabelText('Conta'), 'Carteira');
    await waitFor(() => expect(listed()).toEqual(['Uber']));
    await router.navigate(-1);

    await waitFor(() => expect(listed()).toEqual(TITLES));
    expect(value('Conta')).toBe('');
  });

  it('ignores filters in the address that match nothing', async () => {
    await openList('/transactions?account=gone&kind=gift');

    expect(listed()).toEqual(TITLES);
    expect(value('Conta')).toBe('');
    expect(value('Tipo')).toBe('');
  });

  it('marks archived accounts and categories, which old transactions still use', async () => {
    const app = await renderApp('/transactions', {
      seed: async (api) => {
        await seedTwoAccounts(api);
        const [wallet] = (await api.accounts.list()).filter((item) => item.name === 'Carteira');
        await api.accounts.update(wallet?.id ?? '', { archived: true });
      },
    });
    await screen.findByLabelText('Conta');

    await app.user.selectOptions(screen.getByLabelText('Conta'), 'Carteira (arquivada)');

    await waitFor(() => expect(listed()).toEqual(['Uber']));
  });

  it('stays out of the way while there is nothing to filter', async () => {
    await renderApp('/transactions');

    expect(await screen.findByText('Nenhuma transação ainda')).toBeDefined();
    expect(screen.queryByLabelText('Conta')).toBeNull();
  });
});

describe('TransactionFilters, period', () => {
  // "This month" and the like count from today, so today is fixed.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 12));
  });
  afterEach(() => vi.useRealTimers());

  /** One expense last year, one last month, and two this month. */
  async function seedMonths(api: Api) {
    const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    for (const [date, amount, description] of [
      ['2025-06-10', '-80', 'Presente'],
      ['2026-11-15', '-35', 'Farmácia'],
      ['2026-12-03', '-12', 'Padaria'],
      ['2026-12-07', '5000', 'Salário'],
    ] as const) {
      const kind = amount.startsWith('-') ? 'expense' : 'income';
      await api.transactions.create({
        accountId: nubank.id,
        kind,
        date,
        amount: brl(amount),
        description,
      });
    }
  }
  const DESCRIPTIONS = ['Salário', 'Padaria', 'Farmácia', 'Presente'];
  const shown = () => listed(DESCRIPTIONS);

  async function openMonths(path = '/transactions') {
    const app = await renderApp(path, { seed: seedMonths });
    await screen.findByLabelText('Período');
    return app;
  }

  it('shows last month, keeping its days in the address', async () => {
    const { router, user } = await openMonths();

    await user.selectOptions(screen.getByLabelText('Período'), 'Mês passado');

    await waitFor(() => expect(shown()).toEqual(['Farmácia']));
    expect(router.state.location.search).toBe('?from=2026-11-01&to=2026-11-30');
  });

  it('shows last year', async () => {
    const { user } = await openMonths();

    await user.selectOptions(screen.getByLabelText('Período'), 'Ano passado');

    await waitFor(() => expect(shown()).toEqual(['Presente']));
  });

  it('recognizes a ready-made period in the address', async () => {
    await openMonths('/transactions?from=2026-12-01&to=2026-12-31');

    await waitFor(() => expect(shown()).toEqual(['Salário', 'Padaria']));
    expect(value('Período')).toBe('this_month');
    expect(screen.queryByLabelText('De')).toBeNull();
  });

  it('shows any other days as a custom period', async () => {
    await openMonths('/transactions?from=2026-11-10');

    await waitFor(() => expect(shown()).toEqual(['Salário', 'Padaria', 'Farmácia']));
    expect(value('Período')).toBe('custom');
    expect(value('De')).toBe('2026-11-10');
    expect(value('Até')).toBe('');
  });

  it('filters by days typed in, without a history entry for each', async () => {
    const { router, user } = await openMonths();

    await user.selectOptions(screen.getByLabelText('Período'), 'Personalizado');
    expect(value('De')).toBe('');
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-01' } });
    await waitFor(() => expect(shown()).toEqual(['Salário', 'Padaria', 'Farmácia']));
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-12-05' } });

    await waitFor(() => expect(shown()).toEqual(['Padaria', 'Farmácia']));
    expect(router.state.location.search).toBe('?from=2026-11-01&to=2026-12-05');
    expect(router.state.historyAction).toBe('REPLACE');
    // Still custom, though no longer empty.
    expect(value('Período')).toBe('custom');
  });

  it('moves the other end along rather than end before it starts', async () => {
    const { router, user } = await openMonths('/transactions?from=2026-12-01&to=2026-12-31');
    // Custom keeps the days of the period chosen before.
    await user.selectOptions(screen.getByLabelText('Período'), 'Personalizado');
    expect(value('De')).toBe('2026-12-01');

    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-20' } });

    await waitFor(() => expect(value('De')).toBe('2026-11-20'));
    expect(router.state.location.search).toBe('?from=2026-11-20&to=2026-11-20');
  });

  it('waits for a whole day while a year is being typed', async () => {
    const { router, user } = await openMonths();
    await user.selectOptions(screen.getByLabelText('Período'), 'Personalizado');

    // Typing a year digit by digit passes through days such as this one.
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '0002-11-01' } });

    expect(value('De')).toBe('0002-11-01');
    expect(router.state.location.search).toBe('');
  });

  it('clears the period, custom included', async () => {
    const { user } = await openMonths();
    await user.selectOptions(screen.getByLabelText('Período'), 'Personalizado');

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(value('Período')).toBe('');
    expect(screen.queryByLabelText('De')).toBeNull();
  });
});
