import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

/** An element's text, with the no-break spaces Intl uses made plain ones. */
const textOf = (element: Element) => element.textContent?.replaceAll(/\s/g, ' ') ?? '';

// Both pages are about this month, so today is fixed.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 21, 12));
});
afterEach(() => vi.useRealTimers());

let ids: Record<'mercado' | 'lazer' | 'saude', string>;

/** Three categories: one over its target, one within it with a rollover, and one without any. */
async function seed(api: Api) {
  const account = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  const category = async (name: string) =>
    (await api.categories.create({ name, kind: 'expense' })).id;
  ids = {
    mercado: await category('Mercado'),
    lazer: await category('Lazer'),
    saude: await category('Saúde'),
  };
  await api.budgets.update('2026-11', {
    scope: 'onward',
    categories: [
      { categoryId: ids.mercado, target: brl('1000') },
      { categoryId: ids.saude, target: brl('200'), rollover: true },
    ],
  });
  const spend = (date: string, amount: string, categoryId?: string) =>
    api.transactions.create({
      accountId: account.id,
      kind: 'expense',
      date,
      amount: brl(`-${amount}`),
      ...(categoryId ? { categoryId } : {}),
    });
  await spend('2026-11-10', '900', ids.mercado);
  await spend('2026-11-11', '150', ids.saude);
  await spend('2026-12-03', '1100', ids.mercado);
  await spend('2026-12-04', '50', ids.saude);
  await spend('2026-12-05', '80', ids.lazer);
  await spend('2026-12-06', '20');
}

/** The table's rows as lists of cells, without the header. */
async function tableRows() {
  const [, ...rows] = await within(await screen.findByRole('table')).findAllByRole('row');
  return rows.map((row) => [...row.children].map(textOf));
}

const figures = () =>
  Object.fromEntries(
    screen
      .getAllByRole('term')
      .map((term) => [textOf(term), term.nextElementSibling && textOf(term.nextElementSibling)]),
  );

describe('the budget page', () => {
  it('compares each target with the month’s spending, those over it first', async () => {
    await renderApp('/budget', { seed });

    expect(await tableRows()).toEqual([
      ['Mercado', 'R$ 1.000,00', '—', 'R$ 1.100,00', '-R$ 100,00', '', 'Acima da meta: 110,00%'],
      ['Saúde', 'R$ 200,00', '+R$ 50,00', 'R$ 50,00', 'R$ 200,00', '', '20,00%'],
      ['Lazer', '—', '—', 'R$ 80,00', '—', '', '—'],
      ['Sem categoria', '—', '—', 'R$ 20,00', '—', 'Categorizar'],
    ]);
  });

  it('adds up the categories with a target, and shows the other spending apart', async () => {
    await renderApp('/budget', { seed });
    await tableRows();

    expect(figures()).toEqual({
      'Metas do mês': 'R$ 1.200,002 categorias com meta',
      Gasto: 'R$ 1.150,0095,83% das metas · mais R$ 100,00 sem meta',
      Restante: 'R$ 50,00faltam 10 dias · +R$ 50,00 de sobras acumuladas',
      'Por dia até o fim do mês': 'R$ 5,00para fechar dentro das metas',
    });
  });

  it('shows earlier months, already closed', async () => {
    const { user, router } = await renderApp('/budget', { seed });
    await tableRows();

    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));

    await screen.findByRole('heading', { name: 'novembro de 2026' });
    expect(router.state.location.search).toBe('?month=2026-11');
    await waitFor(() => expect(figures().Restante).toBe('R$ 150,00mês fechado'));
    expect(figures()['Média por dia']).toBe('R$ 35,0030 dias');
  });

  it('leads to the transactions behind a category and to those without one', async () => {
    await renderApp('/budget', { seed });
    await tableRows();

    expect(screen.getByRole('link', { name: 'Mercado' }).getAttribute('href')).toBe(
      `/transactions?category=${ids.mercado}&from=2026-12-01&to=2026-12-31`,
    );
    expect(screen.getByRole('link', { name: 'Categorizar' }).getAttribute('href')).toContain(
      'from=2026-12-01&to=2026-12-31',
    );
  });

  it('asks for targets when the month has none', async () => {
    await renderApp('/budget');

    await screen.findByText('Nenhuma meta em dezembro de 2026');
    expect(screen.getByRole('link', { name: 'Definir metas' }).getAttribute('href')).toBe(
      '/budget/edit',
    );
  });
});

