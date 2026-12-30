import { CURRENCIES, formatMoney, MICROS_PER_UNIT, Money } from '@finance-tracker/core';

/** One of `parts` equal parts of `money`, in whole cents, rounded towards zero. */
export function partOf(money: Money, parts: number): Money {
  const cent = MICROS_PER_UNIT / 10n ** BigInt(CURRENCIES[money.currency].decimals);
  return Money.fromMicros((money.micros / BigInt(parts) / cent) * cent, money.currency);
}

/** An amount that says which way it went, such as "+R$ 50,00" or "-R$ 50,00". */
export function formatChange(money: Money, language: string): string {
  return `${money.isPositive() ? '+' : ''}${formatMoney(money, language)}`;
}
