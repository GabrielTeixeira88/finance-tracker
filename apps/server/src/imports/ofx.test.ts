import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseOfx } from './ofx.ts';
import { cleanDescription, StatementError } from './statement.ts';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/synthetic/${name}`, import.meta.url), 'utf8');

/** The rows as plain values, for comparing. */
function rowsOf(text: string) {
  return parseOfx(text).rows.map(({ amount, ...row }) => ({
    ...row,
    amount: amount.toJSON().amount,
  }));
}

/** A one-statement OFX file around the given transactions, in the SGML form. */
function ofx(transactions: string, currency = 'BRL') {
  return `OFXHEADER:100\nDATA:OFXSGML\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>${currency}<BANKTRANLIST>${transactions}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
}

const transaction = (posted: string, amount: string, id = 'x-1') =>
  `<STMTTRN><DTPOSTED>${posted}<TRNAMT>${amount}<FITID>${id}<MEMO>Compra</STMTTRN>`;

function errorOf(work: () => unknown): StatementError {
  try {
    work();
  } catch (error) {
    if (error instanceof StatementError) return error;
    throw error;
  }
  throw new Error('Expected a StatementError');
}

describe('parseOfx', () => {
  it('reads a bank statement in the SGML form, with values left unclosed', () => {
    const statement = parseOfx(fixture('checking-sgml.ofx'));

    expect(statement.currency).toBe('BRL');
    expect(statement.skipped).toBe(1);
    expect(rowsOf(fixture('checking-sgml.ofx'))).toEqual([
      {
        date: '2026-11-03',
        amount: '-45.90',
        description: 'Compra no débito - Padaria Pão Doce',
        externalId: 'synthetic-checking-0001',
      },
      {
        date: '2026-11-05',
        amount: '6500.00',
        description: 'Transferência recebida pelo Pix - EMPRESA FICTÍCIA LTDA',
        externalId: 'synthetic-checking-0002',
      },
      {
        date: '2026-11-10',
        amount: '-1200.00',
        description: 'Pagamento de fatura',
        externalId: 'synthetic-checking-0003',
      },
      // The zero row in between is skipped.
      {
        date: '2026-11-15',
        amount: '-89.90',
        description: 'Compra no débito - Mercado Bom & Barato',
        externalId: 'synthetic-checking-0005',
      },
      {
        date: '2026-11-30',
        amount: '12.34',
        description: 'Rendimento da conta',
        externalId: 'synthetic-checking-0006',
      },
    ]);
  });

  it('reads a credit card statement in the XML form', () => {
    expect(rowsOf(fixture('card-xml.ofx'))).toEqual([
      {
        date: '2026-11-02',
        amount: '-32.50',
        // The same text in NAME and MEMO is said once.
        description: 'Cafeteria Grão Fino',
        externalId: 'synthetic-card-0001',
      },
      {
        date: '2026-11-04',
        amount: '-120.00',
        description: 'Livraria Página & Cia - Parcela 1/3',
        externalId: 'synthetic-card-0002',
      },
      {
        date: '2026-11-10',
        amount: '1200.00',
        description: 'Pagamento recebido',
        externalId: 'synthetic-card-0003',
      },
      {
        date: '2026-11-18',
        amount: '-59.99',
        description: 'Loja Online Fictícia - USD 11.00',
        externalId: 'synthetic-card-0004',
      },
    ]);
  });

  it('reads amounts written with a decimal comma or a plus sign', () => {
    const rows = rowsOf(
      ofx(transaction('20261201', '-45,90') + transaction('20261202', '+10.00', 'x-2')),
    );

    expect(rows.map((row) => row.amount)).toEqual(['-45.90', '10.00']);
  });

  it('keeps a row without an id, with no external id', () => {
    const text = ofx('<STMTTRN><DTPOSTED>20261201<TRNAMT>-5.00<MEMO>Sem id</STMTTRN>');

    expect(rowsOf(text)).toEqual([
      { date: '2026-12-01', amount: '-5.00', description: 'Sem id', externalId: null },
    ]);
  });

  it('refuses a file that is not OFX', () => {
    expect(errorOf(() => parseOfx('Data,Valor,Descrição\n01/12/2026,-5.00,Café')).code).toBe(
      'unknown_format',
    );
  });

  it('refuses a file without exactly one statement', () => {
    expect(errorOf(() => parseOfx('<OFX><SIGNONMSGSRSV1></SIGNONMSGSRSV1></OFX>')).code).toBe(
      'no_statement',
    );
    const two = ofx(transaction('20261201', '-1.00')).replace(
      '</BANKMSGSRSV1>',
      '<STMTTRNRS><STMTRS><CURDEF>BRL</STMTRS></STMTTRNRS></BANKMSGSRSV1>',
    );
    expect(errorOf(() => parseOfx(two)).code).toBe('several_statements');
  });

  it('refuses a statement in another currency, or none', () => {
    expect(errorOf(() => parseOfx(ofx(transaction('20261201', '-1.00'), 'USD'))).code).toBe(
      'unsupported_currency',
    );
    expect(errorOf(() => parseOfx(ofx(transaction('20261201', '-1.00'), ''))).code).toBe(
      'unsupported_currency',
    );
  });

  it.each([
    ['a day that does not exist', '20260230', '-1.00'],
    ['a missing day', '', '-1.00'],
    ['an amount that is not a number', '20261201', '12,345.67'],
    ['an amount with more decimal places than BRL', '20261201', '-1.001'],
  ])('refuses a row with %s, saying which row without its contents', (_, posted, amount) => {
    const error = errorOf(() =>
      parseOfx(ofx(transaction('20261130', '-2.00', 'ok') + transaction(posted, amount, 'bad'))),
    );

    expect(error).toMatchObject({ code: 'invalid_row', row: 2 });
    expect(error.message).not.toContain(amount);
    expect(error.message).not.toContain('Compra');
  });

  it('refuses an id that repeats an earlier row', () => {
    const text = ofx(
      transaction('20261201', '-1.00', 'same') +
        transaction('20261202', '-2.00', 'other') +
        transaction('20261203', '-3.00', 'same'),
    );

    expect(errorOf(() => parseOfx(text))).toMatchObject({ code: 'invalid_row', row: 3 });
  });

  it('refuses an id too long to keep whole', () => {
    const error = errorOf(() => parseOfx(ofx(transaction('20261201', '-1.00', 'x'.repeat(256)))));

    expect(error).toMatchObject({ code: 'invalid_row', row: 1 });
  });
});

describe('cleanDescription', () => {
  it('trims and makes runs of whitespace one space', () => {
    expect(cleanDescription('  Pix \n\t recebido  ')).toBe('Pix recebido');
  });

  it('cuts a long text to 200 characters, never through an emoji', () => {
    expect(cleanDescription('a'.repeat(250))).toHaveLength(200);
    // An emoji takes two UTF-16 units; cutting at 200 would split the one at 199 and 200.
    const cut = cleanDescription(`${'a'.repeat(199)}😀b`);
    expect(cut).toBe('a'.repeat(199));
  });
});
