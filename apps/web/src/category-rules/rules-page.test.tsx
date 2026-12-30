import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const RULES = '/settings/categories/rules';
const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** An element's text, with the no-break spaces Intl uses made plain ones. */
const textOf = (element: Element) => element.textContent?.replaceAll(/\s/g, ' ') ?? '';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 21, 12));
});
afterEach(() => vi.useRealTimers());

let accountId: string;
let foodId: string;
let rideId: string;

/** An account with a bakery and two rides still without a category, and no rules. */
async function seedTransactions(api: Api) {
  accountId = (await api.accounts.create({ name: 'Nubank', type: 'checking' })).id;
  foodId = (await api.categories.create({ name: 'Mercado', kind: 'expense' })).id;
  rideId = (await api.categories.create({ name: 'Transporte', kind: 'expense' })).id;
  await api.categories.create({ name: 'Salário', kind: 'income' });
  for (const [date, amount, description] of [
    ['2026-12-03', '-18.50', 'PADARIA PAO DOCE'],
    ['2026-12-05', '-22', 'Uber viagem'],
    ['2026-12-08', '-140', 'Uber aeroporto'],
  ] as const) {
    await api.transactions.create({
      accountId,
      kind: 'expense',
      date,
      amount: brl(amount),
      description,
    });
  }
}

/** The same, with a rule for the bakery, already applied, and one for short rides. */
async function seedRules(api: Api) {
  await seedTransactions(api);
  await api.categoryRules.create({
    match: 'contains',
    text: 'padaria',
    categoryId: foodId,
    applyToExisting: true,
  });
  await api.categoryRules.create({
    match: 'starts_with',
    text: 'uber',
    categoryId: rideId,
    accountId,
    maxAmount: '50',
  });
}

