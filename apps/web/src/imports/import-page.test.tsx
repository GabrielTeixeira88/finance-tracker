import { MAX_IMPORT_FILE_BYTES } from '@finance-tracker/core';
import { openTestApp } from '@finance-tracker/server/test-support';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

// Intl separates the currency symbol from the number with a no-break space.
const NBSP = String.fromCharCode(0xa0);
const brl = (amount: string) => ({ amount, currency: 'BRL' as const });

interface Row {
  date: string;
  amount: string;
  memo: string;
  id?: string;
}

/** An invented OFX statement in BRL with these rows. */
function ofx(rows: Row[]) {
  const transactions = rows.map(
    ({ date, amount, memo, id }) =>
      `<STMTTRN>\n<TRNTYPE>OTHER\n<DTPOSTED>${date.replaceAll('-', '')}\n<TRNAMT>${amount}\n${
        id ? `<FITID>${id}\n` : ''
      }<MEMO>${memo}\n</STMTTRN>`,
  );
  return [
    'OFXHEADER:100',
    'DATA:OFXSGML',
    '',
    '<OFX>',
    '<BANKMSGSRSV1><STMTTRNRS><STMTRS>',
    '<CURDEF>BRL',
    '<BANKTRANLIST>',
    ...transactions,
    '</BANKTRANLIST>',
    '</STMTRS></STMTTRNRS></BANKMSGSRSV1>',
    '</OFX>',
  ].join('\n');
}

const statement = ofx([
  { date: '2026-11-03', amount: '-45.90', memo: 'Padaria Pão Doce', id: 'synthetic-1' },
  { date: '2026-11-05', amount: '6500.00', memo: 'Salário', id: 'synthetic-2' },
  { date: '2026-11-06', amount: '0.00', memo: 'Tarifa estornada', id: 'synthetic-3' },
  { date: '2026-11-15', amount: '-89.90', memo: 'Mercado', id: 'synthetic-4' },
]);

const file = (content: BlobPart, name = 'extrato.ofx') => new File([content], name);

/** Nubank, with a purchase already on the day and amount of the file's last row, and a wallet. */
async function seedAccounts(api: Api) {
  const nubank = await api.accounts.create({ name: 'Nubank', type: 'checking' });
  await api.accounts.create({ name: 'Carteira', type: 'cash' });
  await api.transactions.create({
    accountId: nubank.id,
    kind: 'expense',
    date: '2026-11-15',
    amount: brl('-89.90'),
  });
}

/** Each listed row's own text, without its choices, with no-break spaces made plain. */
function rows() {
  return within(screen.getByRole('region', { name: 'Prévia' }))
    .getAllByRole('listitem')
    .map((row) => row.querySelector('label')?.textContent?.replaceAll(NBSP, ' '));
}

