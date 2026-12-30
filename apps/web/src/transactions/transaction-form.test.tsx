import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { localToday } from '../i18n/format-day.ts';
import { renderApp } from '../test-support.tsx';

// The list opens on this month, so today is fixed.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12));
});
afterEach(() => vi.useRealTimers());

/** A Nubank account, with one category of each kind. */
async function seedBasics(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  await api.categories.create({ name: 'Mercado', kind: 'expense' });
  await api.categories.create({ name: 'Salário', kind: 'income' });
  return nubank;
}

async function openForm(seed: (api: Api) => Promise<unknown> = seedBasics) {
  const app = await renderApp('/transactions', { seed });
  await app.user.click(await screen.findByRole('button', { name: 'Novo lançamento' }));
  const form = within(await screen.findByRole('dialog'));
  // Wait for the accounts and categories the form offers.
  await form.findByRole('button', { name: 'Lançar' });
  return { ...app, form };
}

const value = (field: HTMLElement) => (field as HTMLInputElement | HTMLSelectElement).value;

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

    // Intl puts a no-break space after R$, which "." stands for.
    expect(
      await screen.findByRole('row', { name: /Feira do mês .*Mercado.* -R\$.1\.042,50/ }),
    ).toBeDefined();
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
      await form.findByText('Essa conta está arquivada. Reative-a para lançar nela.'),
    ).toBeDefined();
    expect(form.getByLabelText('Conta').getAttribute('aria-invalid')).toBe('true');
  });

  it('splits an expense into installments', async () => {
    const { api, form, user } = await openForm();

    await user.type(form.getByLabelText('Valor (R$)'), '100');
    await user.click(form.getByLabelText('3×'));
    expect(form.getByText(/^1× de R\$.33,34 \+ 2× de R\$.33,33$/)).toBeDefined();
    await user.click(form.getByLabelText('4×'));
    expect(form.getByText(/^4× de R\$.25,00$/)).toBeDefined();
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    // The parts are known to be of one purchase by its name.
    expect(form.getByLabelText('Descrição').getAttribute('aria-invalid')).toBe('true');
    expect((await api.transactions.list()).items).toEqual([]);
    await user.type(form.getByLabelText('Descrição'), 'Sofá');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(await screen.findByRole('row', { name: /Sofá.* -R\$.25,00/ })).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    const { items } = await api.transactions.list();
    expect(
      items.map(({ date, amount, description }) => [date, amount.amount, description]),
    ).toEqual([
      ['2027-03-07', '-25.00', 'Sofá - Parcela 4/4'],
      ['2027-02-07', '-25.00', 'Sofá - Parcela 3/4'],
      ['2027-01-07', '-25.00', 'Sofá - Parcela 2/4'],
      ['2026-12-07', '-25.00', 'Sofá - Parcela 1/4'],
    ]);
  });

  it('refuses an amount too small to split', async () => {
    const { api, form, user } = await openForm();

    await user.type(form.getByLabelText('Valor (R$)'), '0,05');
    await user.type(form.getByLabelText('Descrição'), 'Bala');
    await user.click(form.getByLabelText('10×'));
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(form.getByText('Valor pequeno demais para 10 parcelas.')).toBeDefined();
    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('offers installments only for a new expense', async () => {
    const { form, user } = await openForm();

    expect(form.getByRole('group', { name: 'Parcelas' })).toBeDefined();
    await user.click(form.getByLabelText('Receita'));
    expect(form.queryByRole('group', { name: 'Parcelas' })).toBeNull();
  });

  it('closes with its X, saving nothing', async () => {
    const { api, form, user } = await openForm();

    await user.type(form.getByLabelText('Valor (R$)'), '10');
    await user.click(form.getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('asks for an account first when there is none', async () => {
    const { router, user } = await renderApp('/transactions');

    await user.click(await screen.findByRole('button', { name: 'Novo lançamento' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(await dialog.findByRole('link', { name: 'Ir para Contas' }));

    expect(router.state.location.pathname).toBe('/settings/accounts');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('TransactionForm, transfers', () => {
  /** Nubank and a wallet, to move money between. */
  async function seedTwoAccounts(api: Api) {
    await seedBasics(api);
    await api.accounts.create({ name: 'Carteira', type: 'cash' });
  }

  it('adds a transfer, as money leaving one account and arriving in another', async () => {
    const { api, form, user } = await openForm(seedTwoAccounts);

    // What was typed stays when switching to a transfer.
    await user.type(form.getByLabelText('Valor (R$)'), '200');
    await user.type(form.getByLabelText('Descrição'), 'Saque');
    await user.click(form.getByRole('radio', { name: 'Transferência' }));
    expect(form.queryByLabelText('Categoria')).toBeNull();
    await user.selectOptions(form.getByLabelText('Da conta'), 'Nubank');
    expect(value(form.getByLabelText('Para a conta'))).toBe(
      form.getByRole<HTMLOptionElement>('option', { name: 'Carteira', selected: true }).value,
    );
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(await screen.findByText('Nubank → Carteira')).toBeDefined();
    expect(screen.getByText('-R$ 200,00')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    const names = new Map((await api.accounts.list()).map((account) => [account.id, account.name]));
    const legs = (await api.transactions.list()).items.map((leg) => ({
      kind: leg.kind,
      account: names.get(leg.accountId),
      amount: leg.amount.amount,
      description: leg.description,
    }));
    expect(legs).toEqual([
      { kind: 'transfer', account: 'Carteira', amount: '200.00', description: 'Saque' },
      { kind: 'transfer', account: 'Nubank', amount: '-200.00', description: 'Saque' },
    ]);
  });

  it('never offers the account it leaves as the one it goes to', async () => {
    const { form, user } = await openForm(seedTwoAccounts);

    await user.click(form.getByRole('radio', { name: 'Transferência' }));
    await user.selectOptions(form.getByLabelText('Da conta'), 'Carteira');

    expect(options(form.getByLabelText('Para a conta'))).toEqual(['Nubank']);
  });

  it('asks for a second account, sending nothing', async () => {
    const { api, form, user } = await openForm();

    await user.click(form.getByRole('radio', { name: 'Transferência' }));
    await user.type(form.getByLabelText('Valor (R$)'), '200');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(form.getByText('Crie outra conta para transferir entre elas.')).toBeDefined();
    expect(form.getByLabelText('Para a conta').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('dialog')).toBeDefined();
    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('shows a refusal from the server below the form, since it may be either account', async () => {
    const { api, form, user } = await openForm(seedTwoAccounts);
    const wallet = (await api.accounts.list()).find((account) => account.name === 'Carteira');
    // Archived in another tab while this form was open.
    await api.accounts.update(wallet?.id ?? '', { archived: true });

    await user.click(form.getByRole('radio', { name: 'Transferência' }));
    await user.type(form.getByLabelText('Valor (R$)'), '200');
    await user.click(form.getByRole('button', { name: 'Lançar' }));

    expect(
      await form.findByText('Essa conta está arquivada. Reative-a para lançar nela.'),
    ).toBeDefined();
    expect(form.getByLabelText('Da conta').getAttribute('aria-invalid')).toBe('false');
    expect(form.getByLabelText('Para a conta').getAttribute('aria-invalid')).toBe('false');
  });
});

describe('TransactionForm, editing', () => {
  /** Nubank, with a categorized expense and an opening balance. */
  async function seedExpense(api: Api) {
    const nubank = await seedBasics(api);
    const [groceries] = await api.categories.list({ kind: 'expense' });
    await api.transactions.create({
      accountId: nubank.id,
      kind: 'opening_balance',
      date: '2026-12-01',
      amount: { amount: '1500', currency: 'BRL' },
    });
    await api.transactions.create({
      accountId: nubank.id,
      kind: 'expense',
      date: '2026-12-05',
      amount: { amount: '-1042.50', currency: 'BRL' },
      categoryId: groceries?.id ?? null,
      description: 'Feira',
    });
  }

  async function openEdit(rowName: RegExp, seed: (api: Api) => Promise<unknown> = seedExpense) {
    const app = await renderApp('/transactions', { seed });
    await app.user.click(await screen.findByRole('button', { name: rowName }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar lançamento' });
    const form = within(dialog);
    await form.findByRole('button', { name: 'Salvar' });
    return { ...app, form };
  }

  it('opens a transaction from the list with its values', async () => {
    const { form } = await openEdit(/^Feira/);

    expect(value(form.getByLabelText('Valor (R$)'))).toBe('1.042,50');
    expect(value(form.getByLabelText('Data'))).toBe('2026-12-05');
    expect(form.getByRole('option', { name: 'Mercado', selected: true })).toBeDefined();
    expect(value(form.getByLabelText('Descrição'))).toBe('Feira');
    expect(form.getByRole('radio', { name: 'Despesa' })).toHaveProperty('checked', true);
  });

  it('saves the changes', async () => {
    const { api, form, user } = await openEdit(/^Feira/);

    await user.clear(form.getByLabelText('Valor (R$)'));
    await user.type(form.getByLabelText('Valor (R$)'), '45');
    await user.clear(form.getByLabelText('Descrição'));
    await user.type(form.getByLabelText('Descrição'), 'Feira de sábado');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Feira de sábado')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    const { items } = await api.transactions.list({ kind: 'expense' });
    expect(items).toMatchObject([{ amount: { amount: '-45.00' }, description: 'Feira de sábado' }]);
  });

  it('turns an expense into income', async () => {
    const { api, form, user } = await openEdit(/^Feira/);

    await user.click(form.getByRole('radio', { name: 'Receita' }));
    expect(value(form.getByLabelText('Categoria'))).toBe('');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('+R$ 1.042,50')).toBeDefined();
    expect((await api.transactions.list({ kind: 'income' })).items).toMatchObject([
      { amount: { amount: '1042.50' }, categoryId: null },
    ]);
  });

  it('cannot turn a transaction into a transfer', async () => {
    const { form } = await openEdit(/^Feira/);

    expect(form.queryByRole('radio', { name: 'Transferência' })).toBeNull();
  });

  it('keeps an archived category the transaction already has', async () => {
    const { form, user } = await openEdit(/^Feira/, async (api) => {
      await seedExpense(api);
      const [groceries] = await api.categories.list({ kind: 'expense' });
      await api.categories.update(groceries?.id ?? '', { archived: true });
    });

    expect(form.getByRole('option', { name: 'Mercado (arquivada)', selected: true })).toBeDefined();
    await user.type(form.getByLabelText('Descrição'), ' do mês');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Feira do mês')).toBeDefined();
  });

  it('edits an opening balance, which can be negative and has no category', async () => {
    const { api, form, user } = await openEdit(/^Saldo inicial/);

    expect(form.queryByRole('radio')).toBeNull();
    expect(form.queryByLabelText('Categoria')).toBeNull();
    expect(value(form.getByLabelText('Valor (R$)'))).toBe('1.500,00');
    await user.clear(form.getByLabelText('Valor (R$)'));
    await user.type(form.getByLabelText('Valor (R$)'), '-200,10');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('-R$ 200,10')).toBeDefined();
    expect((await api.transactions.list({ kind: 'opening_balance' })).items).toMatchObject([
      { amount: { amount: '-200.10' } },
    ]);
  });
});

describe('TransactionForm, editing a transfer', () => {
  /** A withdrawal from Nubank to the wallet, and a third account to move it to. */
  async function seedTransfer(api: Api) {
    const nubank = await seedBasics(api);
    const wallet = await api.accounts.create({ name: 'Carteira', type: 'cash' });
    await api.accounts.create({ name: 'Inter', type: 'checking' });
    await api.transfers.create({
      fromAccountId: nubank.id,
      toAccountId: wallet.id,
      date: '2026-12-05',
      amount: { amount: '200', currency: 'BRL' },
      description: 'Saque',
    });
  }

  /** Opens the transfer from its row. */
  async function openTransfer(seed: (api: Api) => Promise<unknown> = seedTransfer) {
    const app = await renderApp('/transactions', { seed });
    await app.user.click(await screen.findByRole('button', { name: 'Saque' }));
    const form = within(await screen.findByRole('dialog', { name: 'Editar transferência' }));
    await form.findByRole('button', { name: 'Salvar' });
    return { ...app, form };
  }

  /** Each leg as account and amount, the leg leaving first. */
  async function legs(api: Api) {
    const names = new Map((await api.accounts.list()).map((account) => [account.id, account.name]));
    return (await api.transactions.list({ kind: 'transfer' })).items
      .map((leg) => [names.get(leg.accountId), leg.amount.amount])
      .reverse();
  }

  it('opens the whole transfer from a leg, keeping its kind', async () => {
    const { form } = await openTransfer();

    expect(form.queryByRole('radio')).toBeNull();
    expect(form.getByText('Transferência')).toBeDefined();
    expect(value(form.getByLabelText('Valor (R$)'))).toBe('200,00');
    expect(value(form.getByLabelText('Data'))).toBe('2026-12-05');
    expect(
      within(form.getByLabelText('Da conta')).getByRole('option', { selected: true }).textContent,
    ).toBe('Nubank');
    expect(
      within(form.getByLabelText('Para a conta')).getByRole('option', { selected: true })
        .textContent,
    ).toBe('Carteira');
    expect(value(form.getByLabelText('Descrição'))).toBe('Saque');
  });

  it('saves the changes to both legs', async () => {
    const { api, form, user } = await openTransfer();

    await user.clear(form.getByLabelText('Valor (R$)'));
    await user.type(form.getByLabelText('Valor (R$)'), '250');
    await user.selectOptions(form.getByLabelText('Para a conta'), 'Inter');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('-R$ 250,00')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await legs(api)).toEqual([
      ['Nubank', '-250.00'],
      ['Inter', '250.00'],
    ]);
  });

  it('deletes both legs after confirming', async () => {
    const { api, form, user } = await openTransfer();

    await user.click(form.getByRole('button', { name: 'Excluir' }));
    const confirmation = within(
      form.getByRole('group', {
        name: 'Excluir esta transferência, das duas contas? Não dá para desfazer.',
      }),
    );
    await user.click(confirmation.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Nenhum lançamento ainda')).toBeDefined();
    expect(await legs(api)).toEqual([]);
  });

  it('keeps an archived account the transfer already uses', async () => {
    const { form } = await openTransfer(async (api) => {
      await seedTransfer(api);
      const wallet = (await api.accounts.list()).find((account) => account.name === 'Carteira');
      await api.accounts.update(wallet?.id ?? '', { archived: true });
    });

    expect(
      within(form.getByLabelText('Para a conta')).getByRole('option', { selected: true })
        .textContent,
    ).toBe('Carteira (arquivada)');
  });
});

describe('TransactionForm, deleting', () => {
  /** Nubank, with an opening balance and an expense. */
  async function seedTwo(api: Api) {
    const nubank = await seedBasics(api);
    for (const [kind, amount, description] of [
      ['opening_balance', '1500', ''],
      ['expense', '-80', 'Feira'],
    ] as const) {
      await api.transactions.create({
        accountId: nubank.id,
        kind,
        date: '2026-12-05',
        amount: { amount, currency: 'BRL' },
        description,
      });
    }
  }

  async function askToDelete() {
    const app = await renderApp('/transactions', { seed: seedTwo });
    await app.user.click(await screen.findByRole('button', { name: /^Feira/ }));
    const form = within(await screen.findByRole('dialog', { name: 'Editar lançamento' }));
    await app.user.click(await form.findByRole('button', { name: 'Excluir' }));
    const confirmation = within(
      form.getByRole('group', { name: 'Excluir este lançamento? Não dá para desfazer.' }),
    );
    return { ...app, form, confirmation };
  }

  it('deletes after confirming', async () => {
    const { api, confirmation, user } = await askToDelete();

    await user.click(confirmation.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.queryByText('Feira')).toBeNull());
    expect((await api.transactions.list()).items).toMatchObject([{ kind: 'opening_balance' }]);
  });

  it('starts on Cancel and keeps the transaction when backing out', async () => {
    const { api, confirmation, form, user } = await askToDelete();

    const cancel = confirmation.getByRole('button', { name: 'Cancelar' });
    expect(document.activeElement).toBe(cancel);
    await user.click(cancel);

    expect(form.queryByText('Excluir este lançamento? Não dá para desfazer.')).toBeNull();
    expect(document.activeElement).toBe(form.getByRole('button', { name: 'Excluir' }));
    expect(form.getByRole('button', { name: 'Salvar' })).toBeDefined();
    expect((await api.transactions.list()).items).toHaveLength(2);
  });

  it('closes when another tab deleted it first', async () => {
    const { api, confirmation, user } = await askToDelete();
    const { items } = await api.transactions.list({ kind: 'expense' });
    await api.transactions.delete(items[0]?.id ?? '');

    await user.click(confirmation.getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.queryByText('Feira')).toBeNull());
  });

  it('is only offered when editing', async () => {
    const { form } = await openForm();

    expect(form.queryByRole('button', { name: 'Excluir' })).toBeNull();
  });
});
