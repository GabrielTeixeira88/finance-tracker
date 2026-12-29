import { z } from 'zod';
import { CURRENCIES, type Currency, Money, MoneyError } from './money.ts';

export const currencyCodes = Object.keys(CURRENCIES) as [Currency, ...Currency[]];

/**
 * Money as the API receives it, `{ "amount": "-42.50", "currency": "BRL" }`, read into an
 * exact Money. A JSON number is refused, because it may already have lost precision.
 */
export const moneyInput = z
  .strictObject({ amount: z.string(), currency: z.enum(currencyCodes) })
  .transform((value, ctx) => {
    try {
      return Money.parse(value.amount, value.currency);
    } catch (error) {
      if (!(error instanceof MoneyError)) throw error;
      ctx.addIssue({ code: 'custom', path: ['amount'], message: error.message });
      return z.NEVER;
    }
  });

/**
 * How large an amount is, such as "42.50", whatever its currency or sign, read into exact
 * micro-units.
 */
export const amountSize = z.string().transform((value, ctx) => {
  try {
    // Every currency has the same micro-units, so any of them reads the digits.
    const { micros } = Money.parse(value, 'BRL');
    if (micros >= 0n) return micros;
    ctx.addIssue({ code: 'custom', message: 'Expected an amount without a sign' });
  } catch (error) {
    if (!(error instanceof MoneyError)) throw error;
    ctx.addIssue({ code: 'custom', message: error.message });
  }
  return z.NEVER;
});

/**
 * A calendar day such as "2026-12-07", with no time or time zone. Impossible dates such as
 * "2026-02-30" are refused, and so are years outside 1900–2999, which are usually typos.
 */
export const isoDate = z.iso
  .date()
  .refine((value) => value >= '1900-01-01' && value <= '2999-12-31', {
    message: 'Expected a year between 1900 and 2999',
  });