describe('ImportPage', () => {
  it('is reachable from the transactions', async () => {
    const { router, user } = await renderApp('/transactions');

    await user.click(screen.getByRole('link', { name: 'Importar' }));

    expect(router.state.location.pathname).toBe('/import');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Importar extrato' }),
    ).toBeDefined();
  });

  it('asks for an account first', async () => {
    const { router, user } = await renderApp('/import', {
      seed: async (api) => {
        const old = await api.accounts.create({ name: 'Antiga', type: 'checking' });
        await api.accounts.update(old.id, { archived: true });
      },
    });

    // An archived account doesn't count.
    expect(await screen.findByText('Nenhuma conta ativa')).toBeDefined();
    await user.click(screen.getByRole('link', { name: 'Ir para Contas' }));
    expect(router.state.location.pathname).toBe('/settings/accounts');
  });

  it('previews what importing a file would do', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });

    await user.selectOptions(await screen.findByLabelText('Conta'), 'Nubank');
    const input = screen.getByLabelText('Arquivo');
    await user.upload(input, file(statement));
    // The chosen file's name is shown, and describes the field for screen readers.
    const [nameId = ''] = input.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(document.getElementById(nameId)?.textContent).toBe('extrato.ofx');
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    const preview = await screen.findByRole('region', { name: 'Prévia' });
    expect(within(preview).getByText('extrato.ofx para Nubank')).toBeDefined();
    expect(
      within(preview).getByText('3 lançamentos no arquivo: 2 novos e 1 possível duplicata.'),
    ).toBeDefined();
    expect(within(preview).getByText('1 lançamento com valor zero ficou de fora.')).toBeDefined();
    // Only the statuses the file has are explained.
    expect(within(preview).getByText(/^Possíveis duplicatas têm/)).toBeDefined();
    expect(within(preview).queryByText(/^Já importados estão/)).toBeNull();
    expect(rows()).toEqual([
      '3 de nov. de 2026Padaria Pão Doce-R$ 45,90',
      '5 de nov. de 2026Salário+R$ 6.500,00',
      '15 de nov. de 2026MercadoPossível duplicata-R$ 89,90',
    ]);
  });

  it('takes a file dropped on the page, and shows the step it is at', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Conta' }), 'Nubank');
    const step = () => screen.getByRole('listitem', { current: 'step' }).textContent;
    expect(step()).toBe('1Arquivo');

    fireEvent.drop(screen.getByText('Arraste o arquivo para cá'), {
      dataTransfer: { files: [file(statement)] },
    });
    expect(screen.getByText('extrato.ofx')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect(await screen.findByRole('region', { name: 'Prévia' })).toBeDefined();
    expect(step()).toBe('2Revisão');
    expect(screen.getByText('2 de 3 marcados')).toBeDefined();
  });

  it('goes back to choose another file', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });
    await user.selectOptions(await screen.findByLabelText('Conta'), 'Carteira');
    await user.upload(screen.getByLabelText('Arquivo'), file(statement));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    // Nothing in the wallet matches.
    expect(await screen.findByText('3 lançamentos no arquivo: 3 novos.')).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Escolher outro arquivo' }));

    expect(screen.queryByRole('region', { name: 'Prévia' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver prévia' })).toBeDefined();
  });

  it('chooses the only account by itself', async () => {
    const { user } = await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
    });

    await user.upload(await screen.findByLabelText('Arquivo'), file(ofx([])));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect(await screen.findByText('extrato.ofx para Nubank')).toBeDefined();
    expect(screen.getByText('O arquivo não tem lançamentos.')).toBeDefined();
  });

  it('reads a file written in Windows-1252', async () => {
    const { user } = await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
    });
    const text = ofx([{ date: '2026-11-03', amount: '-12.00', memo: 'Pão' }]);
    // The same text with ã as the single byte Windows-1252 uses for it.
    const bytes = Uint8Array.from(text, (char) => (char === 'ã' ? 0xe3 : char.charCodeAt(0)));

    await user.upload(await screen.findByLabelText('Arquivo'), file(bytes));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect(await screen.findByText('Pão')).toBeDefined();
  });

  it('asks for the account and the file', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });

    expect(await screen.findByText('Arraste o arquivo para cá')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect(screen.getByText('Escolha a conta deste extrato.')).toBeDefined();
    expect(screen.getByText('Escolha um arquivo.')).toBeDefined();
  });

  it('refuses empty and oversized files before sending them', async () => {
    const sent: string[] = [];
    const server = openTestApp();
    const { user } = await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
      send: (path, init) => {
        sent.push(path);
        return Promise.resolve(server.request(path, init));
      },
    });
    const input = await screen.findByLabelText('Arquivo');

    await user.upload(input, file(''));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    expect(screen.getByText('Esse arquivo está vazio.')).toBeDefined();

    await user.upload(input, file(new Uint8Array(MAX_IMPORT_FILE_BYTES + 1)));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    expect(screen.getByText('Esse arquivo tem mais de 2 MB.')).toBeDefined();

    expect(sent.filter((path) => path.includes('/imports'))).toEqual([]);
  });

  it('says what is wrong with a file the server cannot read', async () => {
    const { user } = await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
    });
    const input = await screen.findByLabelText('Arquivo');

    // Named .ofx, but not one.
    await user.upload(input, file('Data,Descrição,Valor\n', 'extrato.ofx'));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    expect(
      await screen.findByText(
        'O app não lê esse tipo de arquivo. Use um arquivo OFX do seu banco.',
      ),
    ).toBeDefined();

    // The second transaction's amount is not a number.
    await user.upload(
      input,
      file(
        ofx([
          { date: '2026-11-03', amount: '-1.00', memo: 'Café' },
          { date: '2026-11-04', amount: 'abc', memo: 'Pão' },
        ]),
      ),
    );
    // Choosing another file clears what was said about the last one.
    expect(screen.queryByText(/O app não lê/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    expect(
      await screen.findByText(
        'O lançamento 2 do arquivo não pôde ser lido. Exporte o arquivo de novo.',
      ),
    ).toBeDefined();
  });

  it('says when the server cannot be reached', async () => {
    const server = openTestApp();
    const { user } = await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
      send: (path, init) =>
        path.includes('/imports')
          ? Promise.reject(new TypeError('Failed to fetch'))
          : Promise.resolve(server.request(path, init)),
    });

    await user.upload(await screen.findByLabelText('Arquivo'), file(statement));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível falar com o servidor. Verifique se ele está rodando.',
    );
  });
});

