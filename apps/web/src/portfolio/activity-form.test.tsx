import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 30, 12));
});
afterEach(() => vi.useRealTimers());

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** Two accounts, with 100 shares in the second and 2 bonds in the first. */
async function seed(api: Api) {
  const alfa = await api.accounts.create({ name: 'Alfa', type: 'investment' });
  const beta = await api.accounts.create({ name: 'Beta', type: 'investment' });
  await api.accounts.create({ name: 'Banco', type: 'checking' });
  const share = await api.assets.create({ code: 'XSAN3', name: 'Saneamento', class: 'stock' });
  const cdb = await api.assets.create({ code: 'CDB27', name: 'CDB 2027', class: 'fixed_income' });
  const opening = { type: 'opening', date: '2026-01-02' } as const;
  await api.activities.create({
    ...opening,
    accountId: beta.id,
    assetId: share.id,
    quantity: '100',
    amount: brl('1000'),
  });
  await api.activities.create({
    ...opening,
    accountId: alfa.id,
    assetId: cdb.id,
    quantity: '3',
    amount: brl('3000'),
  });
  return { alfa, beta, share, cdb };
}

async function openPortfolio(seedWith: (api: Api) => Promise<unknown> = seed) {
  const app = await renderApp('/portfolio', { seed: seedWith });
  const openForm = async () => {
    await app.user.click(await screen.findByRole('button', { name: 'Nova movimentação' }));
    const form = within(await screen.findByRole('dialog', { name: 'Nova movimentação' }));
    await form.findByRole('button', { name: 'Lançar' });
    return form;
  };
  const openMenu = async (code: string, item: string) => {
    await app.user.click(await screen.findByRole('button', { name: `Ações de ${code}` }));
    await app.user.click(screen.getByRole('button', { name: item }));
  };
  return { ...app, openForm, openMenu };
}

const latest = async (api: Api) => (await api.activities.list())[0];

