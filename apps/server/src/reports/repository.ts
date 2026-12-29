import type { DatabaseSync } from 'node:sqlite';
import {
  type CashFlowMonth,
  type CategorySpending,
  type Currency,
  type DailyCashFlow,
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

/**
 * Each day's income and expenses, per currency, from `from` to `to`, oldest first. Days without
 * either are left out, and so are transfers and opening balances, which only `firstDay` counts.
 */
export function dailyCashFlow(
  db: DatabaseSync,
  { from, to }: { from: string; to: string },
): DailyCashFlow {
  const first = db.prepare('SELECT MIN(date) AS day FROM "transaction"').get() as {
    day: string | null;
  };
  const rows = db
    .prepare(
      `SELECT date, currency,
              SUM(CASE WHEN kind = 'income' THEN amount_micros ELSE 0 END) AS income,
              SUM(CASE WHEN kind = 'expense' THEN amount_micros ELSE 0 END) AS expenses
       FROM "transaction"
       WHERE kind IN ('income', 'expense') AND date >= ? AND date <= ?
       GROUP BY date, currency
       ORDER BY date, currency`,
    )
    .all(from, to) as unknown as {
    date: string;
    currency: string;
    income: bigint;
    expenses: bigint;
  }[];

  const days: DailyCashFlow['days'] = [];
  for (const row of rows) {
    // Only currencies the app knows are stored.
    const currency = row.currency as Currency;
    const totals = {
      currency,
      income: Money.fromMicros(row.income, currency).toJSON(),
      expenses: Money.fromMicros(row.expenses, currency).toJSON(),
    };
    const last = days.at(-1);
    if (last?.date === row.date) last.totals.push(totals);
    else days.push({ date: row.date, totals: [totals] });
  }
  return { firstDay: first.day, days };
}

/**
 * What was spent in each category from `from` to `to`, per currency, most spent first.
 * Expenses without a category are grouped together, with a null `categoryId`. Archived
 * categories still count, since their expenses happened.
 */
export function spending(
  db: DatabaseSync,
  { from, to }: { from?: string | undefined; to?: string | undefined },
): CategorySpending[] {
  const rows = db
    .prepare(
      `SELECT category_id, currency, SUM(amount_micros) AS micros
       FROM "transaction"
       WHERE kind = 'expense'
         AND (:from IS NULL OR date >= :from) AND (:to IS NULL OR date <= :to)
       GROUP BY category_id, currency
       ORDER BY micros, category_id IS NULL, category_id`,
    )
    .all({ from: from ?? null, to: to ?? null }) as unknown as {
    category_id: string | null;
    currency: string;
    micros: bigint;
  }[];
  return rows.map((row) => ({
    categoryId: row.category_id,
    amount: Money.fromMicros(row.micros, row.currency as Currency).toJSON(),
  }));
}