describe('ImportPage: importing', () => {
  type User = Awaited<ReturnType<typeof renderApp>>['user'];

  /** Previews the statement for Nubank and answers the preview's region. */
  async function previewStatement(user: User) {
    await user.selectOptions(await screen.findByLabelText('Conta'), 'Nubank');
    await user.upload(screen.getByLabelText('Arquivo'), file(statement));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    return within(await screen.findByRole('region', { name: 'Prévia' }));
  }

  /** Each row's box: whether it is marked, and whether it can be. */
  function boxes() {
    return within(screen.getByRole('region', { name: 'Prévia' }))
      .getAllByRole('listitem')
      .map((row) => within(row).getByRole<HTMLInputElement>('checkbox'))
      .map((box) => ({ checked: box.checked, disabled: box.disabled }));
  }

  async function nubankAmounts(api: Api) {
    const nubank = (await api.accounts.list()).find((account) => account.name === 'Nubank');
    const page = await api.transactions.list({ accountId: nubank?.id });
    return page.items.map((item) => [item.kind, item.amount.amount, item.description]);
  }

  it('imports the marked rows: new ones are marked from the start', async () => {
    const { api, router, user } = await renderApp('/import', { seed: seedAccounts });
    const preview = await previewStatement(user);

    // The possible duplicate starts unmarked, so "mark all" is half-marked.
    expect(boxes()).toEqual([
      { checked: true, disabled: false },
      { checked: true, disabled: false },
      { checked: false, disabled: false },
    ]);
    const all = preview.getByRole('checkbox', { name: 'Marcar todos' }) as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    await user.click(preview.getByRole('button', { name: 'Importar 2 lançamentos' }));

    const done = await screen.findByRole('heading', { name: '2 lançamentos importados' });
    expect(document.activeElement).toBe(done);
    expect(
      screen.getByText(
        'Estão em Nubank, sem categoria. Dá para escolher as categorias em Movimentações.',
      ),
    ).toBeDefined();
    expect(await nubankAmounts(api)).toEqual([
      ['expense', '-89.90', ''],
      ['income', '6500.00', 'Salário'],
      ['expense', '-45.90', 'Padaria Pão Doce'],
    ]);

    await user.click(screen.getByRole('link', { name: 'Ver lançamentos' }));
    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toMatch(/^\?account=/);
  });

  it('says what the rules categorized and what is left', async () => {
    const { api, user } = await renderApp('/import', {
      seed: async (api) => {
        await seedAccounts(api);
        const { id } = await api.categories.create({ name: 'Padaria', kind: 'expense' });
        await api.categoryRules.create({ match: 'contains', text: 'padaria', categoryId: id });
      },
    });
    const preview = await previewStatement(user);
    await user.click(preview.getByRole('button', { name: 'Importar 2 lançamentos' }));

    expect(
      await screen.findByText('Estão em Nubank. As regras já categorizaram 1; 1 ficou para você.'),
    ).toBeDefined();
    const [rule] = await api.categoryRules.list();
    expect(rule?.appliedCount).toBe(1);
  });

  it('lets the person mark a possible duplicate, or unmark everything', async () => {
    const { api, user } = await renderApp('/import', { seed: seedAccounts });
    const preview = await previewStatement(user);

    await user.click(preview.getByRole('checkbox', { name: /Mercado/ }));
    expect(preview.getByRole('button', { name: 'Importar 3 lançamentos' })).toBeDefined();

    await user.click(preview.getByRole('checkbox', { name: 'Marcar todos' }));
    expect(boxes().every((box) => !box.checked)).toBe(true);
    expect(preview.getByRole('button', { name: 'Importar' })).toHaveProperty('disabled', true);
    expect(preview.getByText('Marque os lançamentos que quer importar.')).toBeDefined();

    await user.click(preview.getByRole('checkbox', { name: 'Marcar todos' }));
    await user.click(preview.getByRole('button', { name: 'Importar 3 lançamentos' }));

    expect(await screen.findByRole('heading', { name: '3 lançamentos importados' })).toBeDefined();
    expect(await nubankAmounts(api)).toHaveLength(4);
  });

  it('says which day a possible duplicate is from when it is another one', async () => {
    const { user } = await renderApp('/import', {
      seed: async (api) => {
        await seedAccounts(api);
        const [nubank] = (await api.accounts.list()).filter((item) => item.name === 'Nubank');
        await api.transactions.create({
          accountId: nubank?.id ?? '',
          kind: 'expense',
          date: '2026-11-01',
          amount: brl('-45.90'),
        });
      },
    });

    await previewStatement(user);

    expect(rows()?.map((text) => /igual ao de .*?2026/.exec(text ?? '')?.[0])).toEqual([
      'igual ao de 1 de nov. de 2026',
      undefined,
      // The purchase of the same day needs no day.
      undefined,
    ]);
    expect(boxes()[0]).toEqual({ checked: false, disabled: false });
  });

  it('shows imported rows as already imported in a later preview', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });
    let preview = await previewStatement(user);
    await user.click(preview.getByRole('button', { name: 'Importar 2 lançamentos' }));
    await user.click(await screen.findByRole('button', { name: 'Importar outro arquivo' }));

    preview = await previewStatement(user);

    expect(
      preview.getByText('3 lançamentos no arquivo: 2 já importados e 1 possível duplicata.'),
    ).toBeDefined();
    expect(preview.getByText(/^Já importados estão na conta/)).toBeDefined();
    expect(boxes()).toEqual([
      { checked: false, disabled: true },
      { checked: false, disabled: true },
      { checked: false, disabled: false },
    ]);
  });

  it('says when the whole file is already in the account', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });
    let preview = await previewStatement(user);
    await user.click(preview.getByRole('checkbox', { name: /Mercado/ }));
    await user.click(preview.getByRole('button', { name: 'Importar 3 lançamentos' }));
    await user.click(await screen.findByRole('button', { name: 'Importar outro arquivo' }));

    preview = await previewStatement(user);

    expect(preview.getByText('Todos os lançamentos do arquivo já estão na conta.')).toBeDefined();
    expect(preview.queryByRole('checkbox', { name: 'Marcar todos' })).toBeNull();
    expect(preview.queryByRole('button', { name: /^Importar/ })).toBeNull();
  });

  it('refuses rows imported since the preview, and saves none of them', async () => {
    const { api, user } = await renderApp('/import', { seed: seedAccounts });
    const preview = await previewStatement(user);
    // Imported meanwhile, say from another tab.
    const nubank = (await api.accounts.list()).find((account) => account.name === 'Nubank');
    await api.imports.create({
      accountId: nubank?.id ?? '',
      fileName: 'extrato.ofx',
      content: statement,
      rows: [{ index: 0 }],
    });

    await user.click(preview.getByRole('button', { name: 'Importar 2 lançamentos' }));

    expect((await preview.findByRole('alert')).textContent).toBe(
      'Um dos lançamentos marcados já foi importado. Escolha o arquivo de novo para ver a prévia atualizada.',
    );
    // The existing purchase and the row imported meanwhile; the salary was not saved alone.
    expect(await nubankAmounts(api)).toHaveLength(2);
  });
});

