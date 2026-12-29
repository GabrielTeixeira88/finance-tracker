import { describe, expect, it } from 'vitest';
import { formatMoney, formatSignedAmount } from './format.ts';
import { MAX_MICROS, Money } from './money.ts';

const brl = (amount: string) => Money.parse(amount, 'BRL');
// Intl separates the symbol from the number with a no-break space.
const nbsp = ' ';

describe('formatMoney', () => {
  it('uses Brazilian formatting in Portuguese', () => {
    expect(formatMoney(brl('1234.56'), 'pt-BR')).toBe(`R$${nbsp}1.234,56`);
    expect(formatMoney(brl('-1234.56'), 'pt-BR')).toBe(`-R$${nbsp}1.234,56`);
    expect(formatMoney(brl('0'), 'pt-BR')).toBe(`R$${nbsp}0,00`);
  });

  it('uses English separators in English', () => {
    expect(formatMoney(brl('1234.56'), 'en')).toBe('R$1,234.56');
  });

  it('rounds half away from zero', () => {
    expect(formatMoney(brl('1.005'), 'pt-BR')).toBe(`R$${nbsp}1,01`);
    expect(formatMoney(brl('1.004999'), 'pt-BR')).toBe(`R$${nbsp}1,00`);
    expect(formatMoney(brl('-1.005'), 'pt-BR')).toBe(`-R$${nbsp}1,01`);
  });

  it('rounds the exact value only once', () => {
    // As a JavaScript number this becomes 999999999999.995, which would show as R$ 1.000.000.000.000,00.
    expect(formatMoney(brl('999999999999.994999'), 'pt-BR')).toBe(`R$${nbsp}999.999.999.999,99`);
  });

  it('formats the largest supported amount', () => {
    expect(formatMoney(Money.fromMicros(MAX_MICROS, 'BRL'), 'pt-BR')).toBe(
      `R$${nbsp}9.223.372.036.854,78`,
    );
  });
});

describe('formatSignedAmount', () => {
  it('writes the amount alone, with a sign unless it is zero', () => {
    expect(formatSignedAmount(brl('1234.56'), 'pt-BR')).toBe('+1.234,56');
    expect(formatSignedAmount(brl('-1234.5'), 'pt-BR')).toBe('-1.234,50');
    expect(formatSignedAmount(brl('0'), 'pt-BR')).toBe('0,00');
    expect(formatSignedAmount(brl('1234.56'), 'en')).toBe('+1,234.56');
  });

  it('rounds the exact value only once, half away from zero', () => {
    expect(formatSignedAmount(brl('1.005'), 'pt-BR')).toBe('+1,01');
    expect(formatSignedAmount(brl('999999999999.994999'), 'pt-BR')).toBe('+999.999.999.999,99');
  });
});
