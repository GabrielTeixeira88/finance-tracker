import { openTestApp } from '@finance-tracker/server/test-support';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const withNubank = (api: Api) => api.accounts.create({ name: 'Nubank', type: 'checking' });

function accountDialog() {
  return within(screen.getByRole('dialog'));
}

describe('AccountsPage', () => {
  it('is reachable from the settings', async () => {
    const { router, user } = await renderApp('/settings');

    await user.click(screen.getByRole('link', { name: 'Contas' }));

    expect(router.state.location.pathname).toBe('/settings/accounts');
    expect(await screen.findByRole('heading', { level: 1, name: 'Contas' })).toBeDefined();
  });

  it('starts empty and creates the first account', async () => {
    const { api, user } = await renderApp('/settings/accounts');
    expect(await screen.findByText('Nenhuma conta ainda')).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Nova conta' }));
    await user.type(accountDialog().getByLabelText('Nome'), '  Nubank ');
    await user.selectOptions(accountDialog().getByLabelText('Tipo'), 'Cartão de crédito');
    await user.click(accountDialog().getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('button', { name: 'Editar Nubank' })).toBeDefined();
    expect(screen.getByText('Cartão de crédito')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await api.accounts.list()).toMatchObject([{ name: 'Nubank', type: 'credit_card' }]);
  });

  it('lists accounts in alphabetical order, accents included', async () => {
    await renderApp('/settings/accounts', {
      seed: async (api) => {
        await api.accounts.create({ name: 'Carteira', type: 'cash' });
        await api.accounts.create({ name: 'Cartão Nubank', type: 'credit_card' });
      },
    });

    const edit = await screen.findAllByRole('button', { name: /^Editar / });
    expect(edit.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Editar Cartão Nubank',
      'Editar Carteira',
    ]);
  });

  it('asks for a name before sending anything', async () => {
    const { api, user } = await renderApp('/settings/accounts');

    await user.click(await screen.findByRole('button', { name: 'Nova conta' }));
    await user.type(accountDialog().getByLabelText('Nome'), '   ');
    await user.click(accountDialog().getByRole('button', { name: 'Criar conta' }));

    expect(accountDialog().getByText('Informe um nome.')).toBeDefined();
    expect(accountDialog().getByLabelText('Nome').getAttribute('aria-invalid')).toBe('true');
    expect(await api.accounts.list()).toEqual([]);
  });

  it('explains when the name is already taken', async () => {
    const { user } = await renderApp('/settings/accounts', { seed: withNubank });

    await user.click(await screen.findByRole('button', { name: 'Nova conta' }));
    await user.type(accountDialog().getByLabelText('Nome'), 'nubank');
    await user.click(accountDialog().getByRole('button', { name: 'Criar conta' }));

    expect(await accountDialog().findByText('Já existe uma conta com esse nome.')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('renames an account and changes its type', async () => {
    const { user } = await renderApp('/settings/accounts', { seed: withNubank });

    await user.click(await screen.findByRole('button', { name: 'Editar Nubank' }));
    const name = accountDialog().getByLabelText('Nome');
    await user.clear(name);
    await user.type(name, 'Nubank Conta');
    await user.selectOptions(accountDialog().getByLabelText('Tipo'), 'Poupança');
    await user.click(accountDialog().getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('button', { name: 'Editar Nubank Conta' })).toBeDefined();
    expect(screen.getByText('Poupança')).toBeDefined();
  });

  it('closes the form without saving on Cancel', async () => {
    const { api, user } = await renderApp('/settings/accounts');

    await user.click(await screen.findByRole('button', { name: 'Nova conta' }));
    await user.type(accountDialog().getByLabelText('Nome'), 'Nubank');
    await user.click(accountDialog().getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await api.accounts.list()).toEqual([]);
  });

  it('archives an account and restores it', async () => {
    const { user } = await renderApp('/settings/accounts', { seed: withNubank });

    await user.click(await screen.findByRole('button', { name: 'Arquivar Nubank' }));

    await user.click(await screen.findByRole('button', { name: 'Arquivadas (1)' }));
    const archived = screen.getByRole('region', { name: 'Arquivadas' });
    expect(within(archived).getByRole('button', { name: 'Editar Nubank' })).toBeDefined();
    expect(screen.getByText('Nenhuma conta ativa.')).toBeDefined();

    await user.click(within(archived).getByRole('button', { name: 'Reativar Nubank' }));

    expect(await screen.findByRole('button', { name: 'Arquivar Nubank' })).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Arquivadas' })).toBeNull();
  });

  it('offers to try again when the server cannot be reached', async () => {
    await renderApp('/settings/accounts', {
      send: () => Promise.reject(new TypeError('Failed to fetch')),
    });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Não foi possível falar com o servidor.');
    expect(within(alert).getByRole('button', { name: 'Tentar de novo' })).toBeDefined();
  });
});

describe('AccountsPage, balances', () => {
  // A balance counts transactions up to today, so today is fixed.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 12));
  });
  afterEach(() => vi.useRealTimers());

  const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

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
      [card.id, 'opening_balance', '2026-12-01', '-350'],
    ] as const) {
      await api.transactions.create({ accountId, kind, date, amount: brl(amount) });
    }
  }

  /** The row of the account called `name`. */
  async function row(name: string) {
    const edit = await screen.findByRole('button', { name: `Editar ${name}` });
    const item = edit.closest('li');
    if (!item) throw new Error(`No row for ${name}`);
    return within(item);
  }

  it('shows each account’s balance as of today', async () => {
    await renderApp('/settings/accounts', { seed: seedBalances });

    expect(await (await row('Nubank')).findByText('R$ 1.457,50')).toBeDefined();
    expect((await row('Cartão')).getByText('-R$ 350,00')).toBeDefined();
    expect((await row('Carteira')).getByText('R$ 0,00')).toBeDefined();
  });

  it('shows the balance of an archived account too', async () => {
    const { user } = await renderApp('/settings/accounts', {
      seed: async (api) => {
        await seedBalances(api);
        const [card] = (await api.accounts.list()).filter((item) => item.name === 'Cartão');
        await api.accounts.update(card?.id ?? '', { archived: true });
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Arquivadas (1)' }));
    expect(await (await row('Cartão')).findByText('-R$ 350,00')).toBeDefined();
  });

  it('shows a new account’s balance right away', async () => {
    const { user } = await renderApp('/settings/accounts', { seed: seedBalances });
    await (await row('Nubank')).findByText('R$ 1.457,50');

    await user.click(screen.getByRole('button', { name: 'Nova conta' }));
    await user.type(accountDialog().getByLabelText('Nome'), 'Poupança');
    await user.click(accountDialog().getByRole('button', { name: 'Criar conta' }));

    expect(await (await row('Poupança')).findByText('R$ 0,00')).toBeDefined();
  });

  it('still lists the accounts when their balances cannot be loaded', async () => {
    const server = openTestApp();
    let balancesFail = true;
    const { user } = await renderApp('/settings/accounts', {
      seed: seedBalances,
      send: (path, init) =>
        balancesFail && path.includes('/balances')
          ? Promise.resolve(new Response(null, { status: 500 }))
          : Promise.resolve(server.request(path, init)),
    });

    expect(await screen.findByText('Algo deu errado. Tente de novo.')).toBeDefined();
    expect((await row('Nubank')).queryByText(/R\$/)).toBeNull();

    balancesFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await (await row('Nubank')).findByText('R$ 1.457,50')).toBeDefined();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});

describe('AccountsPage, opening balance', () => {
  // The opening balance is dated today unless changed, so today is fixed.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 12));
  });
  afterEach(() => vi.useRealTimers());

  async function fillNewAccount(name: string, amount: string) {
    const app = await renderApp('/settings/accounts');
    await app.user.click(await screen.findByRole('button', { name: 'Nova conta' }));
    await app.user.type(accountDialog().getByLabelText('Nome'), name);
    if (amount) await app.user.type(accountDialog().getByLabelText('Valor (R$)'), amount);
    return app;
  }

  const create = () => accountDialog().getByRole('button', { name: 'Criar conta' });

  it('creates an account with its opening balance, dated today', async () => {
    const { api, user } = await fillNewAccount('Nubank', '1.500,00');
    expect(accountDialog().getByLabelText<HTMLInputElement>('Data').value).toBe('2026-12-07');

    await user.click(create());

    const edit = await screen.findByRole('button', { name: 'Editar Nubank' });
    expect(await within(edit.closest('li') as HTMLElement).findByText('R$ 1.500,00')).toBeDefined();
    expect((await api.transactions.list()).items).toMatchObject([
      { kind: 'opening_balance', date: '2026-12-07', amount: { amount: '1500.00' } },
    ]);
  });

  it('takes a negative opening balance, such as a card bill, on another day', async () => {
    const { api, user } = await fillNewAccount('Cartão', '-1.338,67');
    await user.selectOptions(accountDialog().getByLabelText('Tipo'), 'Cartão de crédito');
    fireEvent.change(accountDialog().getByLabelText('Data'), { target: { value: '2026-11-30' } });

    await user.click(create());

    expect(await screen.findByText('-R$ 1.338,67')).toBeDefined();
    expect((await api.transactions.list()).items).toMatchObject([
      { kind: 'opening_balance', date: '2026-11-30', amount: { amount: '-1338.67' } },
    ]);
  });

  it.each([
    ['left blank', ''],
    ['zero', '0'],
  ])('creates the account alone when the opening balance is %s', async (_, amount) => {
    const { api, user } = await fillNewAccount('Nubank', amount);

    await user.click(create());

    expect(await screen.findByRole('button', { name: 'Editar Nubank' })).toBeDefined();
    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('checks the amount before sending anything', async () => {
    const { api, user } = await fillNewAccount('Nubank', 'mil reais');

    await user.click(create());

    expect(accountDialog().getByText('Digite um valor, como 1.500,00 ou -350,00.')).toBeDefined();
    expect(accountDialog().getByLabelText('Valor (R$)').getAttribute('aria-invalid')).toBe('true');
    expect(await api.accounts.list()).toEqual([]);
  });

  it('is only offered for a new account', async () => {
    const { user } = await renderApp('/settings/accounts', { seed: withNubank });

    await user.click(await screen.findByRole('button', { name: 'Editar Nubank' }));

    expect(accountDialog().queryByLabelText('Valor (R$)')).toBeNull();
    expect(accountDialog().queryByText('Saldo inicial (opcional)')).toBeNull();
  });
});
