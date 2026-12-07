import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatMoney } from './format.ts';
import { MAX_MICROS, Money } from './money.ts';
import { parseAmount } from './parse-amount.ts';

const read = (text: string) => parseAmount(text, 'BRL')?.toDecimalString() ?? null;

describe('parseAmount', () => {
  it('reads Brazilian style', () => {
    expect(read('1.234,56')).toBe('1234.56');
    expect(read('1234,5')).toBe('1234.50');
    expect(read('1.234.567,89')).toBe('1234567.89');
    expect(read('0,05')).toBe('0.05');
    expect(read(',5')).toBe('0.50');
  });

  it('reads English style', () => {
    expect(read('1,234.56')).toBe('1234.56');
    expect(read('1234.5')).toBe('1234.50');
    expect(read('42')).toBe('42.00');
  });

  it('ignores spaces and the currency symbol, and keeps a minus sign', () => {
    expect(read(' R$ 1.234,56 ')).toBe('1234.56');
    expect(read('-R$ 0,50')).toBe('-0.50');
    expect(read('R$-42')).toBe('-42.00');
  });

  it('reads a last group of three digits as thousands, in either style', () => {
    expect(read('1.234')).toBe('1234.00');
    expect(read('1,234')).toBe('1234.00');
  });

  it.each([
    '',
    'R$',
    'abc',
    '42,',
    '1,2,3',
    '12.34.567',
    '1.234.56',
    '1,234,56',
    '0,123',
    '1.23.456',
    '--5',
    '5-',
    '4 2 x',
    '99999999999999999999',
  ])('refuses "%s"', (text) => {
    expect(read(text)).toBeNull();
  });

  it('reads back what formatMoney shows, in both languages', () => {
    const maxCents = MAX_MICROS / 10_000n;
    const cents = fc.bigInt({ min: -maxCents, max: maxCents });
    fc.assert(
      fc.property(cents, fc.constantFrom('pt-BR', 'en'), (value, locale) => {
        const money = Money.fromMicros(value * 10_000n, 'BRL');
        expect(parseAmount(formatMoney(money, locale), 'BRL')).toEqual(money);
      }),
    );
  });
});
