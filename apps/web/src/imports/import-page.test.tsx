import { MAX_IMPORT_FILE_BYTES } from '@finance-tracker/core';
import { openTestApp } from '@finance-tracker/server/test-support';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';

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

/** Each listed row's text, with Intl's no-break spaces made plain. */
function rows() {
  return within(screen.getByRole('region', { name: 'Prévia' }))
    .getAllByRole('listitem')
    .map((row) => row.textContent?.replaceAll(' ', ' '));
}

describe('ImportPage', () => {
  it('is reachable from the menu', async () => {
    const { router, user } = await renderApp();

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
    expect(router.state.location.pathname).toBe('/accounts');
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
      within(preview).getByText('3 transações no arquivo: 2 novas e 1 possível duplicata.'),
    ).toBeDefined();
    expect(within(preview).getByText('1 transação com valor zero ficou de fora.')).toBeDefined();
    // Only the statuses the file has are explained.
    expect(within(preview).getByText(/^Possíveis duplicatas têm/)).toBeDefined();
    expect(within(preview).queryByText(/^Já importadas estão/)).toBeNull();
    expect(rows()).toEqual([
      'Padaria Pão Doce3 de nov. de 2026-R$ 45,90',
      'Salário5 de nov. de 2026+R$ 6.500,00',
      'Mercado15 de nov. de 2026Possível duplicata-R$ 89,90',
    ]);
  });

  it('goes back to choose another file', async () => {
    const { user } = await renderApp('/import', { seed: seedAccounts });
    await user.selectOptions(await screen.findByLabelText('Conta'), 'Carteira');
    await user.upload(screen.getByLabelText('Arquivo'), file(statement));
    await user.click(screen.getByRole('button', { name: 'Ver prévia' }));
    // Nothing in the wallet matches.
    expect(await screen.findByText('3 transações no arquivo: 3 novas.')).toBeDefined();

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
    expect(screen.getByText('O arquivo não tem transações.')).toBeDefined();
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

    expect(await screen.findByText('Nenhum arquivo escolhido')).toBeDefined();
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
        'A transação 2 do arquivo não pôde ser lida. Exporte o arquivo de novo.',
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
