import type { DatabaseSync } from 'node:sqlite';
import {
  amountsInOrder,
  type CategoryKind,
  type CategoryRule,
  type CategoryRuleChanges,
  compareRules,
  MAX_RULE_EXAMPLES,
  Money,
  type NewCategoryRule,
  type RuleConditions,
  type RuleMatch,
  type RuleMatches,
  type RuleMatchesFilter,
  ruleMatches,
} from '@finance-tracker/core';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, invalidInput, notFound } from '../errors.ts';

interface RuleRow {
  id: string;
  match: string;
  text: string;
  account_id: string | null;
  min_micros: bigint | null;
  max_micros: bigint | null;
  category_id: string;
  active: bigint;
  created_at: string;
  updated_at: string;
  applied_count: bigint;
}

const SELECT = `
  SELECT r.id, r.match, r.text, r.account_id, r.min_micros, r.max_micros, r.category_id, r.active,
         r.created_at, r.updated_at,
         (SELECT COUNT(*) FROM "transaction" AS t WHERE t.category_rule_id = r.id) AS applied_count
  FROM category_rule AS r`;

/** A size without a currency, as the transaction filters have it. Every currency reads alike. */
const size = (micros: bigint | null) =>
  micros === null ? null : Money.fromMicros(micros, 'BRL').toDecimalString();

