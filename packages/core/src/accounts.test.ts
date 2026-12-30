import { describe, expect, it } from 'vitest';
import { createAccountInput, updateAccountInput } from './accounts.ts';

describe('createAccountInput', () => {
  it('accepts a valid account and defaults the currency to BRL', () => {
    expect(createAccountInput.parse({ name: 'Nubank', type: 'checking' })).toEqual({
      name: 'Nubank',
      type: 'checking',
      currency: 'BRL',
    });
  });

  it('takes the days and limit of a credit card, and of nothing else', () => {
    const card = {
      closingDay: 3,
      dueDay: 12,
      limit: { amount: '15000', currency: 'BRL' as const },
    };
    const read = (fields: object) => createAccountInput.safeParse({ name: 'Nubank', ...fields });

    expect(read({ type: 'credit_card', card }).data?.card).toMatchObject({
      closingDay: 3,
      payFromAccountId: null,
    });
    expect(read({ type: 'checking', card }).error?.issues[0]?.path).toEqual(['card']);
    for (const wrong of [
      { closingDay: 0 },
      { dueDay: 32 },
      { limit: { amount: '-1', currency: 'BRL' } },
    ]) {
      expect(read({ type: 'credit_card', card: { ...card, ...wrong } }).success).toBe(false);
    }
  });

  it('trims the name', () => {
    expect(createAccountInput.parse({ name: '  Cartão Nubank ', type: 'credit_card' }).name).toBe(
      'Cartão Nubank',
    );
  });

  it('reads an opening balance into exact money', () => {
    const { openingBalance } = createAccountInput.parse({
      name: 'Cartão Nubank',
      type: 'credit_card',
      openingBalance: { date: '2026-12-01', amount: { amount: '-1338.67', currency: 'BRL' } },
    });

    expect(openingBalance?.date).toBe('2026-12-01');
    expect(openingBalance?.amount.toJSON()).toEqual({ amount: '-1338.67', currency: 'BRL' });
  });

  const withOpening = (openingBalance: unknown) => ({
    name: 'Nubank',
    type: 'checking',
    openingBalance,
  });

  it.each([
    ['an empty name', { name: '   ', type: 'checking' }],
    ['a name over 100 characters', { name: 'x'.repeat(101), type: 'checking' }],
    ['an unknown type', { name: 'Nubank', type: 'brokerage' }],
    ['an unsupported currency', { name: 'Nubank', type: 'checking', currency: 'USD' }],
    ['unknown fields', { name: 'Nubank', type: 'checking', balance: '100.00' }],
    ['a missing type', { name: 'Nubank' }],
    [
      'an opening balance without a date',
      withOpening({ amount: { amount: '100', currency: 'BRL' } }),
    ],
    [
      'an opening balance on a day that does not exist',
      withOpening({ date: '2026-02-30', amount: { amount: '100', currency: 'BRL' } }),
    ],
    [
      'an opening balance as a JSON number',
      withOpening({ date: '2026-12-01', amount: { amount: 100, currency: 'BRL' } }),
    ],
    [
      'an opening balance with more than 6 decimal places',
      withOpening({ date: '2026-12-01', amount: { amount: '0.0000001', currency: 'BRL' } }),
    ],
    [
      'unknown opening balance fields',
      withOpening({ date: '2026-12-01', amount: { amount: '1', currency: 'BRL' }, note: 'x' }),
    ],
  ])('rejects %s', (_, input) => {
    expect(createAccountInput.safeParse(input).success).toBe(false);
  });
});

describe('updateAccountInput', () => {
  it('accepts any subset of name, type and archived', () => {
    expect(updateAccountInput.parse({ archived: true })).toEqual({ archived: true });
    expect(updateAccountInput.parse({ name: ' Poupança ', type: 'savings' })).toEqual({
      name: 'Poupança',
      type: 'savings',
    });
  });

  it('rejects an empty change', () => {
    expect(updateAccountInput.safeParse({}).success).toBe(false);
  });

  it('does not allow changing the currency', () => {
    expect(updateAccountInput.safeParse({ currency: 'BRL' }).success).toBe(false);
  });
});
