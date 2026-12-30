import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const BILL = '/transactions/bill';
const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** An element's text, with the no-break spaces Intl uses made plain ones. */
const textOf = (element: Element) => element.textContent?.replaceAll(/\s/g, ' ') ?? '';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 21, 12));
});
afterEach(() => vi.useRealTimers());

let checkingId: string;
let cardId: string;

/** A card that closes on the 3rd, with a bill to pay, an open one, and a sofa in 4 parts. */
async function seed(api: Api) {
  checkingId = (await api.accounts.create({ name: 'Conta corrente', type: 'checking' })).id;
  cardId = (
    await api.accounts.create({
      name: 'Cartão Fictício',
      type: 'credit_card',
      card: {
        closingDay: 3,
        dueDay: 12,
        limit: brl('5000'),
        payFromAccountId: checkingId,
      },
    })
  ).id;
  for (const [date, amount, description] of [
    ['2026-11-04', '-400', 'Sofá - Parcela 1/4'],
    ['2026-11-20', '-100', 'Mercado'],
    ['2026-12-04', '-400', 'Sofá - Parcela 2/4'],
    ['2026-12-08', '-90', 'Farmácia'],
    ['2026-12-09', '30', 'Estorno'],
  ] as const) {
    await api.transactions.create({
      accountId: cardId,
      kind: amount.startsWith('-') ? 'expense' : 'income',
      date,
      amount: brl(amount),
      description,
    });
  }
}

const bill = async () => within(await screen.findByRole('region', { name: 'Fatura do cartão' }));
const described = () =>
  screen
    .getAllByRole('button', { name: /^Ações de / })
    .map((button) => button.getAttribute('aria-label')?.slice('Ações de '.length));