function toRule(row: RuleRow): CategoryRule {
  return {
    id: row.id,
    // Only matches the API knows are stored.
    match: row.match as RuleMatch,
    text: row.text,
    accountId: row.account_id,
    minAmount: size(row.min_micros),
    maxAmount: size(row.max_micros),
    categoryId: row.category_id,
    active: row.active === 1n,
    appliedCount: Number(row.applied_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const toConditions = (row: Omit<RuleRow, 'applied_count'>): RuleConditions => ({
  match: row.match as RuleMatch,
  text: row.text,
  accountId: row.account_id,
  minAmount: row.min_micros,
  maxAmount: row.max_micros,
});

function readRow(db: DatabaseSync, id: string): RuleRow {
  const row = db.prepare(`${SELECT} WHERE r.id = ?`).get(id) as RuleRow | undefined;
  if (!row) throw notFound('Category rule');
  return row;
}

export function listCategoryRules(db: DatabaseSync): CategoryRule[] {
  const rows = db
    .prepare(`${SELECT} ORDER BY r.text COLLATE NOCASE, r.id`)
    .all() as unknown as RuleRow[];
  return rows.map(toRule);
}

/** Finds which rule, if any, categorizes a transaction that arrives without a category. */
export type RuleFinder = (transaction: {
  kind: CategoryKind;
  description: string;
  accountId: string;
  amountMicros: bigint;
}) => { ruleId: string; categoryId: string } | null;

/** Reads the active rules once, for many transactions. Those of archived categories are left out. */
export function ruleFinder(db: DatabaseSync): RuleFinder {
  const rows = db
    .prepare(
      `SELECT r.*, c.kind FROM category_rule AS r JOIN category AS c ON c.id = r.category_id
       WHERE r.active = 1 AND c.archived = 0`,
    )
    .all() as unknown as (Omit<RuleRow, 'applied_count'> & { kind: string })[];
  const rules = rows
    .map((row) => ({ ...toConditions(row), id: row.id, kind: row.kind, category: row.category_id }))
    .sort(compareRules);
  return (transaction) => {
    const rule = rules.find(
      (candidate) => candidate.kind === transaction.kind && ruleMatches(candidate, transaction),
    );
    return rule ? { ruleId: rule.id, categoryId: rule.category } : null;
  };
}

/** The transactions without a category that the conditions match, newest first. */
function findUncategorized(db: DatabaseSync, conditions: RuleConditions, kind: string) {
  const rows = db
    .prepare(
      `SELECT id, account_id, amount_micros, description FROM "transaction"
       WHERE kind = ? AND category_id IS NULL
       ORDER BY date DESC, id DESC`,
    )
    .all(kind) as unknown as {
    id: string;
    account_id: string;
    amount_micros: bigint;
    description: string;
  }[];
  return rows.filter((row) =>
    ruleMatches(conditions, {
      description: row.description,
      accountId: row.account_id,
      amountMicros: row.amount_micros,
    }),
  );
}

/** What a rule with these conditions would categorize among what is already in the app. */
export function previewRule(
  db: DatabaseSync,
  { match, text, accountId, minAmount, maxAmount, kind }: RuleMatchesFilter,
): RuleMatches {
  const found = findUncategorized(
    db,
    {
      match,
      text,
      accountId: accountId ?? null,
      minAmount: minAmount ?? null,
      maxAmount: maxAmount ?? null,
    },
    kind,
  );
  const descriptions = new Set(found.map((row) => row.description));
  return { count: found.length, examples: [...descriptions].slice(0, MAX_RULE_EXAMPLES) };
}

/** Checks the account and category, which a rule may keep if they were archived since. */
function checkReferences(
  db: DatabaseSync,
  rule: { accountId: string | null; categoryId: string },
  before?: { category_id: string },
) {
  if (
    rule.accountId !== null &&
    !db.prepare('SELECT 1 FROM account WHERE id = ?').get(rule.accountId)
  ) {
    throw new AppError(422, 'unknown_account', 'The account does not exist');
  }
  const category = db.prepare('SELECT archived FROM category WHERE id = ?').get(rule.categoryId) as
    | { archived: bigint }
    | undefined;
  if (!category) throw new AppError(422, 'unknown_category', 'The category does not exist');
  if (category.archived === 1n && rule.categoryId !== before?.category_id) {
    throw new AppError(422, 'category_archived', 'The category is archived');
  }
}

/** Gives the rule's category to every transaction without one that it matches. */
function applyRule(db: DatabaseSync, id: string, now: Date) {
  const row = readRow(db, id);
  const { kind } = db.prepare('SELECT kind FROM category WHERE id = ?').get(row.category_id) as {
    kind: string;
  };
  const update = db.prepare(
    `UPDATE "transaction" SET category_id = ?, category_rule_id = ?, updated_at = ? WHERE id = ?`,
  );
  for (const found of findUncategorized(db, toConditions(row), kind)) {
    update.run(row.category_id, id, now.toISOString(), found.id);
  }
}

export function createCategoryRule(
  db: DatabaseSync,
  input: NewCategoryRule,
  now = new Date(),
): CategoryRule {
  return atomically(db, () => {
    checkReferences(db, input);
    const id = newId();
    const timestamp = now.toISOString();
    db.prepare(
      `INSERT INTO category_rule (id, match, text, account_id, min_micros, max_micros, category_id,
                                  active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.match,
      input.text,
      input.accountId,
      input.minAmount,
      input.maxAmount,
      input.categoryId,
      input.active ? 1 : 0,
      timestamp,
      timestamp,
    );
    if (input.applyToExisting) applyRule(db, id, now);
    return toRule(readRow(db, id));
  });
}

/** Changes a rule. What it already categorized stays as it is. */
export function updateCategoryRule(
  db: DatabaseSync,
  id: string,
  changes: CategoryRuleChanges,
  now = new Date(),
): CategoryRule {
  return atomically(db, () => {
    const before = readRow(db, id);
    const keep = <T>(change: T | undefined, current: T) =>
      change === undefined ? current : change;
    const rule = {
      match: changes.match ?? before.match,
      text: changes.text ?? before.text,
      accountId: keep(changes.accountId, before.account_id),
      minAmount: keep(changes.minAmount, before.min_micros),
      maxAmount: keep(changes.maxAmount, before.max_micros),
      categoryId: changes.categoryId ?? before.category_id,
      active: changes.active === undefined ? before.active : changes.active ? 1 : 0,
    };
    if (!amountsInOrder(rule)) {
      throw invalidInput([
        { path: ['maxAmount'], message: 'Expected an amount of at least "minAmount"' },
      ]);
    }
    checkReferences(db, rule, before);
    db.prepare(
      `UPDATE category_rule SET match = ?, text = ?, account_id = ?, min_micros = ?, max_micros = ?,
              category_id = ?, active = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      rule.match,
      rule.text,
      rule.accountId,
      rule.minAmount,
      rule.maxAmount,
      rule.categoryId,
      rule.active,
      now.toISOString(),
      id,
    );
    if (changes.applyToExisting) applyRule(db, id, now);
    return toRule(readRow(db, id));
  });
}

/** Deletes a rule. The transactions it categorized keep their category. */
export function deleteCategoryRule(db: DatabaseSync, id: string): void {
  readRow(db, id);
  db.prepare('DELETE FROM category_rule WHERE id = ?').run(id);
}
