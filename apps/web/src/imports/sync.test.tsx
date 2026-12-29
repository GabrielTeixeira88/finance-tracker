import {
  fakeAccount,
  fakeItem,
  fakePluggyClient,
  fakeTransaction,
  type PluggyClient,
} from '@finance-tracker/server/test-support';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

// Intl separates the currency symbol from the number with a no-break space.
const NBSP = String.fromCharCode(0xa0);
const ITEM = 'item-1';
const midnight = (day: string) => `${day}T00:00:00.000Z`;

/** A fake Pluggy with a checking account and a card, the card with a pending purchase. */
function fakePluggy() {
  return fakePluggyClient({
    items: [fakeItem({ id: ITEM })],
    accounts: [
      fakeAccount({ id: 'pluggy-checking', itemId: ITEM, name: 'Conta Fictícia' }),
      fakeAccount({
        id: 'pluggy-card',
        itemId: ITEM,
        kind: 'credit_card',
        name: 'Cartão Fictício',
      }),
    ],
    transactions: {
      'pluggy-checking': [
        fakeTransaction({
          id: 'tx-1',
          date: midnight('2026-11-05'),
          description: 'Salário',
          amount: '6500.00',
        }),
      ],
      'pluggy-card': [
        fakeTransaction({
          id: 'c-1',
          date: midnight('2026-11-12'),
          description: 'Livraria',
          amount: '89.90',
        }),
        fakeTransaction({
          id: 'c-2',
          date: midnight('2026-11-28'),
          description: 'Streaming',
          amount: '39.90',
          pending: true,
        }),
      ],
    },
  });
}

/** Nubank and its card, each linked to its Pluggy account, unless `link` is false. */
function seedLinked({ link = true } = {}) {
  return async (api: Api) => {
    const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
    const card = await api.accounts.create({ name: 'Cartão Nubank', type: 'credit_card' });
    const connection = await api.pluggy.connections.create({ itemId: ITEM });
    if (!link) return;
    await api.pluggy.connections.link(connection.id, 'pluggy-checking', { accountId: nubank.id });
    await api.pluggy.connections.link(connection.id, 'pluggy-card', { accountId: card.id });
  };
}

/** Opens the Import page with Pluggy on, and asks for the card's November. */
async function previewCardNovember(client: PluggyClient) {
  const app = await renderApp('/import', { pluggy: client, seed: seedLinked() });
  await app.user.click(await screen.findByRole('radio', { name: 'Pluggy' }));
  await app.user.selectOptions(await screen.findByLabelText('Conta'), 'Cartão Nubank');
  fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-01' } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-30' } });
  await app.user.click(screen.getByRole('button', { name: 'Ver prévia' }));
  await screen.findByRole('region', { name: 'Prévia' });
  return app;
}

/** Each listed row as its text and whether it is marked. */
function rows() {
  return within(screen.getByRole('region', { name: 'Prévia' }))
    .getAllByRole('listitem')
    .map((row) => {
      const label = row.querySelector('label');
      const box = label?.querySelector('input');
      return [label?.textContent?.replaceAll(NBSP, ' '), box?.checked];
    });
}