describe('ImportPage: transfers', () => {
  /** Money taken out at an ATM, and some put back. */
  const cashStatement = ofx([
    { date: '2026-11-07', amount: '-200.00', memo: 'Saque', id: 'synthetic-cash-1' },
    { date: '2026-11-08', amount: '50.00', memo: 'Depósito', id: 'synthetic-cash-2' },
    { date: '2026-11-09', amount: '-30.00', memo: 'Farmácia', id: 'synthetic-cash-3' },
  ]);

  async function previewCash(user: Awaited<ReturnType<typeof renderApp>>['user']) {
    await user.selectOptions(await screen.findByLabelText('Conta'), 'Nubank');
    await user.upload(screen.getByLabelText('Arquivo'), file(cashStatement));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    return within(await screen.findByRole('region', { name: 'Prévia' }));
  }

  const optionsOf = (select: HTMLElement) =>
    within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);

  it('offers each marked row as a transfer with another active account', async () => {
    const { user } = await renderApp('/import', {
      seed: async (api) => {
        await seedAccounts(api);
        const old = await api.accounts.create({ name: 'Antiga', type: 'savings' });
        await api.accounts.update(old.id, { archived: true });
      },
    });
    const preview = await previewCash(user);

    // Money leaving goes to the other account; money arriving comes from it.
    expect(optionsOf(preview.getByRole('combobox', { name: 'Lançar Saque como' }))).toEqual([
      'Despesa',
      'Transferência para Carteira',
    ]);
    expect(optionsOf(preview.getByRole('combobox', { name: 'Lançar Depósito como' }))).toEqual([
      'Receita',
      'Transferência de Carteira',
    ]);

    // An unmarked row is not imported, so there is nothing to choose.
    await user.click(preview.getByRole('checkbox', { name: /Saque/ }));
    expect(preview.queryByRole('combobox', { name: 'Lançar Saque como' })).toBeNull();
  });

  it('imports the rows chosen as transfers as transfers', async () => {
    const { api, user } = await renderApp('/import', { seed: seedAccounts });
    const preview = await previewCash(user);

    await user.selectOptions(
      preview.getByRole('combobox', { name: 'Lançar Saque como' }),
      'Transferência para Carteira',
    );
    await user.selectOptions(
      preview.getByRole('combobox', { name: 'Lançar Depósito como' }),
      'Transferência de Carteira',
    );
    await user.click(preview.getByRole('button', { name: 'Importar 3 lançamentos' }));
    await screen.findByRole('heading', { name: '3 lançamentos importados' });

    const accounts = await api.accounts.list();
    const names = new Map(accounts.map((account) => [account.id, account.name]));
    const { items } = await api.transactions.list({ from: '2026-11-07', to: '2026-11-09' });
    const saved = items.map((item) => [names.get(item.accountId), item.kind, item.amount.amount]);
    // Each transfer has a leg in both accounts; only the purchase is an expense.
    expect(saved.toSorted()).toEqual([
      ['Carteira', 'transfer', '-50.00'],
      ['Carteira', 'transfer', '200.00'],
      ['Nubank', 'expense', '-30.00'],
      ['Nubank', 'transfer', '-200.00'],
      ['Nubank', 'transfer', '50.00'],
    ]);
  });

  it("asks for the account that paid a card's bill before importing it", async () => {
    const { api, user } = await renderApp('/import', {
      seed: async (api) => {
        await api.accounts.create({ name: 'Nubank', type: 'checking' });
        await api.accounts.create({ name: 'Cartão', type: 'credit_card' });
      },
    });
    const bill = ofx([
      { date: '2026-11-04', amount: '-120.00', memo: 'Livraria', id: 'synthetic-card-1' },
      { date: '2026-11-10', amount: '120.00', memo: 'Pagamento recebido', id: 'synthetic-card-2' },
    ]);
    await user.selectOptions(await screen.findByLabelText('Conta'), 'Cartão');
    await user.upload(screen.getByLabelText('Arquivo'), file(bill));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    const preview = within(await screen.findByRole('region', { name: 'Prévia' }));
    const select = preview.getByRole<HTMLSelectElement>('combobox', {
      name: 'Lançar Pagamento recebido como',
    });

    expect(preview.getByText(/^Pagamento de fatura não é receita/)).toBeDefined();
    expect(optionsOf(select)).toEqual([
      'Escolha a conta que pagou',
      'Transferência de Nubank',
      'Receita',
    ]);
    expect(select.value).toBe('');

    await user.click(preview.getByRole('button', { name: 'Importar 2 lançamentos' }));

    expect(preview.getByRole('alert').textContent).toBe(
      'Escolha a outra conta do pagamento de fatura.',
    );
    expect(document.activeElement).toBe(select);
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect((await api.transactions.list()).items).toEqual([]);

    await user.selectOptions(select, 'Transferência de Nubank');
    expect(preview.queryByRole('alert')).toBeNull();
    await user.click(preview.getByRole('button', { name: 'Importar 2 lançamentos' }));
    await screen.findByRole('heading', { name: '2 lançamentos importados' });

    // The card's purchase is the only spending, and the payment is not income.
    const [november] = await api.reports.cashFlow({ from: '2026-11', to: '2026-11' });
    expect(november?.totals).toEqual([
      { currency: 'BRL', income: brl('0.00'), expenses: brl('-120.00') },
    ]);
  });

  it('imports a bill payment as income or an expense when the person says so', async () => {
    const { api, user } = await renderApp('/import', {
      seed: async (api) => {
        await api.accounts.create({ name: 'Nubank', type: 'checking' });
        await api.accounts.create({ name: 'Cartão', type: 'credit_card' });
      },
    });
    await user.selectOptions(await screen.findByLabelText('Conta'), 'Nubank');
    await user.upload(
      screen.getByLabelText('Arquivo'),
      file(ofx([{ date: '2026-11-10', amount: '-99.90', memo: 'Pagamento fatura celular' }])),
    );
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    await user.selectOptions(await screen.findByRole('combobox'), 'Despesa');
    await user.click(screen.getByRole('button', { name: 'Importar 1 lançamento' }));
    await screen.findByRole('heading', { name: '1 lançamento importado' });

    expect((await api.transactions.list()).items.map((item) => item.kind)).toEqual(['expense']);
  });

  it('offers no choice when there is no other account', async () => {
    const { user } = await renderApp('/import', {
      seed: (api) => api.accounts.create({ name: 'Nubank', type: 'checking' }),
    });

    await user.upload(await screen.findByLabelText('Arquivo'), file(cashStatement));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));

    expect(await screen.findByRole('button', { name: 'Importar 3 lançamentos' })).toBeDefined();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
