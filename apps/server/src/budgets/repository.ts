import type { DatabaseSync } from 'node:sqlite';
import {
  addMonths,
  BUDGET_CURRENCY,
  type BudgetChanges,
  type BudgetDay,
  type BudgetScope,
  type CategoryBudget,
  listMonths,
  Money,
  type MonthBudget,
  monthDays,
} from '@finance-tracker/core';
import { transaction } from '../db/transaction.ts';
import { AppError } from '../errors.ts';

interface TargetRow {
  category_id: string;
  month: string;
  only_month: bigint;
  amount_micros: bigint | null;
}

const money = (micros: bigint) => Money.fromMicros(micros, BUDGET_CURRENCY).toJSON();

/** Finds each category's target in any month up to `lastMonth`. */
function targetsUntil(db: DatabaseSync, lastMonth: string) {
  const rows = db
    .prepare(
      `SELECT category_id, month, only_month, amount_micros FROM budget_target
       WHERE currency = ? AND month <= ?
       ORDER BY category_id, month`,
    )
    .all(BUDGET_CURRENCY, lastMonth) as unknown as TargetRow[];
  const byCategory = Map.groupBy(rows, (row) => row.category_id);

  return (categoryId: string, month: string): { micros: bigint | null; only: boolean } => {
    const targets = byCategory.get(categoryId) ?? [];
    const only = targets.find((row) => row.only_month === 1n && row.month === month);
    // Oldest first, so the last one that has started is the one that holds.
    const row = only ?? targets.findLast((row) => row.only_month === 0n && row.month <= month);
    return { micros: row?.amount_micros ?? null, only: only !== undefined };
  };
}

/** Finds what each category spent in any month of the range, as a negative number or zero. */
function spendingBetween(db: DatabaseSync, from: string, to: string) {
  const rows = db
    .prepare(
      `SELECT category_id, substr(date, 1, 7) AS month, SUM(amount_micros) AS micros
       FROM "transaction"
       WHERE kind = 'expense' AND currency = ? AND date >= ? AND date <= ?
       GROUP BY category_id, month`,
    )
    .all(BUDGET_CURRENCY, monthDays(from).from, monthDays(to).to) as unknown as {
    category_id: string | null;
    month: string;
    micros: bigint;
  }[];
  const key = (categoryId: string | null, month: string) => `${month} ${categoryId ?? ''}`;
  const spent = new Map(rows.map((row) => [key(row.category_id, row.month), row.micros]));
  return (categoryId: string | null, month: string) => spent.get(key(categoryId, month)) ?? 0n;
}

/** What was spent each day of a month in the categories given, oldest day first. */
function spendingByDay(db: DatabaseSync, month: string, categoryIds: Set<string>): BudgetDay[] {
  const { from, to } = monthDays(month);
  const rows = db
    .prepare(
      `SELECT date, category_id, SUM(amount_micros) AS micros FROM "transaction"
       WHERE kind = 'expense' AND currency = ? AND date >= ? AND date <= ?
         AND category_id IS NOT NULL
       GROUP BY date, category_id
       ORDER BY date`,
    )
    .all(BUDGET_CURRENCY, from, to) as unknown as {
    date: string;
    category_id: string;
    micros: bigint;
  }[];
  const days = new Map<string, bigint>();
  for (const { date, category_id, micros } of rows) {
    if (categoryIds.has(category_id)) days.set(date, (days.get(date) ?? 0n) + micros);
  }
  return [...days].map(([date, micros]) => ({ date, spent: money(micros) }));
}

/**
 * A month's targets next to what was spent, both worked out when asked for. Archived categories
 * are listed only when something was spent in them that month.
 */
