import type { DatabaseSync } from 'node:sqlite';
import {
  Money,
  type NewTransfer,
  type Transfer,
  type TransferChanges,
  type TransferLeg,
  transferRuleIssues,
} from '@finance-tracker/core';
import { newId } from '../db/ids.ts';
import { transaction as atomically } from '../db/transaction.ts';
import { invalidInput, notFound } from '../errors.ts';
import {
  deleteTransferLegs,
  insertTransferLeg,
  type LegFields,
  type Provenance,
  readTransferLegs,
  updateTransferLeg,
} from '../transactions/repository.ts';

/** A transfer's two legs: the one leaving the source account and the one arriving. */
function splitLegs(id: string, legs: TransferLeg[]): { from: TransferLeg; to: TransferLeg } {
  if (legs.length === 0) throw notFound('Transfer');
  const from = legs.find((leg) => Money.fromJSON(leg.amount).isNegative());
  const to = legs.find((leg) => leg !== from);
  // Legs are only written in pairs, so this means the database was changed by hand.
  if (legs.length !== 2 || !from || !to) throw new Error(`Transfer ${id} does not have two legs`);
  return { from, to };
}

/** Both legs are always saved together, so they share their date, description and times. */
function toTransfer(id: string, legs: TransferLeg[]): Transfer {
  const { from, to } = splitLegs(id, legs);
  return {
    id,
    fromAccountId: from.accountId,
    toAccountId: to.accountId,
    date: from.date,
    amount: to.amount,
    description: from.description,
    createdAt: from.createdAt,
    updatedAt: from.updatedAt,
  };
}

function checkRules(transfer: NewTransfer): void {
  const issues = transferRuleIssues(transfer);
  if (issues.length > 0) throw invalidInput(issues);
}

/** Each leg's fields: the amount leaves the source account and arrives in the destination. */
function legsOf({ fromAccountId, toAccountId, date, amount, description }: NewTransfer) {
  const leg = { date, description };
  const from: LegFields = { ...leg, accountId: fromAccountId, amount: amount.negate() };
  const to: LegFields = { ...leg, accountId: toAccountId, amount };
  return { from, to };
}

export function getTransfer(db: DatabaseSync, id: string): Transfer {
  return toTransfer(id, readTransferLegs(db, id));
}

/**
 * Saves both legs in one database transaction. Each leg is checked like any transaction: its
 * account must exist, be active and use the amount's currency.
 */
export function createTransfer(db: DatabaseSync, input: NewTransfer, now = new Date()): Transfer {
  return atomically(db, () => getTransfer(db, insertTransfer(db, input, now)));
}

/**
 * Checks and saves a new transfer inside a database transaction the caller has already begun,
 * and answers its id. An import says where each leg came from.
 */
export function insertTransfer(
  db: DatabaseSync,
  input: NewTransfer,
  now = new Date(),
  provenance?: { from: Provenance; to: Provenance },
): string {
  checkRules(input);
  const id = newId();
  const legs = legsOf(input);
  insertTransferLeg(db, id, legs.from, now, provenance?.from);
  insertTransferLeg(db, id, legs.to, now, provenance?.to);
  return id;
}

/**
 * Applies the changes to both legs, then checks the whole transfer again as it would be
 * saved. A leg may keep an account that was archived since, but cannot move to one.
 */
export function updateTransfer(
  db: DatabaseSync,
  id: string,
  changes: TransferChanges,
  now = new Date(),
): Transfer {
  return atomically(db, () => {
    changeTransfer(db, id, changes, now);
    return getTransfer(db, id);
  });
}

/** Changes a transfer, as above, inside a database transaction the caller has begun. */
export function changeTransfer(
  db: DatabaseSync,
  id: string,
  changes: TransferChanges,
  now = new Date(),
): void {
  const before = splitLegs(id, readTransferLegs(db, id));
  const after: NewTransfer = {
    fromAccountId: changes.fromAccountId ?? before.from.accountId,
    toAccountId: changes.toAccountId ?? before.to.accountId,
    date: changes.date ?? before.from.date,
    amount: changes.amount ?? Money.fromJSON(before.to.amount),
    description: changes.description ?? before.from.description,
  };
  checkRules(after);
  const legs = legsOf(after);
  updateTransferLeg(db, before.from.id, legs.from, now);
  updateTransferLeg(db, before.to.id, legs.to, now);
}

export function deleteTransfer(db: DatabaseSync, id: string): void {
  if (deleteTransferLegs(db, id) === 0) throw notFound('Transfer');
}
