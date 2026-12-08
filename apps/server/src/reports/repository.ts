import type { DatabaseSync } from 'node:sqlite';
import {
  type CashFlowMonth,
  type Currency,
  listMonths,
  Money,
  monthDays,
} from '@finance-tracker/core';

interface CashFlowRow {
  month: string;
  currency: string;
  income: bigint;
  expenses: bigint;
}

/**
 * Each month's income and expenses, per currency, from `from` to `to`. Every month in the
 * range is listed, oldest first, even one without transactions. Transfers and opening
 * balances are left out. SQLite adds the INTEGER micro-units exactly.
 */
export function cashFlow(
  db: DatabaseSync,
  { from, to }: { from: string; to: string },
): CashFlowMonth[] {
  const rows = db
    .prepare(
      `SELECT substr(date, 1, 7) AS month, currency,
              SUM(CASE WHEN kind = 'income' THEN amount_micros ELSE 0 END) AS income,
              SUM(CASE WHEN kind = 'expense' THEN amount_micros ELSE 0 END) AS expenses
       FROM "transaction"
       WHERE kind IN ('income', 'expense') AND date >= ? AND date <= ?
       GROUP BY month, currency
       ORDER BY month, currency`,
    )
    .all(monthDays(from).from, monthDays(to).to) as unknown as CashFlowRow[];

  return listMonths(from, to).map((month) => ({
    month,
    totals: rows
      .filter((row) => row.month === month)
      .map((row) => {
        // Only currencies the app knows are stored.
        const currency = row.currency as Currency;
        return {
          currency,
          income: Money.fromMicros(row.income, currency).toJSON(),
          expenses: Money.fromMicros(row.expenses, currency).toJSON(),
        };
      }),
  }));
}
