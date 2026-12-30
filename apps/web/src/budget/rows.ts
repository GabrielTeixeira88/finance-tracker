import { type CategoryBudget, Money } from '@finance-tracker/core';

/** A category's budget as the screens show it, with what was spent as a positive amount. */
export interface BudgetRow {
  categoryId: string;
  target: Money | null;
  carried: Money | null;
  rolloverSince: string | null;
  spent: Money;
  left: Money | null;
  /** What there was to spend: the target and what was carried. */
  available: Money | null;
  over: boolean;
}

export function toRow(budget: CategoryBudget): BudgetRow {
  const spent = Money.fromJSON(budget.spent).negate();
  const left = budget.left && Money.fromJSON(budget.left);
  return {
    categoryId: budget.categoryId,
    target: budget.target && Money.fromJSON(budget.target),
    carried: budget.carried && Money.fromJSON(budget.carried),
    rolloverSince: budget.rolloverSince,
    spent,
    left,
    available: left?.plus(spent) ?? null,
    over: left?.isNegative() ?? false,
  };
}

/** Compares how much of what was available is gone, exactly: a/b with c/d as a·d with c·b. */
function byShareUsed(a: BudgetRow, b: BudgetRow): number {
  // With nothing available, any spending is as far over as it gets.
  const atLeastOne = (row: BudgetRow) => (row.available?.isPositive() ? row.available.micros : 1n);
  const [x, y] = [atLeastOne(a), atLeastOne(b)];
  const difference = b.spent.micros * x - a.spent.micros * y;
  return difference > 0n ? 1 : difference < 0n ? -1 : 0;
}

/**
 * The categories worth listing: those over their target first, then the ones closest to it, and
 * last those without a target where something was spent.
 */
export function budgetRows(categories: CategoryBudget[]): BudgetRow[] {
  const rows = categories.map(toRow);
  const planned = rows.filter((row) => row.target !== null);
  const unplanned = rows.filter((row) => row.target === null && !row.spent.isZero());
  return [
    ...planned.toSorted((a, b) => Number(b.over) - Number(a.over) || byShareUsed(a, b)),
    ...unplanned.toSorted((a, b) => b.spent.compare(a.spent)),
  ];
}