const rows = async () =>
  within(await screen.findByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(textOf);
const categoriesOf = async (api: Api) =>
  (await api.transactions.list({})).items.map(({ description, categoryId }) => [
    description,
    categoryId,
  ]);

describe('RulesPage', () => {
  it('is a tab of the categories, with its section of the settings marked', async () => {
    const { router, user } = await renderApp('/settings/categories');

    await user.click(await screen.findByRole('link', { name: 'Regras' }));

    expect(router.state.location.pathname).toBe(RULES);
    expect(await screen.findByText('Nenhuma regra ainda')).toBeDefined();
    const menu = within(screen.getByRole('navigation', { name: 'Configurações' }));
    const current = menu.getAllByRole('link').filter((link) => link.ariaCurrent === 'page');
    expect(current.map(textOf)).toEqual([expect.stringMatching(/^Categorias e regras/)]);
  });

  it('lists each rule with its limits and how often it was applied', async () => {
    await renderApp(RULES, { seed: seedRules });

    expect(await rows()).toEqual([
      'a descrição contém padariaMercado1×',
      'a descrição começa com uber · em Nubank · até R$ 50,00Transporte0×',
    ]);
  });

  it('turns a rule off and on', async () => {
    const { api, user } = await renderApp(RULES, { seed: seedRules });

    const active = await screen.findByRole('switch', { name: 'Usar a regra uber' });
    await user.click(active);

    await waitFor(() => expect(active.ariaChecked).toBe('false'));
    const rules = await api.categoryRules.list();
    expect(rules.map((rule) => [rule.text, rule.active])).toEqual([
      ['padaria', true],
      ['uber', false],
    ]);
    await user.click(active);
    await waitFor(() => expect(active.ariaChecked).toBe('true'));
  });

  it('shows what a new rule would take, and applies it to that when asked', async () => {
    const { api, user } = await renderApp(RULES, { seed: seedTransactions });

    await user.click(await screen.findByRole('button', { name: 'Nova regra' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Nova regra' }));
    await user.type(await panel.findByLabelText('Texto'), 'uber');
    expect(
      await panel.findByText('Pegaria 2 lançamentos sem categoria: Uber aeroporto, Uber viagem.'),
    ).toBeDefined();
    await user.type(panel.getByLabelText('Até (R$)'), '50,00');
    expect(
      await panel.findByText('Pegaria 1 lançamento sem categoria: Uber viagem.'),
    ).toBeDefined();
    await user.selectOptions(panel.getByLabelText('Então a categoria é'), 'Transporte');
    await user.click(await panel.findByRole('checkbox', { name: 'Aplicar a esse lançamento' }));
    await user.click(panel.getByRole('button', { name: 'Criar regra' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await rows()).toEqual(['a descrição contém uber · até R$ 50,00Transporte1×']);
    expect(await categoriesOf(api)).toEqual([
      ['Uber aeroporto', null],
      ['Uber viagem', rideId],
      ['PADARIA PAO DOCE', null],
    ]);
  });

  it('leaves what is already there alone unless asked', async () => {
    const { api, user } = await renderApp(RULES, { seed: seedTransactions });

    await user.click(await screen.findByRole('button', { name: 'Nova regra' }));
    const panel = within(await screen.findByRole('dialog'));
    await user.type(await panel.findByLabelText('Texto'), 'padaria');
    await user.selectOptions(panel.getByLabelText('Então a categoria é'), 'Mercado');
    await user.click(panel.getByRole('button', { name: 'Criar regra' }));

    expect(await rows()).toEqual(['a descrição contém padariaMercado0×']);
    expect((await categoriesOf(api)).every(([, categoryId]) => categoryId === null)).toBe(true);
  });

  it('asks again for what is missing or impossible', async () => {
    const { api, user } = await renderApp(RULES, { seed: seedTransactions });

    await user.click(await screen.findByRole('button', { name: 'Nova regra' }));
    const panel = within(await screen.findByRole('dialog'));
    await user.type(await panel.findByLabelText('Valor a partir de (R$)'), '80');
    await user.type(panel.getByLabelText('Até (R$)'), '50');
    await user.click(panel.getByRole('button', { name: 'Criar regra' }));

    expect(panel.getByText('Informe o texto a procurar.')).toBeDefined();
    expect(panel.getByText('O mínimo é maior que o máximo.')).toBeDefined();
    expect(panel.getByText('Escolha a categoria.')).toBeDefined();
    expect(await api.categoryRules.list()).toEqual([]);
  });

  it('edits a rule, and deletes it after asking, keeping what it categorized', async () => {
    const { api, user } = await renderApp(RULES, { seed: seedRules });

    await user.click(await screen.findByRole('button', { name: 'Editar uber' }));
    let panel = within(await screen.findByRole('dialog', { name: 'Editar regra' }));
    const max = await panel.findByLabelText<HTMLInputElement>('Até (R$)');
    expect(max.value).toBe('50,00');
    await user.clear(max);
    await user.click(panel.getByRole('button', { name: 'Salvar' }));
    await waitFor(async () =>
      expect((await rows())[1]).toBe('a descrição começa com uber · em NubankTransporte0×'),
    );

    await user.click(screen.getByRole('button', { name: 'Editar padaria' }));
    panel = within(await screen.findByRole('dialog', { name: 'Editar regra' }));
    await user.click(await panel.findByRole('button', { name: 'Excluir' }));
    expect(await api.categoryRules.list()).toHaveLength(2);
    await user.click(panel.getByRole('button', { name: 'Excluir' }));

    await waitFor(async () => expect(await rows()).toHaveLength(1));
    expect((await categoriesOf(api)).at(-1)).toEqual(['PADARIA PAO DOCE', foodId]);
  });
});

describe('a rule from a transaction', () => {
  it('starts with its description and category', async () => {
    const { api, router, user } = await renderApp('/transactions', { seed: seedRules });

    await user.click(await screen.findByRole('button', { name: 'Ações de PADARIA PAO DOCE' }));
    await user.click(await screen.findByRole('button', { name: 'Criar regra com esta descrição' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Nova regra' }));
    const text = await panel.findByLabelText<HTMLInputElement>('Texto');
    expect(text.value).toBe('PADARIA PAO DOCE');
    expect(panel.getByLabelText<HTMLSelectElement>('Então a categoria é').value).toBe(foodId);
    await user.click(panel.getByRole('button', { name: 'Criar regra' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await api.categoryRules.list()).toHaveLength(3);
    await user.click(screen.getByRole('link', { name: 'Regras' }));
    expect(router.state.location.pathname).toBe(RULES);
  });

  it('is not offered for transfers', async () => {
    const { user } = await renderApp('/transactions', {
      seed: async (api) => {
        await seedTransactions(api);
        const other = await api.accounts.create({ name: 'Poupança', type: 'savings' });
        await api.transfers.create({
          fromAccountId: accountId,
          toAccountId: other.id,
          date: '2026-12-10',
          amount: brl('100'),
          description: 'Reserva',
        });
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Ações de Reserva' }));
    expect(await screen.findByRole('button', { name: 'Editar' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Criar regra com esta descrição' })).toBeNull();
  });
});
