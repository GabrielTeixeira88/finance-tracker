import { fakeAccount, fakeItem, fakePluggyClient } from '@finance-tracker/server/test-support';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';
import { PLUGGY_GUIDE_URL } from './connections-page.tsx';

const ITEM = 'item-1';

/** A fake Pluggy with a Meu Pluggy connection that has a checking account and a card. */
function fakePluggy(item: Partial<Parameters<typeof fakeItem>[0]> = {}) {
  return fakePluggyClient({
    items: [fakeItem({ id: ITEM, connectorName: 'MeuPluggy', ...item })],
    accounts: [
      fakeAccount({
        id: 'pluggy-checking',
        itemId: ITEM,
        name: 'Conta Fictícia',
        number: '0001-2',
      }),
      fakeAccount({
        id: 'pluggy-card',
        itemId: ITEM,
        kind: 'credit_card',
        name: 'Cartão Fictício',
      }),
    ],
  });
}

async function seedAccounts(api: Api) {
  await api.accounts.create({ name: 'Nubank', type: 'checking' });
  await api.accounts.create({ name: 'Cartão Nubank', type: 'credit_card' });
}

async function seedConnection(api: Api) {
  await seedAccounts(api);
  await api.pluggy.connections.create({ itemId: ITEM });
}

/** The names of a select's options. */
const optionsOf = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('ConnectionsPage', () => {
  it('is reachable from the settings', async () => {
    const { router, user } = await renderApp('/settings');

    await user.click(screen.getByRole('link', { name: 'Conexões' }));

    expect(router.state.location.pathname).toBe('/settings/connections');
    expect(await screen.findByRole('heading', { level: 1, name: 'Conexões' })).toBeDefined();
  });

  it('points to the guide while the server has no Pluggy credentials', async () => {
    await renderApp('/settings/connections');

    expect(await screen.findByText('A sincronização com o Pluggy está desligada')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Abrir o guia' }).getAttribute('href')).toBe(
      PLUGGY_GUIDE_URL,
    );
    expect(screen.queryByLabelText('ID do item')).toBeNull();
  });

  it('adds a connection by its item id and lists its accounts', async () => {
    const { client } = fakePluggy();
    const { user } = await renderApp('/settings/connections', {
      pluggy: client,
      seed: seedAccounts,
    });

    expect(await screen.findByText('Nenhuma conexão ainda.')).toBeDefined();
    await user.type(screen.getByLabelText('ID do item'), ` ${ITEM} `);
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    const card = within(
      (await screen.findByRole('heading', { level: 3, name: 'MeuPluggy' })).closest(
        'li',
      ) as HTMLElement,
    );
    expect(await card.findByText('Conta Fictícia')).toBeDefined();
    expect(card.getByText('Conta bancária · 0001-2')).toBeDefined();
    expect(card.getByText('Cartão de crédito')).toBeDefined();
    expect(card.getByText(/^Atualizada pelo Pluggy em /)).toBeDefined();
    expect((screen.getByLabelText('ID do item') as HTMLInputElement).value).toBe('');
  });

  it('says when the item id is missing or Pluggy does not have it', async () => {
    const { client } = fakePluggy();
    const { api, user } = await renderApp('/settings/connections', { pluggy: client });
    const field = await screen.findByLabelText('ID do item');

    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByText('Cole o ID do item.')).toBeDefined();

    await user.type(field, 'item-unknown');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText('O Pluggy não tem uma conexão com esse ID.')).toBeDefined();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(await api.pluggy.connections.list()).toEqual([]);
  });

  it('links each Pluggy account to an account, offering each account once', async () => {
    const { client } = fakePluggy();
    const { api, user } = await renderApp('/settings/connections', {
      pluggy: client,
      seed: seedConnection,
    });
    const checking = await screen.findByRole('combobox', { name: 'Lançar Conta Fictícia em' });
    const card = screen.getByRole('combobox', { name: 'Lançar Cartão Fictício em' });
    expect(optionsOf(checking)).toEqual(['Não sincronizar', 'Cartão Nubank', 'Nubank']);

    await user.selectOptions(checking, 'Nubank');

    await waitFor(() => expect(optionsOf(card)).toEqual(['Não sincronizar', 'Cartão Nubank']));
    const nubank = (await api.accounts.list()).find((account) => account.name === 'Nubank');
    const links = async () => (await api.pluggy.connections.list())[0]?.links;
    expect(await links()).toEqual([{ pluggyAccountId: 'pluggy-checking', accountId: nubank?.id }]);

    await user.selectOptions(checking, 'Não sincronizar');
    await waitFor(async () => expect(await links()).toEqual([]));
  });

  it('removes a connection after confirming, keeping it at Pluggy', async () => {
    const { client, fake } = fakePluggy();
    const { api, user } = await renderApp('/settings/connections', {
      pluggy: client,
      seed: seedConnection,
    });

    await user.click(await screen.findByRole('button', { name: 'Remover MeuPluggy' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Remover MeuPluggy?' }));
    await user.click(dialog.getByRole('button', { name: 'Remover conexão' }));

    expect(await screen.findByText('Nenhuma conexão ainda.')).toBeDefined();
    expect(await api.pluggy.connections.list()).toEqual([]);
    expect(fake.data.items).toHaveLength(1);
  });

  it('warns when the authorization at Meu Pluggy has expired', async () => {
    const { client } = fakePluggy({
      status: 'LOGIN_ERROR',
      errorCode: 'USER_AUTHORIZATION_EXPIRED',
    });
    await renderApp('/settings/connections', { pluggy: client, seed: seedConnection });

    expect(
      await screen.findByText(
        'A autorização no Meu Pluggy expirou. Renove-a para voltar a sincronizar.',
      ),
    ).toBeDefined();
  });

  it('shows when Pluggy cannot be reached, and tries again', async () => {
    const { client, fake } = fakePluggy();
    const { user } = await renderApp('/settings/connections', {
      pluggy: client,
      seed: async (api) => {
        await seedConnection(api);
        fake.failure = 'pluggy_unavailable';
      },
    });

    expect(
      await screen.findByText('Não foi possível falar com o Pluggy. Tente de novo daqui a pouco.'),
    ).toBeDefined();
    fake.failure = null;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByText('Conta Fictícia')).toBeDefined();
  });
});