describe('syncing with Pluggy on the Import page', () => {
  it('offers Pluggy only while the server has its credentials', async () => {
    await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
    });
    await screen.findByLabelText('Conta');
    expect(screen.queryByRole('radio', { name: 'Pluggy' })).toBeNull();
  });

  it("previews a linked account's days, with pending purchases unmarked, and imports", async () => {
    const { client } = fakePluggy();
    const { api, user } = await previewCardNovember(client);

    expect(
      screen.getByText('Pluggy, de 1 de nov. de 2026 a 30 de nov. de 2026, para Cartão Nubank'),
    ).toBeDefined();
    expect(screen.getByText('2 lançamentos nesses dias: 2 novos.')).toBeDefined();
    expect(rows()).toEqual([
      ['Livraria12 de nov. de 2026-R$ 89,90', true],
      ['Streaming28 de nov. de 2026Pendente-R$ 39,90', false],
    ]);
    expect(
      screen.getByText(
        'Pendentes ainda podem mudar de valor no banco, por isso começam desmarcados.',
      ),
    ).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Importar 1 lançamento' }));

    expect(await screen.findByRole('heading', { name: '1 lançamento importado' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Sincronizar outros dias' })).toBeDefined();
    const card = (await api.accounts.list()).find((account) => account.name === 'Cartão Nubank');
    const { items } = await api.transactions.list({ accountId: card?.id });
    expect(items.map(({ date, kind, amount }) => [date, kind, amount.amount])).toEqual([
      ['2026-11-12', 'expense', '-89.90'],
    ]);
  });

  it('shows a foreign purchase in reais, and says when one has no amount in reais yet', async () => {
    const { client, fake } = fakePluggy();
    const abroad = { date: midnight('2026-11-15'), currency: 'USD', description: 'Assinatura' };
    fake.data.transactions['pluggy-card'] = [
      fakeTransaction({ ...abroad, id: 'u-1', amount: '20', amountInAccountCurrency: '108.46' }),
      fakeTransaction({ ...abroad, id: 'u-2', amount: '35' }),
    ];

    await previewCardNovember(client);

    expect(rows()).toEqual([['Assinatura15 de nov. de 2026-R$ 108,46', true]]);
    expect(
      screen.getByText(
        '1 compra em outra moeda ficou de fora: o Pluggy ainda não tem o valor em reais.',
      ),
    ).toBeDefined();
  });

  it('offers the new amount of a purchase imported while pending', async () => {
    const { client, fake } = fakePluggy();
    const { api, user } = await previewCardNovember(client);
    await user.click(screen.getByRole('checkbox', { name: /^Streaming/ }));
    await user.click(screen.getByRole('button', { name: 'Importar 2 lançamentos' }));
    await user.click(await screen.findByRole('button', { name: 'Sincronizar outros dias' }));
    fake.data.transactions['pluggy-card'] = (fake.data.transactions['pluggy-card'] ?? []).map(
      (item) => (item.id === 'c-2' ? { ...item, amount: '52.30', pending: false } : item),
    );
    await user.click(await screen.findByRole('button', { name: 'Ver prévia' }));
    await screen.findByRole('region', { name: 'Prévia' });

    // It starts unmarked, since the amount may have been changed in the app on purpose.
    expect(rows()[1]).toEqual([
      'Streaming28 de nov. de 2026Valor mudouna conta: -R$ 39,90-R$ 52,30',
      false,
    ]);
    expect(
      screen.getByText('2 lançamentos nesses dias: 1 com outro valor e 1 já importado.'),
    ).toBeDefined();
    await user.click(screen.getByRole('checkbox', { name: /^Streaming/ }));
    // It stays what it is, so there is nothing else to choose.
    expect(screen.queryByRole('combobox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Atualizar 1 valor' }));

    expect(await screen.findByRole('heading', { name: '1 valor atualizado' })).toBeDefined();
    const { items } = await api.transactions.list();
    expect(items.map((item) => item.amount.amount)).toEqual(['-52.30', '-89.90']);
  });

  it('says how many it imports and how many it updates', async () => {
    const { client, fake } = fakePluggy();
    const { user } = await previewCardNovember(client);
    await user.click(screen.getByRole('button', { name: 'Importar 1 lançamento' }));
    await user.click(await screen.findByRole('button', { name: 'Sincronizar outros dias' }));
    fake.data.transactions['pluggy-card'] = (fake.data.transactions['pluggy-card'] ?? []).map(
      (item) => (item.id === 'c-1' ? { ...item, amount: '80.00' } : item),
    );
    await user.click(await screen.findByRole('button', { name: 'Ver prévia' }));

    await user.click(await screen.findByRole('checkbox', { name: 'Marcar todos' }));
    await user.click(screen.getByRole('button', { name: 'Importar 1 lançamento e atualizar 1' }));

    expect(await screen.findByRole('heading', { name: '1 lançamento importado' })).toBeDefined();
    expect(screen.getByText('1 valor atualizado')).toBeDefined();
  });

  it('says when Pluggy no longer lists a marked transaction, importing nothing', async () => {
    const { client, fake } = fakePluggy();
    const { api, user } = await previewCardNovember(client);
    fake.data.transactions['pluggy-card'] = [];

    await user.click(screen.getByRole('button', { name: 'Importar 1 lançamento' }));

    expect(
      await screen.findByText(
        'O Pluggy não lista mais um dos lançamentos marcados. Veja a prévia de novo.',
      ),
    ).toBeDefined();
    expect((await api.transactions.list()).items).toEqual([]);
  });

  it('asks for other days starting from the last ones', async () => {
    const { client } = fakePluggy();
    const { user } = await previewCardNovember(client);

    await user.click(screen.getByRole('button', { name: 'Escolher outros dias' }));

    expect(screen.getByLabelText<HTMLSelectElement>('Conta').selectedOptions[0]?.textContent).toBe(
      'Cartão Nubank',
    );
    expect(screen.getByLabelText<HTMLInputElement>('De').value).toBe('2026-11-01');
    expect(screen.getByLabelText<HTMLInputElement>('Até').value).toBe('2026-11-30');
  });

  it('checks the days before asking Pluggy', async () => {
    const { client, fake } = fakePluggy();
    const { user } = await renderApp('/import', { pluggy: client, seed: seedLinked() });
    await user.click(await screen.findByRole('radio', { name: 'Pluggy' }));
    await screen.findByLabelText('De');
    const calls = fake.calls;

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-30' } });
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-01' } });
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect(
      screen.getByText('O último dia precisa ser igual ao primeiro ou depois dele.'),
    ).toBeDefined();
    expect(screen.getByText('Escolha a conta que vai sincronizar.')).toBeDefined();
    expect(fake.calls).toBe(calls);
  });

  it('points to Connections while no account syncs with Pluggy', async () => {
    const { client } = fakePluggy();
    const { user } = await renderApp('/import', {
      pluggy: client,
      seed: seedLinked({ link: false }),
    });

    await user.click(await screen.findByRole('radio', { name: 'Pluggy' }));

    expect(await screen.findByText('Nenhuma conta sincroniza com o Pluggy')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ir para Conexões' }).getAttribute('href')).toBe(
      '/settings/connections',
    );
  });
});
