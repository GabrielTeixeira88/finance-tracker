import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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

/** Two accounts, with transactions of every kind this month and expenses before it. */
async function seedAccounts(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
  const groceries = await api.categories.create({ name: 'Mercado', kind: 'expense' });
  const transport = await api.categories.create({ name: 'Transporte', kind: 'expense' });
  const salary = await api.categories.create({ name: 'Salário', kind: 'income' });
  for (const [account, kind, date, amount, category, description] of [
    [nubank, 'expense', '2025-06-10', '-80', null, 'Presente'],
    [nubank, 'expense', '2026-11-15', '-35', null, 'Farmácia'],
    [nubank, 'opening_balance', '2026-12-01', '1500', null, ''],
    [nubank, 'expense', '2026-12-05', '-42.50', groceries, 'Pão da padaria'],
    [wallet, 'expense', '2026-12-06', '-23.90', transport, 'Uber'],
    [nubank, 'income', '2026-12-07', '5000', salary, ''],
  ] as const) {
    await api.transactions.create({
      accountId: account.id,
      kind,
      date,
      amount: brl(amount),
      categoryId: category?.id ?? null,
      description,
    });
  }
}

const DECEMBER = ['Salário', 'Uber', 'Pão da padaria', 'Saldo inicial'];

/** What each listed transaction is called, in the order shown. */
function listed() {
  return within(screen.getByRole('main'))
    .queryAllByRole('button', { name: /^Ações de / })
    .map((button) => button.getAttribute('aria-label')?.replace('Ações de ', ''));
}

async function openList(path = '/transactions', seed = seedAccounts) {
  const app = await renderApp(path, { seed });
  await chip('Conta', true);
  const accountId = async (name: string) =>
    (await app.api.accounts.list()).find((account) => account.name === name)?.id;
  /** Opens a chip and presses one of its options. */
  const choose = async (label: string, option: string) => {
    await app.user.click(chip(label));
    await app.user.click(panel().getByRole('button', { name: option }));
  };
  return { ...app, accountId, choose };
}

function chip(label: string): HTMLElement;
function chip(label: string, wait: true): Promise<HTMLElement>;
function chip(label: string, wait?: true) {
  // A chip’s name goes on with what was chosen. The rows’ buttons say whose category it is.
  const name = new RegExp(`^${label}(?! de )`);
  return wait ? screen.findByRole('button', { name }) : screen.getByRole('button', { name });
}
/** What a chip shows as chosen. */
const chosen = (label: string) => chip(label).textContent?.slice(label.length);
const panel = () => within(screen.getByRole('dialog'));
const options = () =>
  panel()
    .getAllByRole('button')
    .map((option) => option.textContent);

