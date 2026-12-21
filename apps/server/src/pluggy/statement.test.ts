import { describe, expect, it } from 'vitest';
import { StatementError } from '../imports/statement.ts';
import type { PluggyAccount, PluggyTransaction } from './client.ts';
import { fakeTransaction } from './fake-client.ts';
import { pluggyStatement, transactionDay } from './statement.ts';

const checking: PluggyAccount = {
  id: 'account-1',
  itemId: 'item-1',
  kind: 'bank',
  name: 'Conta Fictícia',
  number: null,
  currency: 'BRL',
};
const card: PluggyAccount = { ...checking, id: 'account-2', kind: 'credit_card' };

function transaction(fields: Partial<PluggyTransaction> & { amount: string }): PluggyTransaction {
  return fakeTransaction({
    id: `t-${fields.amount}`,
    date: '2026-11-10T00:00:00.000Z',
    ...fields,
  });
}

/** Each row as [date, amount, description, id, pending]. */
function rowsOf(account: PluggyAccount, transactions: PluggyTransaction[]) {
  return pluggyStatement(account, transactions).rows.map((row) => [
    row.date,
    row.amount.toDecimalString(),
    row.description,
    row.externalId,
    row.pending,
  ]);
}

function errorOf(run: () => unknown): StatementError {
  try {
    run();
  } catch (error) {
    if (error instanceof StatementError) return error;
    throw error;
  }
  throw new Error('Expected a StatementError');
}

describe('transactionDay', () => {
  it('takes a plain date, written as midnight UTC, as it is', () => {
    expect(transactionDay('2026-11-03T00:00:00.000Z')).toBe('2026-11-03');
    expect(transactionDay('2026-11-03T00:00:00Z')).toBe('2026-11-03');
  });

  it('takes any other time as the day it was in São Paulo', () => {
    expect(transactionDay('2026-11-05T13:12:44.000Z')).toBe('2026-11-05');
    // 01:30 UTC is still the evening before in São Paulo.
    expect(transactionDay('2026-11-06T01:30:00.000Z')).toBe('2026-11-05');
    expect(transactionDay('2026-11-06T02:59:59-03:00')).toBe('2026-11-06');
  });

  it('refuses what is not a timestamp', () => {
    expect(transactionDay('')).toBeNull();
    expect(transactionDay('2026-11-31T00:00:00.000Z')).toBeNull();
    expect(transactionDay('ontem')).toBeNull();
    expect(transactionDay('2026-11-06')).toBeNull();
  });
});

describe('pluggyStatement', () => {
  it('turns bank account transactions into rows, oldest first', () => {
    const rows = rowsOf(checking, [
      transaction({
        id: 'b',
        date: '2026-11-05T13:12:44.000Z',
        amount: '6500',
        description: '  Salário   de novembro ',
      }),
      transaction({
        id: 'a',
        date: '2026-11-03T00:00:00.000Z',
        amount: '-45.9',
        description: 'Padaria',
      }),
      transaction({ id: 'c', date: '2026-11-05T00:00:00.000Z', amount: '-10', description: '' }),
    ]);

    expect(rows).toEqual([
      ['2026-11-03', '-45.90', 'Padaria', 'a', false],
      // Same day: Pluggy's order is kept.
      ['2026-11-05', '6500.00', 'Salário de novembro', 'b', false],
      ['2026-11-05', '-10.00', '', 'c', false],
    ]);
  });

  it('flips card amounts, so charges go out and payments come in', () => {
    const rows = rowsOf(card, [
      transaction({ id: 'charge', amount: '75.0' }),
      transaction({ id: 'payment', amount: '-150.0' }),
    ]);

    expect(rows.map((row) => [row[3], row[1]])).toEqual([
      ['charge', '-75.00'],
      ['payment', '150.00'],
    ]);
  });

  it('keeps whether a transaction is pending', () => {
    const rows = rowsOf(card, [transaction({ amount: '89.9', pending: true })]);

    expect(rows[0]?.[4]).toBe(true);
  });

  it('leaves out and counts zero amounts', () => {
    const statement = pluggyStatement(checking, [
      transaction({ amount: '0' }),
      transaction({ amount: '-0.00' }),
      transaction({ amount: '1.00' }),
    ]);

    expect(statement.rows).toHaveLength(1);
    expect(statement.skipped).toBe(2);
    expect(statement.currency).toBe('BRL');
  });

  it("takes a foreign purchase at its amount in the account's currency", () => {
    const rows = rowsOf(card, [
      transaction({ id: 'usd', amount: '20', currency: 'USD', amountInAccountCurrency: '108.46' }),
      // Without a currency, the amount is in the account's.
      transaction({ id: 'plain', amount: '20', currency: null }),
    ]);

    expect(rows.map((row) => [row[3], row[1]])).toEqual([
      ['usd', '-108.46'],
      ['plain', '-20.00'],
    ]);
  });

  it.each([
    ['108.4649', '-108.46'],
    ['108.465', '-108.47'],
    ['298.19000000000005', '-298.19'],
    ['108', '-108.00'],
    ['-0.995', '1.00'],
  ])('rounds a converted amount of %s to the cent', (converted, amount) => {
    const rows = rowsOf(card, [
      transaction({ amount: '20', currency: 'USD', amountInAccountCurrency: converted }),
    ]);

    expect(rows[0]?.[1]).toBe(amount);
  });

  it('leaves out and counts foreign purchases Pluggy has not converted', () => {
    const statement = pluggyStatement(card, [
      transaction({ id: 'usd', amount: '20', currency: 'USD' }),
      transaction({ id: 'brl', amount: '20' }),
    ]);

    expect(statement.rows.map((row) => row.externalId)).toEqual(['brl']);
    expect(statement.unconverted).toBe(1);
    expect(statement.skipped).toBe(0);
  });

  it('refuses an account in a currency the app does not support', () => {
    expect(errorOf(() => pluggyStatement({ ...checking, currency: 'USD' }, [])).code).toBe(
      'unsupported_currency',
    );
  });

  it.each([
    ['a date', { date: 'ontem', amount: '1' }],
    ['an amount', { amount: '12,50' }],
    ['more decimals than the currency has', { amount: '0.001' }],
    ['too long an id', { amount: '1', id: 'x'.repeat(256) }],
  ])('refuses a transaction with an invalid %s, naming its position only', (_, fields) => {
    const error = errorOf(() =>
      pluggyStatement(checking, [transaction({ amount: '1' }), transaction(fields)]),
    );

    expect(error.code).toBe('invalid_row');
    expect(error.row).toBe(2);
    expect(error.message).not.toContain('Compra');
  });

  it('refuses two transactions with the same id, since rows are chosen by it', () => {
    const twice = [
      transaction({ amount: '1', id: 't-1' }),
      transaction({ amount: '2', id: 't-1' }),
    ];

    const error = errorOf(() => pluggyStatement(checking, twice));

    expect(error.code).toBe('invalid_row');
    expect(error.row).toBe(2);
  });
});
