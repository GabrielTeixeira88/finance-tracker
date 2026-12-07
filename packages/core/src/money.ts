/** Currencies the app supports and how many decimal places each one shows. */
export const CURRENCIES = {
  BRL: { decimals: 2 },
} as const;

export type Currency = keyof typeof CURRENCIES;

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && Object.hasOwn(CURRENCIES, value);
}

/** Amounts are stored as integer micro-units: 1 real = 1,000,000 micros. */
export const MICROS_PER_UNIT = 1_000_000n;

/** The largest magnitude that still fits in a signed 64-bit SQLite INTEGER column. */
export const MAX_MICROS = 2n ** 63n - 1n;

export class MoneyError extends Error {
  override name = 'MoneyError';
}

/**
 * An exact amount of money in one currency. Immutable.
 *
 * The value is an integer count of micro-units held in a `bigint`, so it is never
 * rounded by floating-point arithmetic.
 */
export class Money {
  readonly micros: bigint;
  readonly currency: Currency;

  private constructor(micros: bigint, currency: Currency) {
    if (typeof micros !== 'bigint') {
      throw new MoneyError('Money must be created from a bigint count of micro-units');
    }
    if (micros > MAX_MICROS || micros < -MAX_MICROS) {
      throw new MoneyError('Amount is outside the supported range');
    }
    if (!isCurrency(currency)) {
      throw new MoneyError('Unsupported currency');
    }
    this.micros = micros;
    this.currency = currency;
    Object.freeze(this);
  }

  static fromMicros(micros: bigint, currency: Currency): Money {
    return new Money(micros, currency);
  }

  static zero(currency: Currency): Money {
    return new Money(0n, currency);
  }
}
