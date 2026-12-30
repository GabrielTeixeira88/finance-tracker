import { describe, expect, it } from 'vitest';
import { Money } from './money.ts';
import {
  formatQuantity,
  hasSaneValue,
  parseQuantity,
  parseTypedQuantity,
  quantityInput,
  quantityText,
  unitPrice,
  valueAt,
} from './quantity.ts';

const brl = (amount: string) => Money.parse(amount, 'BRL');
const units = (text: string) => parseQuantity(text) ?? -1n;

describe('parseQuantity', () => {
  it.each(['0', '100', '3.42', '0.0421', '0.00000001', '9850.12345678'])('keeps %s', (text) => {
    expect(quantityText(units(text))).toBe(text);
  });

  it('drops needless zeros', () => {
    expect(quantityText(units('007.5000'))).toBe('7.5');
  });

  it.each(['', '-1', '1,5', '1e3', '.5', '0.000000001', '99999999999999'])(
    'refuses "%s"',
    (text) => {
      expect(parseQuantity(text)).toBeNull();
    },
  );
});

describe('quantityInput', () => {
  it('needs a quantity above zero', () => {
    expect(quantityInput.parse('0.5')).toBe(50_000_000n);
    expect(quantityInput.safeParse('0').success).toBe(false);
    expect(quantityInput.safeParse(5).success).toBe(false);
  });
});

describe('parseTypedQuantity', () => {
  it.each([
    ['1.500', 'pt-BR', '1500'],
    ['1.500', 'en', '1.5'],
    ['1,500', 'pt-BR', '1.5'],
    ['1,500', 'en', '1500'],
    ['1.234.567,89', 'pt-BR', '1234567.89'],
    ['0,0421', 'pt-BR', '0.0421'],
    ['0.0421', 'pt-BR', '0.0421'],
    ['0.500', 'pt-BR', '0.5'],
    [' 750 ', 'pt-BR', '750'],
    [',5', 'pt-BR', '0.5'],
  ])('reads "%s" in %s as %s', (text, locale, expected) => {
    expect(quantityText(parseTypedQuantity(text, locale) ?? -1n)).toBe(expected);
  });

  it.each(['', '0', '-5', '5,', '1,2,3', '1.23.456', '12.34,5', 'dez'])('refuses "%s"', (text) => {
    expect(parseTypedQuantity(text, 'pt-BR')).toBeNull();
  });
});

describe('formatQuantity', () => {
  it('formats exactly, without needless zeros', () => {
    expect(formatQuantity('1610', 'pt-BR')).toBe('1.610');
    expect(formatQuantity('0.0421', 'pt-BR')).toBe('0,0421');
    expect(formatQuantity('90000000000.12345678', 'en')).toBe('90,000,000,000.12345678');
  });
});

describe('valueAt', () => {
  it('rounds to the centavo, half up', () => {
    expect(valueAt(brl('63.44'), units('750')).toDecimalString()).toBe('47580.00');
    expect(valueAt(brl('16384.77'), units('3.42')).toDecimalString()).toBe('56035.91');
    expect(valueAt(brl('0.01'), units('0.5')).toDecimalString()).toBe('0.01');
    expect(valueAt(brl('0.01'), units('0.49')).toDecimalString()).toBe('0.00');
  });
});

describe('hasSaneValue', () => {
  it('refuses what could not be added up', () => {
    expect(hasSaneValue(brl('600000'), units('21000'))).toBe(false);
    expect(hasSaneValue(brl('600000'), units('10000'))).toBe(true);
    expect(hasSaneValue(brl('9000000000000'), units('0.00000001'))).toBe(false);
  });
});

describe('unitPrice', () => {
  it('keeps a millionth, enough to get the amount back', () => {
    const price = unitPrice(brl('100'), units('3'));
    expect(price.toDecimalString()).toBe('33.333333');
    expect(valueAt(price, units('3')).toDecimalString()).toBe('100.00');
  });
});
