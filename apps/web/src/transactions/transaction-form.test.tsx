import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { localToday } from '../i18n/format-day.ts';
import { renderApp } from '../test-support.tsx';

/** A Nubank account, with one category of each kind. */
async function seedBasics(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  await api.categories.create({ name: 'Mercado', kind: 'expense' });
  await api.categories.create({ name: 'Salário', kind: 'income' });
  return nubank;
}

async function openForm(seed: (api: Api) => Promise<unknown> = seedBasics) {
  const app = await renderApp('/transactions', { seed });
  await app.user.click(await screen.findByRole('button', { name: 'Nova transação' }));
  const form = within(await screen.findByRole('dialog'));
  // Wait for the accounts and categories the form offers.
  await form.findByRole('button', { name: 'Lançar' });
  return { ...app, form };
}

const options = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('TransactionForm', () => {
  it('adds an expense, typed without a sign, as a negative amount', async () => {
    const { api, form, user } = await openForm();

    expect(form.getByLabelText<HTMLInputElement>('Data').value).toBe(localToday());
    await user.type(form.getByLabelText('Valor (R$)'), '1.042,50');
    fireEvent.change(form.getByLabelText('Data'), { target: { value: '2026-12-05' } });
    await user.selectOptions(form.getByLabelText('Categoria'), 'Mercado');
    await user.type(form.getByLabelText('Descrição'), ' Feira do mês ');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(await screen.findByText('Feira do mês')).toBeDefined();
    // getByText reads the no-break space Intl puts after R$ as a plain one.
    expect(screen.getByText('-R$ 1.042,50')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    const { items } = await api.transactions.list();
    expect(items).toMatchObject([
      {
        kind: 'expense',
        date: '2026-12-05',
        amount: { amount: '-1042.50', currency: 'BRL' },
        description: 'Feira do mês',
      },
    ]);
  });

  it('adds income, offering only income categories', async () => {
    const { api, form, user } = await openForm();

    expect(options(form.getByLabelText('Categoria'))).toEqual(['Sem categoria', 'Mercado']);
    await user.click(form.getByRole('radio', { name: 'Receita' }));
    expect(options(form.getByLabelText('Categoria'))).toEqual(['Sem categoria', 'Salário']);
    await user.selectOptions(form.getByLabelText('Categoria'), 'Salário');
    await user.type(form.getByLabelText('Valor (R$)'), '5000');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(await screen.findByText('+R$ 5.000,00')).toBeDefined();
    expect((await api.transactions.list()).items).toMatchObject([
      { kind: 'income', amount: { amount: '5000.00' } },
    ]);
  });

  it('clears the category when switching to the other kind', async () => {
    const { form, user } = await openForm();

    await user.selectOptions(form.getByLabelText('Categoria'), 'Mercado');
    await user.click(form.getByRole('radio', { name: 'Receita' }));
    await user.click(form.getByRole('radio', { name: 'Despesa' }));

    expect(form.getByLabelText<HTMLSelectElement>('Categoria').value).toBe('');
  });

  it('checks the amount before sending anything', async () => {
    const { api, form, user } = await openForm();
    const amount = form.getByLabelText('Valor (R$)');

    await user.click(form.getByRole('button', { name: 'Lançar' }));
    expect(form.getByText('Digite um valor, como 42,50.')).toBeDefined();
    expect(amount.getAttribute('aria-invalid')).toBe('true');

    await user.type(amount, '-5');
    await user.click(form.getByRole('button', { name: 'Lançar' }));
    expect(form.getByText('Digite um valor maior que zero.')).toBeDefined();

    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('shows a refusal from the server next to the field it concerns', async () => {
    const { api, form, user } = await openForm();
    const [nubank] = await api.accounts.list();
    // Archived in another tab while this form was open.
    await api.accounts.update(nubank?.id ?? '', { archived: true });

    await user.type(form.getByLabelText('Valor (R$)'), '10');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(
      await form.findByText('Essa conta está arquivada. Reative-a para lançar transações nela.'),
    ).toBeDefined();
    expect(form.getByLabelText('Conta').getAttribute('aria-invalid')).toBe('true');
  });

  it('asks for an account first when there is none', async () => {
    const { router, user } = await renderApp('/transactions');

    await user.click(await screen.findByRole('button', { name: 'Nova transação' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(await dialog.findByRole('link', { name: 'Ir para Contas' }));

    expect(router.state.location.pathname).toBe('/accounts');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
