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
    expect(screen.queryByText(/R\$/)).toBeNull();

    balancesFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await (await accountLink('Nubank')).findByText('R$ 1.457,50')).toBeDefined();
  });
});
