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

  it('trims the name', () => {
    expect(createAccountInput.parse({ name: '  Cartão Nubank ', type: 'credit_card' }).name).toBe(
      'Cartão Nubank',
    );
  });

  it.each([
    ['an empty name', { name: '   ', type: 'checking' }],
    ['a name over 100 characters', { name: 'x'.repeat(101), type: 'checking' }],
    ['an unknown type', { name: 'Nubank', type: 'brokerage' }],
    ['an unsupported currency', { name: 'Nubank', type: 'checking', currency: 'USD' }],
    ['unknown fields', { name: 'Nubank', type: 'checking', balance: '100.00' }],
    ['a missing type', { name: 'Nubank' }],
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
