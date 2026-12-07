import type { Money } from './money.ts';

const formatters = new Map<string, Intl.NumberFormat>();

/**
 * Formats money for display in the given language, such as "R$ 1.234,56" for pt-BR.
 *
 * Intl receives the exact decimal string, never a JavaScript number, so a value is rounded
 * only once: to the currency's usual decimal places, half away from zero (1.005 shows as
 * 1,01). Converting to a number first would round twice on large amounts.
 */
export function formatMoney(money: Money, locale: string): string {
  const key = `${locale}|${money.currency}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: money.currency,
      roundingMode: 'halfExpand',
    });
    formatters.set(key, formatter);
  }
  return formatter.format(money.toDecimalString() as `${number}`);
}
