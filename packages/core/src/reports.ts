import { z } from 'zod';
import { countDays } from './days.ts';
import { isoDate } from './inputs.ts';
import type { Currency, MoneyJSON } from './money.ts';
import { countMonths, isoMonth } from './months.ts';

// Reports are calculated from transactions whenever they are asked for, like balances.
// Income and expenses leave out transfers, which only move money between accounts, and
// opening balances, which are what accounts already held.

/** The most months one cash flow request covers: ten years. */
export const MAX_CASH_FLOW_MONTHS = 120;

/** Months from `from` to `to`, both included, such as "2026-07" to "2026-12". */
export const cashFlowQuery = z
  .strictObject({ from: isoMonth, to: isoMonth })
  .refine((query) => query.from <= query.to, {
    path: ['to'],
    message: 'Expected a month on or after "from"',
  })
  .refine((query) => countMonths(query.from, query.to) <= MAX_CASH_FLOW_MONTHS, {
    path: ['to'],
    message: `Expected at most ${MAX_CASH_FLOW_MONTHS} months`,
  });

/** One currency's income and expenses in a month. */
export interface CashFlowTotals {
  currency: Currency;
  /** Positive, or zero. */
  income: MoneyJSON;
  /** Negative like the expenses themselves, or zero. */
  expenses: MoneyJSON;
}

export interface CashFlowMonth {
  /** Such as "2026-12". */
  month: string;
  /** One entry per currency with income or expenses that month; none for a quiet month. */
  totals: CashFlowTotals[];
}

/** Expenses from `from` to `to`, both days included; all of them when left out. */
export const spendingQuery = z
  .strictObject({ from: isoDate.optional(), to: isoDate.optional() })
  .refine((query) => !(query.from && query.to && query.from > query.to), {
    path: ['to'],
    message: 'Expected a day on or after "from"',
  });

/** What was spent in one category, in one currency. */
export interface CategorySpending {
  /** Null for expenses without a category. */
  categoryId: string | null;
  /** The sum of its expenses, negative like them. */
  amount: MoneyJSON;
}

/** The most days one balance history covers: ten years. */
export const MAX_BALANCE_HISTORY_DAYS = 3660;

/**
 * The total balance of all accounts at the end of each day from `from` to `to`, both
 * included. Without `from`, it starts on the day of the first transaction, but at most
 * `MAX_BALANCE_HISTORY_DAYS` days before `to`.
 */
export const balanceHistoryQuery = z
  .strictObject({ from: isoDate.optional(), to: isoDate })
  .refine((query) => !(query.from && query.from > query.to), {
    path: ['to'],
    message: 'Expected a day on or after "from"',
  })
  .refine((query) => !query.from || countDays(query.from, query.to) <= MAX_BALANCE_HISTORY_DAYS, {
    path: ['to'],
    message: `Expected at most ${MAX_BALANCE_HISTORY_DAYS} days`,
  });

/** What all accounts held together at the end of one day. */
export interface BalancePoint {
  /** Such as "2026-12-13". */
  date: string;
  balance: MoneyJSON;
}

/** One currency's total balance, day by day. */
export interface BalanceHistory {
  currency: Currency;
  /** One point for every day asked for, oldest first. */
  points: BalancePoint[];
}

/** The most days one daily cash flow covers: ten years. */
export const MAX_DAILY_CASH_FLOW_DAYS = 3660;

/** Income and expenses day by day, from `from` to `to`, both days included. */
export const dailyCashFlowQuery = z
  .strictObject({ from: isoDate, to: isoDate })
  .refine((query) => query.from <= query.to, {
    path: ['to'],
    message: 'Expected a day on or after "from"',
  })
  .refine((query) => countDays(query.from, query.to) <= MAX_DAILY_CASH_FLOW_DAYS, {
    path: ['to'],
    message: `Expected at most ${MAX_DAILY_CASH_FLOW_DAYS} days`,
  });

export interface CashFlowDay {
  /** Such as "2026-12-29". */
  date: string;
  /** One entry per currency with income or expenses that day. */
  totals: CashFlowTotals[];
}

export interface DailyCashFlow {
  /**
   * The day of the first transaction of any kind, whatever the period asked for, or null when
   * there are none. A period from before it has nothing to be compared with.
   */
  firstDay: string | null;
  /** Oldest first. Days without income or expenses are left out. */
  days: CashFlowDay[];
}

export type DailyCashFlowQuery = z.input<typeof dailyCashFlowQuery>;
export type BalanceHistoryQuery = z.input<typeof balanceHistoryQuery>;
export type CashFlowQuery = z.input<typeof cashFlowQuery>;
export type SpendingQuery = z.input<typeof spendingQuery>;
