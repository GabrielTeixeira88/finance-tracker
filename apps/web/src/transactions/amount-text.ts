import { CURRENCIES, type Money } from '@finance-tracker/core';

/**
 * An amount as the form shows it for editing, without the currency symbol: "1.042,50" in
 * Portuguese, "1,042.50" in English. parseAmount reads it back to the same value.
 */
export function amountText(money: Money, language: string): string {
  const { decimals } = CURRENCIES[money.currency];
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    roundingMode: 'halfExpand',
  }).format(money.toDecimalString() as `${number}`);
}
