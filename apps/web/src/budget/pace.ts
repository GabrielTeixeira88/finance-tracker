import {
  type FixedBillInMonth,
  listDays,
  Money,
  type MonthBudget,
  monthDays,
} from '@finance-tracker/core';

/** How this month's spending compares, day by day, with spreading the targets over it. */
export interface Pace {
  /** For every day of the month, what the plan would have spent by its end. */
  planned: Money[];
  /** For every day up to today, what was spent by its end. */
  spent: Money[];
  /** What the plan had for today less what was spent, or negative when spending is ahead. */
  under: Money;
  /** What the month would end with if spending goes on like this. */
  forecast: Money;
}

/**
 * Plans the month as the design does: a fixed bill counts whole on the day it is due, and the
 * rest of the targets spreads evenly, so paying the rent on the 8th is not overspending. The
 * forecast adds the bills still to pay and extends only the other spending. Bills count only in
 * categories with a target, like the spending they are compared with.
 */
export function budgetPace(budget: MonthBudget, bills: FixedBillInMonth[], today: string): Pace {
  const target = Money.fromJSON(budget.totals.target);
  const { currency } = target;
  const zero = Money.zero(currency);
  const { from, to } = monthDays(budget.month);
  const days = listDays(from, to);
  const planned = new Set(
    budget.categories.filter((category) => category.target).map(({ categoryId }) => categoryId),
  );
  const due = bills.flatMap((bill) =>
    bill.dueDate && bill.categoryId && planned.has(bill.categoryId)
      ? [{ date: bill.dueDate, amount: Money.fromJSON(bill.amount), payment: bill.payment }]
      : [],
  );
  const sum = (amounts: Money[]) => Money.sum(amounts, currency);
  const fixed = sum(due.map((bill) => bill.amount));
  // Bills above the targets leave nothing to spread.
  const spread = target.compare(fixed) > 0 ? target.minus(fixed) : zero;
  const share = (part: number, of: number, money: Money) =>
    Money.fromMicros((money.micros * BigInt(part)) / BigInt(of), currency);

  const plan = days.map((day, index) =>
    sum(due.filter(({ date }) => date <= day).map((bill) => bill.amount)).plus(
      share(index + 1, days.length, spread),
    ),
  );
  const spentUntil = (day: string) =>
    sum(
      budget.days
        .filter(({ date }) => date <= day)
        .map(({ spent }) => Money.fromJSON(spent).negate()),
    );
  const past = days.filter((day) => day <= today);
  const spent = past.map(spentUntil);
  const soFar = spent.at(-1) ?? zero;
  const paid = sum(
    due.flatMap(({ payment }) =>
      payment && payment.date <= today ? [Money.fromJSON(payment.amount).negate()] : [],
    ),
  );
  const toPay = sum(
    due.filter(({ payment }) => !payment || payment.date > today).map((bill) => bill.amount),
  );
  // A payment put in another category than its bill's is not part of what was spent here.
  const other = soFar.compare(paid) > 0 ? soFar.minus(paid) : zero;

  return {
    planned: plan,
    spent,
    under: (plan[past.length - 1] ?? zero).minus(soFar),
    forecast: soFar
      .plus(toPay)
      .plus(share(days.length - past.length, Math.max(1, past.length), other)),
  };
}
