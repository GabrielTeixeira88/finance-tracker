import type { DatabaseSync } from 'node:sqlite';
import {
  type Activity,
  type ActivityChanges,
  type ActivityType,
  activityRuleIssues,
  type Currency,
  Money,
  type NewActivity,
  parseQuantity,
  quantityText,
} from '@finance-tracker/core';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { AppError, invalidInput, notFound } from '../errors.ts';
import { withoutMissing } from './assets.ts';
import { checkHistory } from './history.ts';

interface ActivityRow {
  id: string;
  account_id: string;
  asset_id: string | null;
  type: string;
  date: string;
  currency: string;
  quantity_units: bigint | null;
  amount_micros: bigint;
  fees_micros: bigint;
  created_at: string;
  updated_at: string;
}

const SELECT = `SELECT id, account_id, asset_id, type, date, currency, quantity_units,
  amount_micros, fees_micros, created_at, updated_at FROM investment_activity`;

function toActivity(row: ActivityRow): Activity {
  const money = (micros: bigint) => Money.fromMicros(micros, row.currency as Currency).toJSON();
  return {
    id: row.id,
    accountId: row.account_id,
    assetId: row.asset_id,
    type: row.type as ActivityType,
    date: row.date,
    quantity: row.quantity_units === null ? null : quantityText(row.quantity_units),
    amount: money(row.amount_micros),
    fees: money(row.fees_micros),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Every activity, newest first. Those on the same day keep the order they were added in. */
export function listActivities(db: DatabaseSync): Activity[] {
  const rows = db.prepare(`${SELECT} ORDER BY date DESC, id DESC`).all();
  return (rows as unknown as ActivityRow[]).map(toActivity);
}

export function getActivity(db: DatabaseSync, id: string): Activity {
  const row = db.prepare(`${SELECT} WHERE id = ?`).get(id) as ActivityRow | undefined;
  if (!row) throw notFound('Activity');
  return toActivity(row);
}

const unprocessable = (code: string, message: string) => new AppError(422, code, message);

/**
 * Checks what needs the database. An activity being changed may stay in an account that was
 * archived since, but not move to one.
 */
function checkReferences(db: DatabaseSync, fields: NewActivity, accountBefore?: string): void {
  const account = db
    .prepare('SELECT type, currency, archived FROM account WHERE id = ?')
    .get(fields.accountId) as { type: string; currency: string; archived: bigint } | undefined;
  if (!account) throw unprocessable('unknown_account', 'The account does not exist');
  if (account.type !== 'investment') {
    throw unprocessable('not_an_investment_account', 'Only an investment account has activities');
  }
  if (account.archived === 1n && fields.accountId !== accountBefore) {
    throw unprocessable('account_archived', 'The account is archived');
  }
  if (account.currency !== fields.amount.currency) {
    throw unprocessable('currency_mismatch', 'The amount is not in the account’s currency');
  }
  if (fields.assetId === null) return;
  const asset = db.prepare('SELECT currency FROM asset WHERE id = ?').get(fields.assetId) as
    | { currency: string }
    | undefined;
  if (!asset) throw unprocessable('unknown_asset', 'The asset does not exist');
  if (asset.currency !== fields.amount.currency) {
    throw unprocessable('currency_mismatch', 'The amount is not in the asset’s currency');
  }
}

export function createActivity(db: DatabaseSync, input: NewActivity, now = new Date()): Activity {
  const id = newId();
  const timestamp = now.toISOString();
  return atomically(db, () => {
    checkReferences(db, input);
    db.prepare(
      `INSERT INTO investment_activity (id, account_id, currency, asset_id, type, date,
         quantity_units, amount_micros, fees_micros, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.accountId,
      input.amount.currency,
      input.assetId,
      input.type,
      input.date,
      input.quantity,
      input.amount.micros,
      input.fees?.micros ?? 0n,
      timestamp,
      timestamp,
    );
    if (input.assetId) checkHistory(db, input.assetId);
    return getActivity(db, id);
  });
}

/** Applies the changes, then checks the whole activity again, and the asset's history with it. */
export function updateActivity(
  db: DatabaseSync,
  id: string,
  changes: ActivityChanges,
  now = new Date(),
): Activity {
  return atomically(db, () => {
    const before = getActivity(db, id);
    const after: NewActivity = {
      accountId: before.accountId,
      assetId: before.assetId,
      type: before.type,
      date: before.date,
      quantity: before.quantity === null ? null : parseQuantity(before.quantity),
      amount: Money.fromJSON(before.amount),
      fees: Money.fromJSON(before.fees),
      ...withoutMissing(changes),
    };
    const issues = activityRuleIssues(after);
    if (issues.length > 0) throw invalidInput(issues);
    checkReferences(db, after, before.accountId);
    db.prepare(
      `UPDATE investment_activity SET account_id = ?, asset_id = ?, type = ?, date = ?,
         quantity_units = ?, amount_micros = ?, fees_micros = ?, updated_at = ? WHERE id = ?`,
    ).run(
      after.accountId,
      after.assetId,
      after.type,
      after.date,
      after.quantity,
      after.amount.micros,
      after.fees?.micros ?? 0n,
      now.toISOString(),
      id,
    );
    for (const assetId of new Set([before.assetId, after.assetId])) {
      if (assetId) checkHistory(db, assetId);
    }
    return getActivity(db, id);
  });
}

/** Deletes an activity, unless something sold later depends on it. */
export function deleteActivity(db: DatabaseSync, id: string): void {
  atomically(db, () => {
    const { assetId } = getActivity(db, id);
    db.prepare('DELETE FROM investment_activity WHERE id = ?').run(id);
    if (assetId) checkHistory(db, assetId);
  });
}
