import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 30, 12));
});
afterEach(() => vi.useRealTimers());

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** A share that went up and paid a dividend, a CDB in another account, and one already sold. */
async function seed(api: Api) {
  const bank = await api.accounts.create({
    name: 'Banco',
    type: 'checking',
    openingBalance: { date: '2026-01-01', amount: brl('10000') },
  });
  const broker = await api.accounts.create({ name: 'Corretora Alfa', type: 'investment' });
  const other = await api.accounts.create({ name: 'Banco Fictício', type: 'investment' });
  for (const [to, amount] of [[broker.id, '3000'] as const, [other.id, '2000'] as const]) {
    await api.transfers.create({
      fromAccountId: bank.id,
      toAccountId: to,
      date: '2026-01-02',
      amount: brl(amount),
    });
  }
  const share = await api.assets.create({
    code: 'XSAN3',
    name: 'Saneamento Serra',
    class: 'stock',
  });
  const cdb = await api.assets.create({ code: 'CDB27', name: 'CDB 2027', class: 'fixed_income' });
  const sold = await api.assets.create({ code: 'XVAR3', name: 'Varejo Pátria', class: 'stock' });
  const add = (
    accountId: string,
    assetId: string,
    type: 'buy' | 'sell',
    date: string,
    quantity: string,
    amount: string,
  ) => api.activities.create({ accountId, assetId, type, date, quantity, amount: brl(amount) });
  await add(broker.id, share.id, 'buy', '2026-02-02', '100', '1000');
  await add(broker.id, sold.id, 'buy', '2026-02-02', '50', '500');
  await add(broker.id, sold.id, 'sell', '2026-06-02', '50', '450');
  await add(other.id, cdb.id, 'buy', '2026-03-02', '2', '2000');
  await api.activities.create({
    accountId: broker.id,
    assetId: share.id,
    type: 'dividend',
    date: '2026-07-01',
    amount: brl('50'),
  });
  await api.assets.savePrice(share.id, '2026-12-29', { price: brl('12.50') });
}

describe('PortfolioPage', () => {
  it('shows each position under its class, with the totals', async () => {
    await renderApp('/portfolio', { seed });

    const share = await screen.findByRole('row', { name: /XSAN3/ });
    // Intl puts a no-break space after R$, which "." stands for.
    expect(share.textContent).toMatch(
      /XSAN3Saneamento Serra.*100ações.*R\$.12,5029 de dez\. de 2026R\$.1\.250,00.*\+R\$.300,00\+30,00%/,
    );
    const groups = screen
      .getAllByRole('rowheader')
      .filter((header) => header.getAttribute('scope') === 'rowgroup')
      .map((header) => header.textContent);
    expect(groups).toEqual(['Ações 1', 'Renda fixa 1', 'Caixa da corretora 1']);
    // 1,250 in shares, 2,000 in the CDB and 2,000 of cash.
    expect(screen.getByText(/^Total/).textContent).toMatch(
      /Total R\$.5\.250,00 · retorno total \+R\$.300,00 · R\$.50,00 em proventos/,
    );
  });

  it('groups by account, and finds an asset by name', async () => {
    const { user } = await renderApp('/portfolio', { seed });

    await user.click(await screen.findByLabelText('Por conta'));
    expect(screen.getByRole('rowheader', { name: 'Corretora Alfa 2' })).toBeDefined();
    expect(screen.getByRole('rowheader', { name: 'Banco Fictício 1' })).toBeDefined();

    await user.type(screen.getByLabelText('Buscar ativo'), 'saneam');
    expect(screen.getByRole('row', { name: /XSAN3/ })).toBeDefined();
    expect(screen.queryByRole('row', { name: /CDB27/ })).toBeNull();
    await user.type(screen.getByLabelText('Buscar ativo'), 'zzz');
    expect(screen.getByText('Nenhum ativo com esse nome.')).toBeDefined();
  });

  it('lists what was sold apart', async () => {
    const { user } = await renderApp('/portfolio', { seed });

    await user.click(await screen.findByLabelText('Encerradas'));
    const row = screen.getByRole('row', { name: /XVAR3/ });
    expect(within(row).getByText(/-R\$.50,00/)).toBeDefined();
    expect(screen.queryByRole('row', { name: /XSAN3/ })).toBeNull();
  });

  it('asks for an investment account first', async () => {
    await renderApp('/portfolio');
    const link = await screen.findByRole('link', { name: 'Criar conta de investimentos' });
    expect(link.getAttribute('href')).toBe('/settings/accounts');
  });

  it('counts the whole value in Contas, and only money in the overview', async () => {
    const { router } = await renderApp('/settings/accounts', { seed });
    const list = await screen.findByText('Corretora Alfa');
    await vi.waitFor(() =>
      expect(list.closest('li')?.textContent).toMatch(/Investimentos.*R\$.3\.250,00/),
    );
    await router.navigate('/');
    const card = await screen.findByRole('region', { name: 'Contas' });
    expect(await within(card).findByText('Banco')).toBeDefined();
    expect(within(card).queryByText('Corretora Alfa')).toBeNull();
  });
});
