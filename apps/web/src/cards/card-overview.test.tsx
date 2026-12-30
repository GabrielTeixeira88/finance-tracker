import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** An element's text, with the no-break spaces Intl uses made plain ones. */
const textOf = (element: Element) => element.textContent?.replaceAll(/\s/g, ' ') ?? '';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 21, 12));
});
afterEach(() => vi.useRealTimers());

/** A card that closes on the 3rd, last month's bill paid, and two purchases in installments. */
async function seed(api: Api) {
  const checking = await api.accounts.create({ name: 'Conta corrente', type: 'checking' });
  const card = await api.accounts.create({
    name: 'Cartão Fictício',
    type: 'credit_card',
    card: { closingDay: 3, dueDay: 12, limit: brl('5000') },
  });
  for (const [date, amount, description] of [
    ['2026-11-04', '-400', 'Sofá - Parcela 1/4'],
    ['2026-12-04', '-400', 'Sofá - Parcela 2/4'],
    ['2026-12-04', '-120', 'Tênis - Parcela 3/3'],
    ['2026-12-08', '-80', 'Farmácia'],
  ] as const) {
    await api.transactions.create({
      accountId: card.id,
      kind: 'expense',
      date,
      amount: brl(amount),
      description,
    });
  }
  await api.transfers.create({
    fromAccountId: checking.id,
    toAccountId: card.id,
    date: '2026-12-10',
    amount: brl('400'),
    description: 'Pagamento da fatura',
  });
}

const region = async (name: string) => screen.findByRole('region', { name });

describe('the credit card on Painel', () => {
  it('shows the open bill, the limit, and what installments already took', async () => {
    const { router, user } = await renderApp('/', { seed });
    const box = await region('Cartão de crédito');
    const text = textOf(box);

    expect(text).toContain('Cartão Fictício');
    expect(text).toContain('R$ 600,00');
    expect(text).toContain('Fatura de janeiro · fecha 3 de jan. · vence 12 de jan.');
    // 600 owed and two more parts of the sofa.
    expect(text).toContain('Disponível R$ 3.600,00 de R$ 5.000,00');
    expect(text).toContain('Fatura de dezembro paga');
    expect(within(box).getAllByRole('listitem').map(textOf)).toEqual([
      'fevR$ 400,00',
      'marR$ 400,00',
      'Sofá4x de R$ 400,002/4faltam 2',
      'Tênis3x de R$ 120,003/3última parcela',
    ]);

    await user.click(within(box).getByRole('link', { name: 'Ver fatura' }));
    expect(router.state.location.pathname).toBe('/transactions/bill');
  });

  it('is left out until a card has its days', async () => {
    await renderApp('/', {
      seed: async (api) => {
        await api.accounts.create({ name: 'Cartão', type: 'credit_card' });
      },
    });

    await screen.findByText('Cartão');
    expect(screen.queryByRole('region', { name: 'Cartão de crédito' })).toBeNull();
  });
});

describe('installments on Orçamento', () => {
  it('add to the months their parts are charged in', async () => {
    await renderApp('/budget', { seed });
    const upcoming = await region('Parcelas já compradas');

    expect(within(upcoming).getAllByRole('listitem').map(textOf)).toEqual([
      'janR$ 400,00',
      'fevR$ 400,00',
    ]);
    expect(textOf(upcoming)).toContain('R$ 800,00');
    expect(within(upcoming).getByText('Sofá 2/4')).toBeDefined();
  });

  it('are left out when there are none', async () => {
    await renderApp('/budget');

    await region('Contas fixas e assinaturas');
    expect(screen.queryByRole('region', { name: 'Parcelas já compradas' })).toBeNull();
  });
});

describe('installments in a list', () => {
  it('show the store, with the part beside it', async () => {
    await renderApp('/transactions', { seed });

    expect(await screen.findByRole('button', { name: 'Sofá' })).toBeDefined();
    expect(screen.getByText('Parcela 2/4')).toBeDefined();
    expect(screen.getByText('Parcela 3/3')).toBeDefined();
  });
});