describe('the budget on the overview', () => {
  it('shows what is left this month and the categories closest to their target', async () => {
    await renderApp('/', { seed });

    const card = within(await screen.findByRole('region', { name: 'Orçamento de dezembro' }));

    expect((await card.findAllByRole('listitem')).map(textOf)).toEqual([
      'MercadoR$ 1.100,00 de R$ 1.000,00',
      'SaúdeR$ 50,00 de R$ 250,00',
    ]);
    // Day 21 of 31 allows R$ 812,90 of the R$ 1.200,00, and R$ 1.150,00 is gone.
    expect(card.getByText('Acima do ritmo')).toBeTruthy();
    expect(textOf(card.getByText(/acima do previsto$/))).toBe('R$ 337,10 acima do previsto');
    expect(card.getByText('Dia 21 / 31')).toBeTruthy();
    expect(textOf(card.getByText(/restante de/))).toBe('restante de R$ 1.200,00 neste mês');
    expect(textOf(card.getByText('Previsão').nextElementSibling as Element)).toBe('R$ 1.697,62');
    expect(card.getByRole('link', { name: 'Gerenciar' }).getAttribute('href')).toBe('/budget');
  });

  it('offers to set targets when there are none', async () => {
    await renderApp('/', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
    });

    const card = within(await screen.findByRole('region', { name: 'Orçamento de dezembro' }));

    expect((await card.findByRole('link', { name: 'Definir metas' })).getAttribute('href')).toBe(
      '/budget/edit',
    );
  });
});

describe('editing the targets', () => {
  const target = (name: string) =>
    screen.findByRole<HTMLInputElement>('textbox', { name: `Meta mensal de ${name}, em reais` });

  it('saves only what changed, from this month on', async () => {
    const { api, user, router } = await renderApp('/budget/edit', { seed });
    expect((await target('Mercado')).value).toBe('1.000,00');
    expect((await target('Lazer')).value).toBe('');

    await user.type(await target('Lazer'), '150,50');
    await user.click(screen.getByRole('switch', { name: 'Acumular sobra de Saúde' }));
    await user.click(screen.getByRole('button', { name: 'Salvar metas' }));

    await screen.findByRole('heading', { name: 'Orçamento do mês' });
    expect(router.state.location.pathname).toBe('/budget');
    expect((await tableRows()).map(([name, amount]) => [name, amount])).toContainEqual([
      'Lazer',
      'R$ 150,50',
    ]);
    const { categories } = await api.budgets.get('2027-01');
    expect(categories).toMatchObject([
      { categoryId: ids.lazer, target: brl('150.50') },
      { categoryId: ids.mercado, target: brl('1000.00') },
      { categoryId: ids.saude, target: brl('200.00'), rolloverSince: null },
    ]);
    // Set in December, so November stays as it was.
    expect((await api.budgets.get('2026-11')).totals.target).toEqual(brl('1200.00'));
  });

  it('can set or remove a target for this month alone', async () => {
    const { api, user, router } = await renderApp('/budget/edit', { seed });

    await user.clear(await target('Mercado'));
    await user.click(screen.getByRole('button', { name: 'Só em dezembro' }));
    await user.click(screen.getByRole('button', { name: 'Salvar metas' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/budget'));
    expect((await api.budgets.get('2026-12')).totals.target).toEqual(brl('200.00'));
    expect((await api.budgets.get('2027-01')).totals.target).toEqual(brl('1200.00'));
  });

  it('offers the average of the last three months, and adds up the targets', async () => {
    const { user } = await renderApp('/budget/edit', { seed });
    await target('Mercado');

    await user.click(screen.getByRole('button', { name: 'Usar a média como meta de Mercado' }));

    expect((await target('Mercado')).value).toBe('300,00');
    expect(textOf(screen.getByRole('row', { name: /^Total/ }))).toContain('R$ 500,00');
  });

  it('asks again for something that is not an amount, and saves nothing', async () => {
    const { api, user, router } = await renderApp('/budget/edit', { seed });

    await user.type(await target('Lazer'), 'muito');
    await user.click(screen.getByRole('button', { name: 'Salvar metas' }));

    expect(await screen.findByText('Digite um valor como 1.200,00.')).toBeTruthy();
    expect((await target('Lazer')).getAttribute('aria-invalid')).toBe('true');
    expect(router.state.location.pathname).toBe('/budget/edit');
    expect((await api.budgets.get('2026-12')).totals.target).toEqual(brl('1200.00'));
  });
});
