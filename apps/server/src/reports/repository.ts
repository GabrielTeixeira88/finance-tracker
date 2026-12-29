import type { DatabaseSync } from 'node:sqlite';
import {
  addDays,
  type BalanceHistory,
  type CashFlowMonth,
  type CategorySpending,
  type Currency,
  listDays,
  listMonths,
  MAX_BALANCE_HISTORY_DAYS,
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

/**
 * The total balance of all accounts, archived ones included, at the end of each day from
 * `from` to `to`, per currency. Every kind of transaction counts, as in account balances:
 * transfers move money between accounts and leave the total as it was. Without `from`, the
 * history starts on the day of the first transaction, at most `MAX_BALANCE_HISTORY_DAYS` days
 * before `to`. With no transactions up to `to`, there is no history.
 */
export function balanceHistory(
  db: DatabaseSync,
  { from, to }: { from?: string | undefined; to: string },
): BalanceHistory[] {
  let start = from;
  if (start === undefined) {
    const first = db
      .prepare('SELECT MIN(date) AS date FROM "transaction" WHERE date <= ?')
      .get(to) as { date: string | null } | undefined;
    if (!first?.date) return [];
    const earliest = addDays(to, -(MAX_BALANCE_HISTORY_DAYS - 1));
    // biome-ignore lint/complexity/useMathMinMax: these are ISO days, compared as strings.
    start = first.date > earliest ? first.date : earliest;
  }

  const before = db
    .prepare(
      `SELECT currency, SUM(amount_micros) AS micros
       FROM "transaction" WHERE date < ?
       GROUP BY currency`,
    )
    .all(start) as unknown as { currency: string; micros: bigint }[];
  const changes = db
    .prepare(
      `SELECT date, currency, SUM(amount_micros) AS micros
       FROM "transaction" WHERE date >= ? AND date <= ?
       GROUP BY date, currency`,
    )
    .all(start, to) as unknown as { date: string; currency: string; micros: bigint }[];

  const currencies = [...new Set([...before, ...changes].map((row) => row.currency))].sort();
  const days = listDays(start, to);
  return currencies.map((code) => {
    // Only currencies the app knows are stored.
    const currency = code as Currency;
    const changeOn = new Map(
      changes.filter((row) => row.currency === code).map((row) => [row.date, row.micros]),
    );
    let micros = before.find((row) => row.currency === code)?.micros ?? 0n;
    return {
      currency,
      points: days.map((date) => {
        micros += changeOn.get(date) ?? 0n;
        return { date, balance: Money.fromMicros(micros, currency).toJSON() };
      }),
    };
  });
}
