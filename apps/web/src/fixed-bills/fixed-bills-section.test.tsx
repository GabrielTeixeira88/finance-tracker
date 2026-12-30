import { screen, waitFor, within } from '@testing-library/react';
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

const section = async () =>
  within(await screen.findByRole('region', { name: 'Contas fixas e assinaturas' }));
const rows = async () => (await (await section()).findAllByRole('listitem')).map(textOf);

let accountId: string;
let homeId: string;

/** Rent, paid this month for more than expected, energy still to pay, and a tax due in March. */
async function seed(api: Api) {
  accountId = (await api.accounts.create({ name: 'Nubank', type: 'checking' })).id;
  homeId = (await api.categories.create({ name: 'Moradia', kind: 'expense' })).id;
  const bill = { accountId, paymentMethod: 'boleto' as const };
  await api.fixedBills.create({
    ...bill,
    description: 'Aluguel',
    amount: brl('1950'),
    day: 8,
    categoryId: homeId,
  });
  await api.fixedBills.create({
    ...bill,
    description: 'Energia',
    amount: brl('180'),
    day: 31,
    paymentMethod: 'direct_debit',
  });
  await api.fixedBills.create({
    ...bill,
    description: 'IPTU',
    amount: brl('900'),
    day: 10,
    yearlyMonth: 3,
  });
  await api.transactions.create({
    accountId,
    kind: 'expense',
    date: '2026-12-09',
    amount: brl('-2000'),
    description: 'ALUGUEL APTO 12',
  });
}

describe('the fixed bills on the budget page', () => {
  it('show what was paid, what is expected, and the bills of other months', async () => {
    await renderApp('/budget', { seed });

    expect(await rows()).toEqual([
      'AluguelBoleto · todo dia 8pago 9 de dez.R$ 2.000,00',
      'EnergiaDébito automático · todo dia 31previsto 31 de dez.R$ 180,00',
      'IPTUBoleto · todo ano, 10 de marçoR$ 900,00',
    ]);
    // Only the bills of this month, at what was paid for those already paid.
    expect(textOf((await section()).getByText(/no mês$/))).toBe('R$ 2.180,00 no mês');
  });

  it('follow the month on screen', async () => {
    const { user } = await renderApp('/budget', { seed });
    await rows();

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));

    await waitFor(async () =>
      expect((await rows())[0]).toBe('AluguelBoleto · todo dia 8previsto 8 de nov.R$ 1.950,00'),
    );
  });

  it('can be added, every year too', async () => {
    const { api, user } = await renderApp('/budget', { seed });
    await rows();

    await user.click((await section()).getByRole('button', { name: 'Nova' }));
    const panel = within(await screen.findByRole('dialog'));
    await user.type(panel.getByLabelText('Descrição, como aparece no extrato'), 'Seguro do carro');
    await user.type(panel.getByLabelText('Valor esperado (R$)'), '1.250,90');
    await user.type(panel.getByLabelText('Todo dia'), '22');
    await user.selectOptions(panel.getByLabelText('Categoria'), 'Moradia');
    await user.click(panel.getByRole('radio', { name: 'Cartão' }));
    await user.click(panel.getByRole('radio', { name: 'Todo ano' }));
    await user.selectOptions(panel.getByLabelText('Mês'), 'dezembro');
    await user.click(panel.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await rows()).toContain(
      'Seguro do carroCartão · todo ano, 22 de dezembroprevisto 22 de dez.R$ 1.250,90',
    );
    const [bill] = (await api.fixedBills.list('2026-12')).filter(({ day }) => day === 22);
    expect(bill).toMatchObject({
      description: 'Seguro do carro',
      amount: brl('1250.90'),
      yearlyMonth: 12,
      accountId,
      categoryId: homeId,
      paymentMethod: 'card',
    });
  });

  it('ask again for what is missing or impossible', async () => {
    const { api, user } = await renderApp('/budget', { seed });
    await rows();

    await user.click((await section()).getByRole('button', { name: 'Nova' }));
    const panel = within(await screen.findByRole('dialog'));
    await user.type(panel.getByLabelText('Todo dia'), '32');
    await user.click(panel.getByRole('button', { name: 'Criar' }));

    expect(panel.getByText('Dê uma descrição para reconhecer o pagamento.')).toBeTruthy();
    expect(panel.getByText('Digite um valor maior que zero, como 120,00.')).toBeTruthy();
    expect(panel.getByText('Digite um dia de 1 a 31.')).toBeTruthy();
    expect(await api.fixedBills.list('2026-12')).toHaveLength(3);
  });

  it('can be edited', async () => {
    const { user } = await renderApp('/budget', { seed });
    await rows();

    await user.click((await section()).getByRole('button', { name: /^Energia/ }));
    const panel = within(await screen.findByRole('dialog', { name: 'Editar conta fixa' }));
    const amount = panel.getByLabelText<HTMLInputElement>('Valor esperado (R$)');
    expect(amount.value).toBe('180,00');
    await user.clear(amount);
    await user.type(amount, '210');
    await user.click(panel.getByRole('button', { name: 'Salvar' }));

    await waitFor(async () => expect((await rows())[1]).toContain('R$ 210,00'));
  });

  it('can be deleted, after asking, and what was paid stays', async () => {
    const { api, user } = await renderApp('/budget', { seed });
    await rows();

    await user.click((await section()).getByRole('button', { name: /^Aluguel/ }));
    const panel = within(await screen.findByRole('dialog'));
    await user.click(panel.getByRole('button', { name: 'Excluir' }));
    expect(await api.fixedBills.list('2026-12')).toHaveLength(3);
    await user.click(panel.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await rows()).map((row) => row.slice(0, 4))).toEqual(['Ener', 'IPTU']);
    expect((await api.transactions.list({})).items).toHaveLength(1);
  });

  it('cannot be added before there is an account', async () => {
    await renderApp('/budget');

    expect(await rows()).toEqual([
      'Nenhuma conta fixa. Cadastre aluguel, energia, assinaturas e o que mais se repete.',
    ]);
    expect((await section()).queryByRole('button', { name: 'Nova' })).toBeNull();
  });
});