describe('BillPage', () => {
  it('opens from the transactions on the open bill', async () => {
    const { router, user } = await renderApp('/transactions', { seed });

    await user.click(await screen.findByRole('link', { name: 'Fatura do cartão' }));

    expect(router.state.location.pathname).toBe(BILL);
    const page = await bill();
    expect(page.getByRole('heading', { name: 'Fatura de janeiro de 2027' })).toBeDefined();
    expect(page.getByText('Aberta')).toBeDefined();
    expect(page.getByText('Melhor dia de compra: 3')).toBeDefined();
    const text = textOf(screen.getByRole('region', { name: 'Fatura do cartão' }));
    expect(text).toContain('R$ 460,00');
    expect(text).toContain('compras de 3 de dez. a 2 de jan. · fecha 3 de jan. · vence 12 de jan.');
    // 500 of the last bill, 460 of this one and 800 of the sofa are taken from the limit.
    expect(text).toContain('Limite disponível R$ 3.240,00 de R$ 5.000,00');
    await screen.findByRole('table');
    expect(described()).toEqual(['Estorno', 'Farmácia', 'Sofá - Parcela 2/4']);
    expect(textOf(screen.getByText('estornos'))).toBe('estornos R$ 30,00');
  });

  it('goes to other bills, where installments wait before they arrive', async () => {
    const { user } = await renderApp(BILL, { seed });
    const page = await bill();

    await user.click(page.getByRole('button', { name: 'Próxima fatura' }));

    expect(page.getByRole('heading', { name: 'Fatura de fevereiro de 2027' })).toBeDefined();
    expect(page.getByText('Futura')).toBeDefined();
    const expected = await screen.findByRole('list', { name: 'Parcelas previstas' });
    expect(within(expected).getAllByRole('listitem').map(textOf)).toEqual([
      'SofáParcela 3/4previstaSem categoria-R$ 400,00',
    ]);
    expect(screen.getByText('1 parcela')).toBeDefined();
    await user.click(page.getByRole('button', { name: 'Próxima fatura' }));
    expect(page.getByRole('button', { name: 'Próxima fatura' })).toHaveProperty('disabled', true);
  });

  it('pays what is left with a transfer from the account that pays it', async () => {
    const { api, user } = await renderApp(BILL, { seed });
    const page = await bill();
    await user.click(page.getByRole('button', { name: 'Fatura anterior' }));
    expect(page.getByText('Vencida')).toBeDefined();

    await user.click(page.getByRole('button', { name: 'Pagar fatura' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Novo lançamento' }));
    expect(panel.getByLabelText<HTMLInputElement>('Valor (R$)').value).toBe('500,00');
    expect(panel.getByLabelText<HTMLSelectElement>('Da conta').value).toBe(checkingId);
    expect(panel.getByLabelText<HTMLSelectElement>('Para a conta').value).toBe(cardId);
    await user.click(panel.getByRole('button', { name: 'Lançar' }));

    expect(await page.findByText('Paga')).toBeDefined();
    expect(page.getByText(/^Paga em 21 de dez/)).toBeDefined();
    expect(page.queryByRole('button', { name: 'Pagar fatura' })).toBeNull();
    // The payment is not one of the bill's purchases, nor spending.
    const [payment] = (await api.transactions.list({ kind: 'transfer' })).items;
    expect(payment?.description).toBe('Pagamento da fatura');
  });

  it('says what is left of a bill paid in part', async () => {
    const { user } = await renderApp(BILL, {
      seed: async (api) => {
        await seed(api);
        await api.transfers.create({
          fromAccountId: checkingId,
          toAccountId: cardId,
          date: '2026-12-10',
          amount: brl('350'),
          description: '',
        });
      },
    });
    const page = await bill();
    await user.click(page.getByRole('button', { name: 'Fatura anterior' }));

    expect(textOf(page.getByText(/^Falta pagar/))).toBe('Falta pagar R$ 150,00');
  });

  it('asks for the days of a card that has none, and then shows its bills', async () => {
    const { api, user } = await renderApp(BILL, {
      seed: async (api) => {
        await api.accounts.create({ name: 'Conta corrente', type: 'checking' });
        await api.accounts.create({ name: 'Cartão Novo', type: 'credit_card' });
      },
    });

    expect(await screen.findByText('Quando fecha Cartão Novo?')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Informar os dias' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Editar conta' }));
    await user.type(dialog.getByLabelText('Dia de fechamento'), '32');
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    expect(dialog.getAllByText('Digite um dia de 1 a 31.')).toHaveLength(2);

    await user.clear(dialog.getByLabelText('Dia de fechamento'));
    await user.type(dialog.getByLabelText('Dia de fechamento'), '28');
    await user.type(dialog.getByLabelText('Dia de vencimento'), '5');
    await user.type(dialog.getByLabelText('Limite (R$)'), '1.500,00');
    await user.selectOptions(dialog.getByLabelText('Fatura paga pela'), 'Conta corrente');
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));

    expect((await bill()).getByText('Aberta')).toBeDefined();
    expect(screen.getByText('Nenhuma compra nesta fatura.')).toBeDefined();
    const card = (await api.accounts.list()).find(({ type }) => type === 'credit_card');
    expect(card?.card).toMatchObject({ closingDay: 28, dueDay: 5, limit: brl('1500.00') });
  });

  it('switches between cards', async () => {
    const { user } = await renderApp(BILL, {
      seed: async (api) => {
        await seed(api);
        await api.accounts.create({ name: 'Outro cartão', type: 'credit_card' });
      },
    });
    await bill();

    await user.click(screen.getByRole('radio', { name: 'Outro cartão' }));

    expect(await screen.findByText('Quando fecha Outro cartão?')).toBeDefined();
  });

  it('says how to start without a card, and is not linked to', async () => {
    const { router, user } = await renderApp('/transactions', {
      seed: async (api) => {
        await api.accounts.create({ name: 'Conta corrente', type: 'checking' });
      },
    });
    await screen.findByRole('link', { name: 'Importar' });
    expect(screen.queryByRole('link', { name: 'Fatura do cartão' })).toBeNull();

    await router.navigate(BILL);
    await user.click(await screen.findByRole('link', { name: 'Ir para Contas' }));
    expect(router.state.location.pathname).toBe('/settings/accounts');
  });
});

describe('a credit card’s form', () => {
  it('leaves the days out when they are blank, and takes them away when cleared', async () => {
    const { api, user } = await renderApp('/settings/accounts', { seed });

    await user.click(await screen.findByRole('button', { name: 'Editar Cartão Fictício' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByLabelText<HTMLInputElement>('Limite (R$)').value).toBe('5.000,00');
    for (const label of ['Dia de fechamento', 'Dia de vencimento', 'Limite (R$)']) {
      await user.clear(dialog.getByLabelText(label));
    }
    await user.selectOptions(dialog.getByLabelText('Fatura paga pela'), '');
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await api.accounts.list()).find(({ id }) => id === cardId)?.card).toBeNull();
  });
});
