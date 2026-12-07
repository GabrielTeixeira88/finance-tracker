import { describe, expect, it } from 'vitest';
import { type Currency, isCurrency, MAX_MICROS, Money, MoneyError } from './money.ts';

describe('Money.fromMicros', () => {
  it('keeps the exact integer amount and currency', () => {
    const money = Money.fromMicros(1_234_560_000n, 'BRL');

    expect(money.micros).toBe(1_234_560_000n);
    expect(money.currency).toBe('BRL');
  });

  it('accepts the full signed 64-bit range', () => {
    expect(Money.fromMicros(MAX_MICROS, 'BRL').micros).toBe(MAX_MICROS);
    expect(Money.fromMicros(-MAX_MICROS, 'BRL').micros).toBe(-MAX_MICROS);
  });

  it('rejects amounts that would not fit in the database', () => {
    expect(() => Money.fromMicros(MAX_MICROS + 1n, 'BRL')).toThrow(MoneyError);
    expect(() => Money.fromMicros(-MAX_MICROS - 1n, 'BRL')).toThrow(MoneyError);
  });

  it('rejects JavaScript numbers, which cannot hold money exactly', () => {
    expect(() => Money.fromMicros(1.5 as unknown as bigint, 'BRL')).toThrow(
      'Money must be created from a bigint',
    );
  });

  it('rejects unsupported currencies', () => {
    expect(() => Money.fromMicros(1n, 'XYZ' as Currency)).toThrow('Unsupported currency');
  });

  it('is immutable', () => {
    const money = Money.fromMicros(1n, 'BRL');

    expect(Object.isFrozen(money)).toBe(true);
  });
});

describe('Money.zero', () => {
  it('creates zero in the given currency', () => {
    expect(Money.zero('BRL')).toEqual(Money.fromMicros(0n, 'BRL'));
  });
});

describe('isCurrency', () => {
  it('recognizes supported currency codes only', () => {
    expect(isCurrency('BRL')).toBe(true);
    expect(isCurrency('brl')).toBe(false);
    expect(isCurrency('toString')).toBe(false);
    expect(isCurrency(undefined)).toBe(false);
  });
});

describe('Money.parse', () => {
  it.each([
    ['1234.56', 1_234_560_000n],
    ['42', 42_000_000n],
    ['-0.5', -500_000n],
    ['0.000001', 1n],
    ['-0', 0n],
    ['007.10', 7_100_000n],
    ['9223372036854.775807', MAX_MICROS],
  ])('reads "%s" exactly', (amount, micros) => {
    expect(Money.parse(amount, 'BRL').micros).toBe(micros);
  });

  it.each([
    '',
    ' 1',
    '1 ',
    '1,50',
    '1.234,56',
    '1.',
    '.5',
    '+1',
    '1e3',
    '1_000',
    '0x10',
    'NaN',
    'Infinity',
    '١٢٣',
  ])('rejects "%s"', (amount) => {
    expect(() => Money.parse(amount, 'BRL')).toThrow('Amount must be a decimal string');
  });

  it('rejects more than 6 decimal places instead of rounding', () => {
    expect(() => Money.parse('0.0000001', 'BRL')).toThrow(MoneyError);
  });

  it('rejects amounts beyond the supported range', () => {
    expect(() => Money.parse('9223372036854.775808', 'BRL')).toThrow('outside the supported range');
  });

  it('keeps the amount out of error messages', () => {
    expect(() => Money.parse('987,65', 'BRL')).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('987') }),
    );
  });
});

describe('Money#toDecimalString', () => {
  it.each([
    [1_234_560_000n, '1234.56'],
    [1_234_500_000n, '1234.50'],
    [42_000_000n, '42.00'],
    [0n, '0.00'],
    [-500_000n, '-0.50'],
    [1_234_567_000n, '1234.567'],
    [1n, '0.000001'],
    [MAX_MICROS, '9223372036854.775807'],
  ])('prints %s micros as "%s"', (micros, expected) => {
    expect(Money.fromMicros(micros, 'BRL').toDecimalString()).toBe(expected);
  });

  it('round-trips through parse', () => {
    for (const amount of ['1234.56', '-0.10', '0.000001', '1000000.00']) {
      expect(Money.parse(amount, 'BRL').toDecimalString()).toBe(amount);
    }
  });
});

describe('Money JSON', () => {
  it('serializes as a decimal string with its currency', () => {
    expect(JSON.stringify(Money.parse('1234.56', 'BRL'))).toBe(
      '{"amount":"1234.56","currency":"BRL"}',
    );
  });

  it('reads back what it wrote', () => {
    const money = Money.parse('-99.99', 'BRL');

    expect(Money.fromJSON(JSON.parse(JSON.stringify(money)))).toEqual(money);
  });

  it('rejects unsupported currencies', () => {
    expect(() => Money.fromJSON({ amount: '1.00', currency: 'XYZ' })).toThrow(
      'Unsupported currency',
    );
  });
});

describe('Money text conversion', () => {
  it('prints the amount and currency', () => {
    const money = Money.parse('10.5', 'BRL');

    expect(String(money)).toBe('10.50 BRL');
    expect(`${money}`).toBe('10.50 BRL');
  });

  it('blocks operators that would silently give wrong answers', () => {
    const ten = Money.parse('10', 'BRL') as unknown as number;
    const nine = Money.parse('9', 'BRL') as unknown as number;

    expect(() => ten + nine).toThrow('Use Money methods');
    expect(() => ten > nine).toThrow('Use Money methods');
  });
});
