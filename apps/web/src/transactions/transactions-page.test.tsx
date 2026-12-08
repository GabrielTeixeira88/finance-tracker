import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });
// Intl separates the currency symbol from the number with a no-break space.
const nbsp = ' ';

/** A Nubank account with a few transactions over three days. */
async function seedHistory(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const groceries = await api.categories.create({ name: 'Mercado', kind: 'expense' });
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
  await add({ kind: 'income', date: '2026-12-07', amount: brl('5000'), categoryId: salary.id });
}

/** Each row's text, one line per row, in the order shown. */
function rows() {
  return within(screen.getByRole('main'))
    .getAllByRole('listitem')
    .map((row) => row.textContent);
}

describe('TransactionsPage', () => {
  it('is reachable from the menu', async () => {
    const { router, user } = await renderApp();

    await user.click(screen.getByRole('link', { name: 'Transações' }));

    expect(router.state.location.pathname).toBe('/transactions');
    expect(await screen.findByRole('heading', { level: 1, name: 'Transações' })).toBeDefined();
  });

  it('says when there are no transactions yet', async () => {
    await renderApp('/transactions');

    expect(await screen.findByText('Nenhuma transação ainda')).toBeDefined();
  });

  it('lists transactions under each day, newest first', async () => {
    await renderApp('/transactions', { seed: seedHistory });

    const days = await screen.findAllByRole('heading', { level: 2 });
    expect(days.map((day) => day.textContent)).toEqual([
      'segunda-feira, 7 de dezembro de 2026',
      'sábado, 5 de dezembro de 2026',
      'terça-feira, 1 de dezembro de 2026',
    ]);
    expect(rows()).toEqual([
      // No description: the category names it.
      `SalárioNubank+R$${nbsp}5.000,00`,
      `PadariaMercado · Nubank-R$${nbsp}42,50`,
      `Saldo inicialNubankR$${nbsp}1.500,00`,
    ]);
  });

  it('shows both legs of a transfer, with a plus on the money arriving', async () => {
    await renderApp('/transactions', {
      seed: async (api) => {
        const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
        const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
        await api.transfers.create({
          fromAccountId: nubank.id,
          toAccountId: wallet.id,
          date: '2026-12-07',
          amount: brl('200'),
          description: 'Saque',
        });
      },
    });

    // findByText reads the no-break space as a plain one.
    expect(await screen.findByText('+R$ 200,00')).toBeDefined();
    expect(rows()).toEqual([
      `SaqueTransferência · Carteira+R$${nbsp}200,00`,
      `SaqueTransferência · Nubank-R$${nbsp}200,00`,
    ]);
    // A transfer changes only as a whole, so its legs don't open on their own.
    expect(within(screen.getByRole('main')).queryByRole('button', { name: /^Saque/ })).toBeNull();
  });

  it('loads older transactions a page at a time', async () => {
    const { user } = await renderApp('/transactions', {
      seed: async (api) => {
        const { id } = await api.accounts.create({ name: 'Nubank', type: 'checking' });
        for (let day = 1; day <= 51; day++) {
          const date = `2026-${day <= 31 ? '10' : '11'}-${String(((day - 1) % 31) + 1).padStart(2, '0')}`;
          await api.transactions.create({
            accountId: id,
            kind: 'expense',
            date,
            amount: brl('-1'),
            description: `Compra ${day}`,
          });
        }
      },
    });

    expect(await screen.findAllByText(/^Compra /)).toHaveLength(50);
    await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

    expect(await screen.findByText('Compra 1')).toBeDefined();
    expect(screen.getAllByText(/^Compra /)).toHaveLength(51);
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
