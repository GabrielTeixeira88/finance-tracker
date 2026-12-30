import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

const withGroceries = (api: Api) => api.categories.create({ name: 'Mercado', kind: 'expense' });

function dialog() {
  return within(screen.getByRole('dialog'));
}

async function section(name: 'Despesas' | 'Receitas' | 'Arquivadas') {
  return within(await screen.findByRole('region', { name }));
}

describe('CategoriesPage', () => {
  it('is reachable from the settings', async () => {
    const { router, user } = await renderApp('/settings');

    await user.click(screen.getByRole('link', { name: 'Categorias e regras' }));

    expect(router.state.location.pathname).toBe('/settings/categories');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Categorias e regras' }),
    ).toBeDefined();
  });

  it('creates an expense and an income category, each in its own section', async () => {
    const { api, user } = await renderApp('/settings/categories');
    expect((await section('Despesas')).getByText('Nenhuma categoria de despesa.')).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Nova categoria de despesa' }));
    expect(dialog().getByRole('heading', { name: 'Nova categoria de despesa' })).toBeDefined();
    await user.type(dialog().getByLabelText('Nome'), 'Mercado');
    await user.click(dialog().getByRole('button', { name: 'Criar categoria' }));

    await user.click(await screen.findByRole('button', { name: 'Nova categoria de receita' }));
    await user.type(dialog().getByLabelText('Nome'), 'Salário');
    await user.click(dialog().getByRole('button', { name: 'Criar categoria' }));

    const income = await section('Receitas');
    expect(await income.findByRole('button', { name: 'Editar Salário' })).toBeDefined();
    const expenses = await section('Despesas');
    expect(expenses.getByRole('button', { name: 'Editar Mercado' })).toBeDefined();
    expect(await api.categories.list()).toMatchObject([
      { name: 'Mercado', kind: 'expense' },
      { name: 'Salário', kind: 'income' },
    ]);
  });

  it('refuses a repeated name within a kind, but allows it in the other', async () => {
    const { api, user } = await renderApp('/settings/categories', { seed: withGroceries });

    await user.click(await screen.findByRole('button', { name: 'Nova categoria de despesa' }));
    await user.type(dialog().getByLabelText('Nome'), 'MERCADO');
    await user.click(dialog().getByRole('button', { name: 'Criar categoria' }));
    expect(
      await dialog().findByText('Já existe uma categoria desse tipo com esse nome.'),
    ).toBeDefined();
    await user.click(dialog().getByRole('button', { name: 'Cancelar' }));

    await user.click(screen.getByRole('button', { name: 'Nova categoria de receita' }));
    await user.type(dialog().getByLabelText('Nome'), 'Mercado');
    await user.click(dialog().getByRole('button', { name: 'Criar categoria' }));

    expect(
      await (await section('Receitas')).findByRole('button', { name: 'Editar Mercado' }),
    ).toBeDefined();
    expect(await api.categories.list({ kind: 'income' })).toMatchObject([{ name: 'Mercado' }]);
  });

  it('asks for a name before sending anything', async () => {
    const { api, user } = await renderApp('/settings/categories');

    await user.click(await screen.findByRole('button', { name: 'Nova categoria de despesa' }));
    await user.click(dialog().getByRole('button', { name: 'Criar categoria' }));

    expect(dialog().getByText('Informe um nome.')).toBeDefined();
    expect(await api.categories.list()).toEqual([]);
  });

  it('renames a category and explains that its kind is fixed', async () => {
    const { user } = await renderApp('/settings/categories', { seed: withGroceries });

    await user.click(await screen.findByRole('button', { name: 'Editar Mercado' }));
    expect(dialog().getByText(/não muda entre despesa e receita/)).toBeDefined();
    const name = dialog().getByLabelText('Nome');
    await user.clear(name);
    await user.type(name, 'Supermercado');
    await user.click(dialog().getByRole('button', { name: 'Salvar' }));

    expect(
      await (await section('Despesas')).findByRole('button', { name: 'Editar Supermercado' }),
    ).toBeDefined();
  });

  it('archives a category and restores it', async () => {
    const { user } = await renderApp('/settings/categories', { seed: withGroceries });

    await user.click(await screen.findByRole('button', { name: 'Arquivar Mercado' }));

    await user.click(await screen.findByRole('button', { name: 'Arquivadas (1)' }));
    const archived = await section('Arquivadas');
    expect(archived.getByText('Despesa')).toBeDefined();
    expect((await section('Despesas')).getByText('Nenhuma categoria de despesa.')).toBeDefined();

    await user.click(archived.getByRole('button', { name: 'Reativar Mercado' }));

    expect(
      await (await section('Despesas')).findByRole('button', { name: 'Arquivar Mercado' }),
    ).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Arquivadas' })).toBeNull();
  });

  it('offers to try again when the server cannot be reached', async () => {
    await renderApp('/settings/categories', {
      send: () => Promise.reject(new TypeError('Failed')),
    });

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('button', { name: 'Tentar de novo' })).toBeDefined();
  });
});
