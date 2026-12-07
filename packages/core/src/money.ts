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
const MICRO_DIGITS = 6;
const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d{1,6}))?$/;

/** The largest magnitude that still fits in a signed 64-bit SQLite INTEGER column. */
export const MAX_MICROS = 2n ** 63n - 1n;

export class MoneyError extends Error {
  override name = 'MoneyError';
}

/** How Money travels over the API, e.g. `{ "amount": "1234.56", "currency": "BRL" }`. */
export interface MoneyJSON {
  amount: string;
  currency: Currency;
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

  /**
   * Reads an exact decimal string such as "1234.56" or "-0.5". Anything else is rejected,
   * including more than 6 decimal places, so an amount is never rounded silently.
   */
  static parse(amount: string, currency: Currency): Money {
    // Error messages leave the amount out so it cannot end up in logs.
    const match = DECIMAL_PATTERN.exec(amount);
    if (!match) {
      throw new MoneyError(
        'Amount must be a decimal string such as "1234.56", with at most 6 decimal places',
      );
    }
    const [, sign, whole = '0', fraction = ''] = match;
    const micros = BigInt(whole) * MICROS_PER_UNIT + BigInt(fraction.padEnd(MICRO_DIGITS, '0'));
    return new Money(sign === '-' ? -micros : micros, currency);
  }

  /** Adds up amounts that all share one currency. An empty list gives zero. */
  static sum(amounts: Iterable<Money>, currency: Currency): Money {
    let total = 0n;
    for (const amount of amounts) {
      if (amount.currency !== currency) {
        throw new MoneyError(`Cannot add ${amount.currency} to a ${currency} total`);
      }
      total += amount.micros;
    }
    return new Money(total, currency);
  }

  /** Reads the API format produced by `toJSON`. */
  static fromJSON(json: { amount: string; currency: string }): Money {
    if (!isCurrency(json.currency)) {
      throw new MoneyError('Unsupported currency');
    }
    return Money.parse(json.amount, json.currency);
  }

  plus(other: Money): Money {
    assertSameCurrency(this, other);
    return new Money(this.micros + other.micros, this.currency);
  }

  minus(other: Money): Money {
    assertSameCurrency(this, other);
    return new Money(this.micros - other.micros, this.currency);
  }

  negate(): Money {
    return new Money(-this.micros, this.currency);
  }

  abs(): Money {
    return this.isNegative() ? this.negate() : this;
  }

  /** Returns -1, 0 or 1, for sorting. Amounts in different currencies cannot be compared. */
  compare(other: Money): -1 | 0 | 1 {
    assertSameCurrency(this, other);
    if (this.micros === other.micros) return 0;
    return this.micros < other.micros ? -1 : 1;
  }

  /** True when both the amount and the currency match. */
  equals(other: Money): boolean {
    return this.currency === other.currency && this.micros === other.micros;
  }

  isZero(): boolean {
    return this.micros === 0n;
  }

  isPositive(): boolean {
    return this.micros > 0n;
  }

  isNegative(): boolean {
    return this.micros < 0n;
  }

  /** True when the amount has no more decimal places than its currency uses (2 for BRL). */
  fitsCurrencyDecimals(): boolean {
    const step = 10n ** BigInt(MICRO_DIGITS - CURRENCIES[this.currency].decimals);
    return this.micros % step === 0n;
  }

  /** The exact amount as a decimal string, with at least the currency's usual decimal places. */
  toDecimalString(): string {
    const negative = this.micros < 0n;
    const magnitude = negative ? -this.micros : this.micros;
    const whole = magnitude / MICROS_PER_UNIT;
    const fraction = (magnitude % MICROS_PER_UNIT)
      .toString()
      .padStart(MICRO_DIGITS, '0')
      .replace(/0+$/, '')
      .padEnd(CURRENCIES[this.currency].decimals, '0');
    return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
  }

  toJSON(): MoneyJSON {
    return { amount: this.toDecimalString(), currency: this.currency };
  }

  toString(): string {
    return `${this.toDecimalString()} ${this.currency}`;
  }

  /**
   * Blocks `+`, `-`, `<` and similar operators on Money. JavaScript would otherwise compare
   * or join the text forms and give wrong answers without an error. Use the methods instead.
   */
  [Symbol.toPrimitive](hint: string): string {
    if (hint === 'string') return this.toString();
    throw new MoneyError('Use Money methods for arithmetic and comparisons');
  }
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new MoneyError(`Cannot combine ${a.currency} with ${b.currency}`);
  }
}
