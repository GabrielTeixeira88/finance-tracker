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
