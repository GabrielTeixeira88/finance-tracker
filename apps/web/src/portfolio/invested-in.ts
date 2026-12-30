import { Money, type MoneyJSON, type Portfolio } from '@finance-tracker/core';

/** What an account's assets are worth, with the cash waiting in it. */
export function investedIn({ positions, cash }: Portfolio, accountId: string): MoneyJSON {
  const amounts = [
    ...positions.filter((position) => position.accountId === accountId).map(({ value }) => value),
    ...cash.filter((one) => one.accountId === accountId).map(({ balance }) => balance),
  ].map(Money.fromJSON);
  return Money.sum(amounts, amounts[0]?.currency ?? 'BRL').toJSON();
}
