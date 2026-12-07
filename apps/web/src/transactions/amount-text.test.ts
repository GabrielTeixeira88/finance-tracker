import { Money, parseAmount } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { amountText } from './amount-text.ts';

const brl = (amount: string) => Money.parse(amount, 'BRL');

describe('amountText', () => {
  it('writes the amount for the form, in the given language', () => {
    expect(amountText(brl('1042.5'), 'pt-BR')).toBe('1.042,50');
    expect(amountText(brl('1042.5'), 'en')).toBe('1,042.50');
    expect(amountText(brl('-200.1'), 'pt-BR')).toBe('-200,10');
  });

  it('reads back to the same amount', () => {
    for (const amount of ['0', '0.01', '-200.10', '999999999.99']) {
      for (const language of ['pt-BR', 'en']) {
        expect(parseAmount(amountText(brl(amount), language), 'BRL')).toEqual(brl(amount));
      }
    }
  });
});
