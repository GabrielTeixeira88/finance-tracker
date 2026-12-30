import { z } from 'zod';
import { CURRENCIES, MAX_MICROS, MICROS_PER_UNIT, Money } from './money.ts';

// How much of an asset someone holds: 100 shares, 3.42 bonds or 0.0421 bitcoin. Like money, it
// is an integer count of a small unit in a `bigint`, never a floating-point number.

/** Enough for one satoshi, the smallest part of a bitcoin, and for any fund's units. */
const DECIMALS = 8;
export const UNITS_PER_ONE = 10n ** BigInt(DECIMALS);
/** Like amounts, quantities must fit in a signed 64-bit SQLite INTEGER column. */
const MAX_UNITS = MAX_MICROS;

/** Reads an exact decimal string without a sign, such as "0.0421", or returns null. */
export function parseQuantity(text: string): bigint | null {
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(text);
  if (!match) return null;
  const [, whole = '0', fraction = ''] = match;
  const units = BigInt(whole) * UNITS_PER_ONE + BigInt(fraction.padEnd(DECIMALS, '0'));
  return units <= MAX_UNITS ? units : null;
}

/** The exact decimal string, without needless zeros, such as "100" or "0.0421". */
export function quantityText(units: bigint): string {
  const digits = units.toString().padStart(DECIMALS + 1, '0');
  const fraction = digits.slice(-DECIMALS).replace(/0+$/, '');
  return `${digits.slice(0, -DECIMALS)}${fraction && `.${fraction}`}`;
}

/** How quantities travel over the API: a decimal string above zero, such as "0.0421". */
export const quantityInput = z.string().transform((text, ctx) => {
  const units = parseQuantity(text);
  if (units !== null && units > 0n) return units;
  ctx.addIssue({
    code: 'custom',
    message: 'Expected a decimal string above zero, with at most 8 decimal places',
  });
  return z.NEVER;
});

const formatters = new Map<string, Intl.NumberFormat>();

/** Formats a quantity from the API for display, such as "1.250,5" for pt-BR. */
export function formatQuantity(quantity: string, locale: string): string {
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: DECIMALS });
    formatters.set(locale, formatter);
  }
  // Like formatMoney, Intl receives the exact decimal string.
  return formatter.format(quantity as `${number}`);
}

/**
 * Reads a quantity the way people type it in a language: "1.500" is one thousand five hundred in
 * Portuguese and one and a half in English. Returns null when it is not clearly one, or is zero.
 */
export function parseTypedQuantity(text: string, locale: string): bigint | null {
  const decimal = new Intl.NumberFormat(locale).format(1.5).charAt(1);
  const group = decimal === ',' ? '.' : ',';
  const compact = text.replace(/\s/g, '');
  const parts = compact.split(decimal);
  let whole = parts[0] ?? '';
  let fraction = parts[1];
  if (parts.length > 2 || (fraction !== undefined && !/^\d+$/.test(fraction))) return null;
  if (whole.includes(group)) {
    const groups = whole.split(group);
    if (
      /^[1-9]\d{0,2}$/.test(groups[0] ?? '') &&
      groups.slice(1).every((one) => /^\d{3}$/.test(one))
    ) {
      whole = groups.join('');
    } else if (groups.length === 2 && fraction === undefined) {
      // Not thousands, as in "0.0421", so it can only be the other decimal separator.
      [whole = '', fraction] = groups;
    } else {
      return null;
    }
  }
  const units = parseQuantity(`${whole || '0'}${fraction === undefined ? '' : `.${fraction}`}`);
  return units !== null && units > 0n ? units : null;
}

/** Divides two amounts that are not negative, rounding half up. */
function divide(value: bigint, by: bigint): bigint {
  return (value * 2n + by) / (by * 2n);
}

/** What a quantity is worth at a price, rounded to the currency's decimal places. */
export function valueAt(price: Money, units: bigint): Money {
  const smallest = MICROS_PER_UNIT / 10n ** BigInt(CURRENCIES[price.currency].decimals);
  const micros = divide(price.micros * units, UNITS_PER_ONE * smallest) * smallest;
  return Money.fromMicros(micros, price.currency);
}

/**
 * The most that one of an asset, or a position in it, may be worth. A thousand positions like that
 * still add up to an amount that can be stored.
 */
const MAX_WORTH = MAX_MICROS / 1000n;

/** Whether an amount for a quantity gives a price per unit that is not absurdly high. */
export function hasSanePrice(amount: Money, units: bigint): boolean {
  return units > 0n && (amount.micros * UNITS_PER_ONE) / units < MAX_WORTH;
}

/** Whether a quantity at a price is worth an amount that is not absurdly high. */
export function hasSaneValue(price: Money, units: bigint): boolean {
  return price.micros < MAX_WORTH && (price.micros * units) / UNITS_PER_ONE < MAX_WORTH;
}

/** What each one cost, to a millionth of the currency's unit. */
export function unitPrice(amount: Money, units: bigint): Money {
  return Money.fromMicros(divide(amount.micros * UNITS_PER_ONE, units), amount.currency);
}
