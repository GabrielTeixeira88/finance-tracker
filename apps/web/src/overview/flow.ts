import { type Currency, type DailyCashFlow, Money } from '@finance-tracker/core';
import type { DateRange } from '../components/days-form.tsx';

export interface Flow {
  /** Positive, or zero. */
  income: Money;
  /** What went out, as a positive amount. */
  spent: Money;
}

/** What came in and went out between two days, both included, in one currency. */
export function flowIn(
  days: DailyCashFlow['days'],
  { from, to }: DateRange,
  currency: Currency,
): Flow {
  const totals = days
    .filter((day) => day.date >= from && day.date <= to)
    .flatMap((day) => day.totals)
    .filter((entry) => entry.currency === currency);
  return {
    income: Money.sum(
      totals.map((entry) => Money.fromJSON(entry.income)),
      currency,
    ),
    // Expenses are negative in the API, like the transactions they add up.
    spent: Money.sum(
      totals.map((entry) => Money.fromJSON(entry.expenses)),
      currency,
    ).negate(),
  };
}