describe('ListToolbar', () => {
  it('shows one account and keeps the choice in the address', async () => {
    const { accountId, choose, router } = await openList();
    expect(listed()).toEqual(DECEMBER);

    await choose('Conta', 'Carteira');

    await waitFor(() => expect(listed()).toEqual(['Uber']));
    expect(chosen('Conta')).toBe('Carteira');
    expect(router.state.location.search).toBe(`?account=${await accountId('Carteira')}`);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(chip('Conta'));
  });

  it('opens with the filters in the address, as from a bookmark', async () => {
    await openList('/transactions?kind=income');

    expect(listed()).toEqual(['Salário']);
    expect(chosen('Tipo')).toBe('Receitas');
  });

  it('combines filters', async () => {
    const { choose } = await openList();

    await choose('Conta', 'Nubank');
    await choose('Tipo', 'Despesas');

    await waitFor(() => expect(listed()).toEqual(['Pão da padaria']));
  });

  it('offers only the categories of the chosen kind, and lets go of another’s', async () => {
    const { choose, router, user } = await openList();

    await user.click(chip('Categoria'));
    expect(options()).toEqual(['Sem categoria', 'Mercado', 'Transporte', 'Salário']);
    await user.click(panel().getByRole('button', { name: 'Mercado' }));
    await waitFor(() => expect(listed()).toEqual(['Pão da padaria']));

    await choose('Tipo', 'Receitas');
    await waitFor(() => expect(listed()).toEqual(['Salário']));
    expect(chosen('Categoria')).toBe('');
    expect(router.state.location.search).toBe('?kind=income');
    await user.click(chip('Categoria'));
    expect(options()).toEqual(['Sem categoria', 'Salário']);
    await user.keyboard('{Escape}');

    // Opening balances and transfers have no category.
    await choose('Tipo', 'Saldos iniciais');
    expect(chip('Categoria')).toHaveProperty('disabled', true);
    await waitFor(() => expect(listed()).toEqual(['Saldo inicial']));
  });

  it('stops filtering by one thing alone', async () => {
    const { choose } = await openList('/transactions?kind=income');

    await choose('Tipo', 'Todos os tipos');

    await waitFor(() => expect(listed()).toEqual(DECEMBER));
  });

  it('marks archived accounts, which old transactions still use', async () => {
    const { choose } = await openList('/transactions', async (api) => {
      await seedAccounts(api);
      const wallet = (await api.accounts.list()).find((item) => item.name === 'Carteira');
      await api.accounts.update(wallet?.id ?? '', { archived: true });
    });

    await choose('Conta', 'Carteira (arquivada)');

    await waitFor(() => expect(listed()).toEqual(['Uber']));
  });

  it('searches descriptions while typing, without a history entry for each letter', async () => {
    const { router, user } = await openList();

    await user.type(screen.getByRole('searchbox'), 'PAO');

    await waitFor(() => expect(listed()).toEqual(['Pão da padaria']));
    expect(router.state.location.search).toBe('?q=PAO');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('empties the search box along with the filters', async () => {
    const { user } = await openList('/transactions?q=uber');
    const search = screen.getByRole<HTMLInputElement>('searchbox');
    expect(search.value).toBe('uber');

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    await waitFor(() => expect(listed()).toEqual(DECEMBER));
    expect(search.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull();
  });

  it('filters by amount, whatever its sign', async () => {
    const { router, user } = await openList();
    await user.click(chip('Valor'));

    await user.type(panel().getByLabelText('Mínimo (R$)'), '30');
    await user.type(panel().getByLabelText('Máximo (R$)'), '20');
    await user.click(panel().getByRole('button', { name: 'Aplicar' }));
    expect(panel().getByRole('alert').textContent).toBe('O mínimo é maior que o máximo.');

    await user.clear(panel().getByLabelText('Máximo (R$)'));
    await user.type(panel().getByLabelText('Máximo (R$)'), '1.500,00');
    await user.click(panel().getByRole('button', { name: 'Aplicar' }));

    await waitFor(() => expect(listed()).toEqual(['Pão da padaria', 'Saldo inicial']));
    expect(chosen('Valor')).toBe('30,00 a 1.500,00');
    expect(router.state.location.search).toBe('?min=30.00&max=1500.00');
  });

  it('goes back to the previous filters with the browser’s back button', async () => {
    const { choose, router } = await openList();

    await choose('Conta', 'Carteira');
    await waitFor(() => expect(listed()).toEqual(['Uber']));
    await router.navigate(-1);

    await waitFor(() => expect(listed()).toEqual(DECEMBER));
    expect(chosen('Conta')).toBe('');
  });

  it('says when nothing matches, and looks at every month', async () => {
    const { user } = await openList('/transactions?q=presente');
    expect(screen.getByText('Nenhum lançamento com esses filtros.')).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Procurar em todo o período' }));

    await waitFor(() => expect(listed()).toEqual(['Presente']));
    expect(chosen('Data')).toBe('Todo o período');
  });
});

describe('ListToolbar, days', () => {
  const month = () => screen.queryByRole('heading', { level: 2 })?.textContent;
  const step = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

  it('goes from month to month, from the first one to this one', async () => {
    const { router, user } = await openList();
    expect(month()).toBe('dezembro de 2026');
    expect(step('Próximo mês').disabled).toBe(true);

    await user.click(step('Mês anterior'));

    await waitFor(() => expect(listed()).toEqual(['Farmácia']));
    expect(month()).toBe('novembro de 2026');
    expect(router.state.location.search).toBe('?month=2026-11');

    await user.click(step('Próximo mês'));
    await waitFor(() => expect(listed()).toEqual(DECEMBER));
    expect(router.state.location.search).toBe('');

    await router.navigate('/transactions?month=2025-06');
    await waitFor(() => expect(listed()).toEqual(['Presente']));
    expect(step('Mês anterior').disabled).toBe(true);
  });

  it('reaches later months that already have a transaction', async () => {
    const { user } = await openList('/transactions', async (api) => {
      await seedAccounts(api);
      const [nubank] = await api.accounts.list();
      await api.transactions.create({
        accountId: nubank?.id ?? '',
        kind: 'expense',
        date: '2027-01-10',
        amount: brl('-100'),
        description: 'Parcela',
      });
    });

    await user.click(step('Próximo mês'));

    await waitFor(() => expect(listed()).toEqual(['Parcela']));
    expect(step('Próximo mês').disabled).toBe(true);
  });

  it('says when a month has none', async () => {
    const { user } = await openList('/transactions?month=2026-10');

    expect(screen.getByText('Nenhum lançamento neste mês.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull();
    await user.click(step('Próximo mês'));
    await waitFor(() => expect(listed()).toEqual(['Farmácia']));
  });

  it('keeps the other filters when the month changes, and the month when they are cleared', async () => {
    const { router, user } = await openList('/transactions?kind=expense');

    await user.click(step('Mês anterior'));
    await waitFor(() => expect(listed()).toEqual(['Farmácia']));
    expect(router.state.location.search).toBe('?kind=expense&month=2026-11');
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(router.state.location.search).toBe('?month=2026-11');
  });

  it('shows this year or any two days in place of a month', async () => {
    const { choose, router, user } = await openList();

    await choose('Data', 'Este ano');
    await waitFor(() => expect(listed()).toEqual([...DECEMBER, 'Farmácia']));
    expect(month()).toBeUndefined();
    expect(router.state.location.search).toBe('?from=2026-01-01&to=2026-12-31');

    await user.click(chip('Data'));
    fireEvent.change(panel().getByLabelText('De'), { target: { value: '2026-11-01' } });
    fireEvent.change(panel().getByLabelText('Até'), { target: { value: '2026-12-05' } });
    await user.click(panel().getByRole('button', { name: 'Aplicar' }));

    await waitFor(() => expect(listed()).toEqual(['Pão da padaria', 'Saldo inicial', 'Farmácia']));
    expect(router.state.location.search).toBe('?from=2026-11-01&to=2026-12-05');
  });
});
