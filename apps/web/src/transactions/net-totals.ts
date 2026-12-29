import { type Currency, Money, type Transaction } from '@finance-tracker/core';

/**
 * What the income and expenses among `transactions` add up to, in each currency they have.
 * Transfers and opening balances are neither, so they are left out.
 */
export function netTotals(transactions: Transaction[]): Money[] {
  const totals = new Map<Currency, Money>();
  for (const { kind, amount } of transactions) {
    if (kind !== 'income' && kind !== 'expense') continue;
    const money = Money.fromJSON(amount);
    totals.set(money.currency, totals.get(money.currency)?.plus(money) ?? money);
  }
  return [...totals.values()];
}
