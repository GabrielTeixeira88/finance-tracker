import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

async function seed(api: Api) {
  const { id: accountId } = await api.accounts.create({ name: 'Alfa', type: 'investment' });
  const share = await api.assets.create({ code: 'XSAN3', name: 'Saneamento', class: 'stock' });
  const cdb = await api.assets.create({ code: 'CDB27', name: 'CDB 2027', class: 'fixed_income' });
  const add = api.activities.create;
  await add({
    accountId,
    assetId: share.id,
    type: 'buy',
    date: '2026-03-02',
    quantity: '100',
    amount: brl('1000'),
    fees: brl('5'),
  });
  await add({
    accountId,
    assetId: cdb.id,
    type: 'buy',
    date: '2026-04-01',
    quantity: '1',
    amount: brl('2000'),
  });
  await add({
    accountId,
    assetId: share.id,
    type: 'sell',
    date: '2026-05-04',
    quantity: '40',
    amount: brl('480'),
  });
  await add({ accountId, type: 'fee', date: '2026-06-01', amount: brl('9.90') });
}

const cells = (row: HTMLElement) =>
  [...row.children].map((cell) => cell.textContent?.replaceAll('\u00a0', ' ')).slice(1, 7);

describe('ActivitiesPage', () => {
  it('lists every activity, newest first, reached from Movimentações', async () => {
    const { user } = await renderApp('/transactions', { seed });
    await user.click(await screen.findByRole('link', { name: 'Investimentos' }));

    await screen.findByRole('row', { name: /Taxa/ });
    const [, ...rows] = screen.getAllByRole('row');
    expect(rows.map(cells)).toEqual([
      ['1 de jun. de 2026', 'Taxa', '–', '–', '-R$ 9,90', 'Alfa'],
      ['4 de mai. de 2026', 'Venda', '40', 'R$ 12,00', 'R$ 480,00', 'Alfa'],
      ['1 de abr. de 2026', 'Aplicação', '1', 'R$ 2.000,00', 'R$ 2.000,00', 'Alfa'],
      ['2 de mar. de 2026', 'Compra', '100', 'R$ 10,00', 'R$ 1.005,00', 'Alfa'],
    ]);
  });

  it('finds them by asset and by type', async () => {
    const { user } = await renderApp('/transactions/investments', { seed });
    const search = await screen.findByLabelText('Buscar ativo, tipo ou conta');

    await user.type(search, 'xsan3');
    expect(screen.getByText('2 movimentações')).toBeDefined();
    await user.clear(search);
    await user.type(search, 'aplicacao');
    expect(screen.getByRole('row', { name: /CDB27/ })).toBeDefined();
    expect(screen.getByText('1 movimentação')).toBeDefined();
  });

  it('corrects an activity', async () => {
    const { api, user } = await renderApp('/transactions/investments', { seed });
    await user.click(
      within(await screen.findByRole('row', { name: /Venda/ })).getByRole('button', {
        name: 'XSAN3',
      }),
    );
    const form = within(await screen.findByRole('dialog', { name: 'Editar movimentação' }));

    const quantity = await form.findByLabelText<HTMLInputElement>('Quantidade');
    expect(quantity.value).toBe('40');
    await user.clear(quantity);
    await user.type(quantity, '50');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('row', { name: /Venda 50 R\$.9,60/ })).toBeDefined();
    expect(await api.activities.list()).toHaveLength(4);
  });

  it('refuses to delete a purchase that was sold from, and deletes the others', async () => {
    const { user } = await renderApp('/transactions/investments', { seed });
    const remove = async (row: RegExp) => {
      const button = within(await screen.findByRole('row', { name: row })).getByRole('button', {
        name: /^Ações/,
      });
      await user.click(button);
      await user.click(screen.getByRole('button', { name: 'Excluir' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Excluir movimentação' }));
      await user.click(dialog.getByRole('button', { name: 'Excluir' }));
      return dialog;
    };

    const dialog = await remove(/Compra/);
    expect((await dialog.findByRole('alert')).textContent).toBe(
      'Isso venderia mais do que você tinha nesse dia.',
    );
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
    await remove(/Taxa/);
    await waitFor(() => expect(screen.queryByRole('row', { name: /Taxa/ })).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