export function getBudget(db: DatabaseSync, month: string): MonthBudget {
  const rollovers = db
    .prepare(
      `SELECT category_id, since_month FROM budget_rollover WHERE since_month <= ?
       ORDER BY since_month`,
    )
    .all(month) as unknown as { category_id: string; since_month: string }[];
  const rolloverSince = new Map(rollovers.map((row) => [row.category_id, row.since_month]));
  // What was carried needs the spending since the oldest rollover.
  const firstMonth = rollovers[0]?.since_month ?? month;
  const targetOf = targetsUntil(db, month);
  const spentIn = spendingBetween(db, firstMonth, month);

  /** What the months before this one left over. A month without a target leaves nothing. */
  const carriedTo = (categoryId: string, since: string) => {
    let carried = 0n;
    for (const earlier of listMonths(since, addMonths(month, -1))) {
      const { micros } = targetOf(categoryId, earlier);
      if (micros !== null) carried += micros + spentIn(categoryId, earlier);
    }
    return carried;
  };

  const rows = db
    .prepare(
      `SELECT id, archived FROM category WHERE kind = 'expense' ORDER BY name COLLATE NOCASE, id`,
    )
    .all() as unknown as { id: string; archived: bigint }[];
  const totals = { target: 0n, spent: 0n, carried: 0n, outside: spentIn(null, month) };
  const categories: CategoryBudget[] = [];
  for (const { id, archived } of rows) {
    const spent = spentIn(id, month);
    if (archived === 1n && spent === 0n) continue;
    const { micros: target, only } = targetOf(id, month);
    const since = rolloverSince.get(id) ?? null;
    const carried = since === null ? null : carriedTo(id, since);
    if (target === null) {
      totals.outside += spent;
    } else {
      totals.target += target;
      totals.spent += spent;
      totals.carried += carried ?? 0n;
    }
    categories.push({
      categoryId: id,
      target: target === null ? null : money(target),
      onlyThisMonth: only,
      rolloverSince: since,
      carried: carried === null ? null : money(carried),
      spent: money(spent),
      left: target === null ? null : money(target + (carried ?? 0n) + spent),
    });
  }

  return {
    month,
    categories,
    uncategorized: money(spentIn(null, month)),
    totals: {
      target: money(totals.target),
      spent: money(totals.spent),
      left: money(totals.target + totals.spent),
      carried: money(totals.carried),
      spentOutside: money(totals.outside),
    },
    days: spendingByDay(
      db,
      month,
      new Set(categories.filter(({ target }) => target).map(({ categoryId }) => categoryId)),
    ),
  };
}

function checkCategory(db: DatabaseSync, categoryId: string) {
  const category = db.prepare('SELECT kind, archived FROM category WHERE id = ?').get(categoryId) as
    | { kind: string; archived: bigint }
    | undefined;
  if (!category) throw new AppError(422, 'unknown_category', 'The category does not exist');
  if (category.kind !== 'expense') {
    throw new AppError(422, 'category_kind_mismatch', 'Only expense categories have a budget');
  }
  if (category.archived === 1n) {
    throw new AppError(422, 'category_archived', 'The category is archived');
  }
}

function saveTarget(
  db: DatabaseSync,
  {
    categoryId,
    month,
    scope,
    target,
    timestamp,
  }: {
    categoryId: string;
    month: string;
    scope: BudgetScope;
    target: Money | null;
    timestamp: string;
  },
) {
  // From this month on includes this month, so a target for it alone would hide the new one.
  if (scope === 'onward') {
    db.prepare(
      'DELETE FROM budget_target WHERE category_id = ? AND month = ? AND only_month = 1',
    ).run(categoryId, month);
  }
  db.prepare(
    `INSERT INTO budget_target (category_id, month, only_month, currency, amount_micros, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (category_id, month, only_month)
     DO UPDATE SET amount_micros = excluded.amount_micros, currency = excluded.currency,
                   updated_at = excluded.updated_at`,
  ).run(
    categoryId,
    month,
    scope === 'only' ? 1 : 0,
    BUDGET_CURRENCY,
    target?.micros ?? null,
    timestamp,
  );
}

/** Saves changes to a month's budget, all of them or none, and answers the month again. */
export function updateBudget(
  db: DatabaseSync,
  month: string,
  { scope, categories }: BudgetChanges,
  now = new Date(),
): MonthBudget {
  const timestamp = now.toISOString();
  transaction(db, () => {
    for (const { categoryId, target, rollover } of categories) {
      checkCategory(db, categoryId);
      if (target !== undefined) saveTarget(db, { categoryId, month, scope, target, timestamp });
      if (rollover === false) {
        db.prepare('DELETE FROM budget_rollover WHERE category_id = ?').run(categoryId);
      } else if (rollover) {
        // Already on, it keeps the month it started.
        db.prepare(
          `INSERT INTO budget_rollover (category_id, since_month, updated_at) VALUES (?, ?, ?)
           ON CONFLICT (category_id) DO NOTHING`,
        ).run(categoryId, month, timestamp);
      }
    }
  });
  return getBudget(db, month);
}