describe('ActivityForm', () => {
  it('buys a new asset, with its fees', async () => {
    const { api, user, openForm } = await openPortfolio();
    const form = await openForm();

    await user.selectOptions(form.getByLabelText('Ativo'), 'Novo ativo…');
    await user.type(form.getByLabelText('Código'), 'xlgl11');
    await user.selectOptions(form.getByLabelText('Classe'), 'FIIs');
    await user.type(form.getByLabelText('Nome'), 'FII Galpões');
    await user.selectOptions(form.getByLabelText('Conta'), 'Beta');
    fireEvent.change(form.getByLabelText('Data'), { target: { value: '2026-12-01' } });
    await user.type(form.getByLabelText('Quantidade'), '10');
    await user.type(form.getByLabelText('Valor total (R$)'), '1.012,00');
    expect(form.getByText(/^R\$.101,20 cada$/)).toBeDefined();
    await user.type(form.getByLabelText('Taxas (R$)'), '4,90');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(
      await screen.findByRole('row', { name: /XLGL11.*FII Galpões.*10.*cotas/ }),
    ).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await latest(api)).toMatchObject({
      type: 'buy',
      date: '2026-12-01',
      quantity: '10',
      amount: brl('1012.00'),
      fees: brl('4.90'),
    });
  });

  it('checks the fields before sending anything', async () => {
    const { api, user, openForm } = await openPortfolio();
    const form = await openForm();

    await user.selectOptions(form.getByLabelText('Ativo'), 'Novo ativo…');
    await user.type(form.getByLabelText('Quantidade'), 'dez');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(form.getByText('Digite um código.')).toBeDefined();
    expect(form.getByText('Digite um nome.')).toBeDefined();
    expect(form.getByText('Digite uma quantidade, como 100 ou 0,5.')).toBeDefined();
    expect(form.getByText('Digite um valor, como 42,50.')).toBeDefined();
    expect(await api.assets.list()).toHaveLength(2);
  });

  it('keeps an asset it created when the activity is refused', async () => {
    const { api, user, openForm } = await openPortfolio();
    const form = await openForm();

    await user.selectOptions(form.getByLabelText('Ativo'), 'Novo ativo…');
    await user.type(form.getByLabelText('Código'), 'XSAN3');
    await user.type(form.getByLabelText('Nome'), 'Outra');
    await user.type(form.getByLabelText('Quantidade'), '1');
    await user.type(form.getByLabelText('Valor total (R$)'), '10');
    await user.click(form.getByRole('button', { name: 'Lançar' }));
    expect(await form.findByText('Já existe um ativo com esse código.')).toBeDefined();

    // Archived meanwhile, so the asset is created and the purchase is refused.
    for (const { id, type } of await api.accounts.list()) {
      if (type === 'investment') await api.accounts.update(id, { archived: true });
    }
    await user.clear(form.getByLabelText('Código'));
    await user.type(form.getByLabelText('Código'), 'XNEW3');
    await user.click(form.getByRole('button', { name: 'Lançar' }));
    await form.findByRole('alert');
    await waitFor(() =>
      expect(form.getByLabelText<HTMLSelectElement>('Ativo').selectedOptions[0]?.text).toBe(
        'XNEW3 · Outra',
      ),
    );
    expect(form.queryByLabelText('Código')).toBeNull();
  });

  it('sells from the menu of a position, never more than there is', async () => {
    const { api, user, openMenu } = await openPortfolio();
    await openMenu('XSAN3', 'Vender ou resgatar');
    const form = within(await screen.findByRole('dialog', { name: 'Nova movimentação' }));

    // The account that holds it.
    const account = await form.findByLabelText<HTMLSelectElement>('Conta');
    expect(account.selectedOptions[0]?.text).toBe('Beta');
    await user.type(form.getByLabelText('Quantidade'), '101');
    await user.type(form.getByLabelText('Valor total (R$)'), '1500');
    await user.click(form.getByRole('button', { name: 'Lançar' }));
    expect(await form.findByText('Isso venderia mais do que você tinha nesse dia.')).toBeDefined();

    await user.clear(form.getByLabelText('Quantidade'));
    await user.type(form.getByLabelText('Quantidade'), '100');
    await user.click(form.getByRole('button', { name: 'Lançar' }));
    await waitFor(() => expect(screen.queryByRole('row', { name: /XSAN3/ })).toBeNull());
    expect(await latest(api)).toMatchObject({ type: 'sell', quantity: '100' });
  });

  it('adds income without a quantity', async () => {
    const { api, user, openMenu } = await openPortfolio();
    await openMenu('XSAN3', 'Registrar provento');
    const form = within(await screen.findByRole('dialog', { name: 'Nova movimentação' }));

    await user.click(await form.findByLabelText('JCP'));
    expect(form.queryByLabelText('Quantidade')).toBeNull();
    await user.type(form.getByLabelText('Valor recebido (R$)'), '61,18');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    await waitFor(async () =>
      expect(await latest(api)).toMatchObject({
        type: 'jcp',
        quantity: null,
        amount: brl('61.18'),
      }),
    );
  });
});

describe('PriceForm', () => {
  it('updates the price of a share', async () => {
    const { user, openMenu } = await openPortfolio();
    await openMenu('XSAN3', 'Atualizar preço');
    const form = within(await screen.findByRole('dialog', { name: 'Atualizar XSAN3' }));

    await user.clear(form.getByLabelText('Preço (R$)'));
    await user.type(form.getByLabelText('Preço (R$)'), '12,34');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(
      await screen.findByRole('row', { name: /XSAN3.*R\$.12,34.*R\$.1\.234,00/ }),
    ).toBeDefined();
  });

  it('takes the whole value of fixed income, as banks show it', async () => {
    const { user, openMenu } = await openPortfolio();
    await openMenu('CDB27', 'Atualizar preço');
    const form = within(await screen.findByRole('dialog', { name: 'Atualizar CDB27' }));

    const value = form.getByLabelText<HTMLInputElement>('Valor da posição (R$)');
    expect(value.value).toBe('3.000,00');
    await user.clear(value);
    // Not a multiple of the 3 bonds.
    await user.type(value, '3.100,01');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(
      await screen.findByRole('row', { name: /CDB27.*R\$.3\.100,01.*\+R\$.100,01/ }),
    ).toBeDefined();
  });
});
