import { z } from 'zod';
import { moneyInput } from './inputs.ts';
import { CURRENCIES, type Currency, type MoneyJSON } from './money.ts';

// A budget is what someone plans to spend in each expense category in a month. It does not
// depend on what is in the accounts, and setting one never creates a transaction.

/** The currency budgets are in. Spending in any other one is left out of them. */
export const BUDGET_CURRENCY: Currency = 'BRL';

/**
 * Which months a target is for: `onward`, from that month until one with a newer target, or
 * `only`, that month alone.
 */
export const BUDGET_SCOPES = ['onward', 'only'] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];

/** The most categories one request can change. */
export const MAX_BUDGET_CHANGES = 500;

/** One category's plan for a month and what happened to it. */
export interface CategoryBudget {
  categoryId: string;
  /** What is planned to be spent, zero or more. Null without a target. */
  target: MoneyJSON | null;
  /** True when the target is for this month alone. */
  onlyThisMonth: boolean;
  /** The month leftovers started adding up, or null when they don't this month. */
  rolloverSince: string | null;
  /** What earlier months left over, or negative when they went over. Null without a rollover. */
  carried: MoneyJSON | null;
  /** The sum of the month's expenses, negative like them, or zero. */
  spent: MoneyJSON;
  /** The target and what was carried, less what was spent. Null without a target. */
  left: MoneyJSON | null;
}

/** The month as a whole. Only categories with a target count in `target`, `spent` and `left`. */
export interface BudgetTotals {
  target: MoneyJSON;
  spent: MoneyJSON;
  /** The target less what was spent, without what was carried, which is in `carried`. */
  left: MoneyJSON;
  carried: MoneyJSON;
  /** Spent in categories without a target, or without a category. Negative, or zero. */
  spentOutside: MoneyJSON;
}

export interface MonthBudget {
  /** Such as "2026-12". */
  month: string;
  /** Every active expense category, and archived ones with spending that month, by name. */
  categories: CategoryBudget[];
  /** Expenses without a category. Negative, or zero. */
  uncategorized: MoneyJSON;
  totals: BudgetTotals;
  /** What `totals.spent` is made of, oldest first. Days without spending are left out. */
  days: BudgetDay[];
}

/** One day's spending in categories with a target. */
export interface BudgetDay {
  date: string;
  /** Negative like the expenses. */
  spent: MoneyJSON;
}

const target = moneyInput.superRefine((money, ctx) => {
  if (money.currency !== BUDGET_CURRENCY) {
    ctx.addIssue({
      code: 'custom',
      path: ['currency'],
      message: `Budgets are in ${BUDGET_CURRENCY}`,
    });
  }
  if (money.isNegative()) {
    ctx.addIssue({ code: 'custom', path: ['amount'], message: 'A target cannot be negative' });
  }
  if (!money.fitsCurrencyDecimals()) {
    const { decimals } = CURRENCIES[money.currency];
    ctx.addIssue({
      code: 'custom',
      path: ['amount'],
      message: `${money.currency} amounts have at most ${decimals} decimal places`,
    });
  }
});

const categoryChange = z
  .strictObject({
    categoryId: z.string().min(1),
    /** Null for no target. Left out, the target stays as it is. */
    target: target.nullable().optional(),
    /** Whether what is left over goes to the next month. Left out, it stays as it is. */
    rollover: z.boolean().optional(),
  })
  .refine((change) => change.target !== undefined || change.rollover !== undefined, {
    message: 'Provide a target, a rollover or both',
  });

/** Changes to a month's budget. Either all of them are saved or none is. */
export const updateBudgetInput = z
  .strictObject({
    scope: z.enum(BUDGET_SCOPES),
    categories: z.array(categoryChange).min(1).max(MAX_BUDGET_CHANGES),
  })
  .superRefine(({ categories }, ctx) => {
    const seen = new Set<string>();
    for (const [index, { categoryId }] of categories.entries()) {
      if (seen.has(categoryId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['categories', index, 'categoryId'],
          message: 'Each category can appear once',
        });
      }
      seen.add(categoryId);
    }
  });

export type UpdateBudgetInput = z.input<typeof updateBudgetInput>;
export type BudgetChanges = z.output<typeof updateBudgetInput>;
