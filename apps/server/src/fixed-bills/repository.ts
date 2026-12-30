import type { DatabaseSync } from 'node:sqlite';
import {
  type BillPayment,
  type BillPaymentMethod,
  billDueDate,
  type Currency,
  type FixedBill,
  type FixedBillChanges,
  type FixedBillInMonth,
  foldText,
  Money,
  monthDays,
  type NewFixedBill,
} from '@finance-tracker/core';
import { newId } from '../db/ids.ts';
import { notFound } from '../errors.ts';
import { checkReferences } from '../transactions/repository.ts';

interface BillRow {
  id: string;
  description: string;
  account_id: string;
  currency: string;
  amount_micros: bigint;
  day: bigint;
  yearly_month: bigint | null;
  category_id: string | null;
  payment_method: string;
  created_at: string;
  updated_at: string;
}

const SELECT = `SELECT id, description, account_id, currency, amount_micros, day, yearly_month,
  category_id, payment_method, created_at, updated_at FROM fixed_bill`;

function toBill(row: BillRow): FixedBill {
  return {
    id: row.id,
    description: row.description,
    // Only currencies and payment methods the app knows are stored.
    amount: Money.fromMicros(row.amount_micros, row.currency as Currency).toJSON(),
    day: Number(row.day),
    yearlyMonth: row.yearly_month === null ? null : Number(row.yearly_month),
    accountId: row.account_id,
    categoryId: row.category_id,
    paymentMethod: row.payment_method as BillPaymentMethod,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getFixedBill(db: DatabaseSync, id: string): FixedBill {
  const row = db.prepare(`${SELECT} WHERE id = ?`).get(id) as BillRow | undefined;
  if (!row) throw notFound('Fixed bill');
  return toBill(row);
}

/**
 * Finds what paid each bill in `month`: the first expense that month, in the bill's account,
 * whose description has the bill's. The amount may differ, since many bills vary. An expense
 * pays one bill at most, and goes to the one that describes it best, so "Internet" leaves
 * "Internet do escritório" to the bill with that name.
 */
function findPayments(db: DatabaseSync, bills: FixedBill[], month: string) {
  const { from, to } = monthDays(month);
  const find = db.prepare(
    `SELECT id, date, amount_micros, currency FROM "transaction"
     WHERE kind = 'expense' AND account_id = ? AND date >= ? AND date <= ?
       AND instr(fold_text(description), ?) > 0
     ORDER BY date, id`,
  );
  const payments = new Map<string, BillPayment>();
  const taken = new Set<string>();
  for (const bill of bills.toSorted((a, b) => b.description.length - a.description.length)) {
    const found = find.all(bill.accountId, from, to, foldText(bill.description)) as unknown as {
      id: string;
      date: string;
      amount_micros: bigint;
      currency: string;
    }[];
    const payment = found.find((row) => !taken.has(row.id));
    if (!payment) continue;
    taken.add(payment.id);
    payments.set(bill.id, {
      transactionId: payment.id,
      date: payment.date,
      amount: Money.fromMicros(payment.amount_micros, payment.currency as Currency).toJSON(),
    });
  }
  return payments;
}

/** Every fixed bill as it stands in `month`, by day. Yearly ones of other months come last. */
export function listFixedBills(db: DatabaseSync, month: string): FixedBillInMonth[] {
  const rows = db
    .prepare(`${SELECT} ORDER BY day, description COLLATE NOCASE, id`)
    .all() as unknown as BillRow[];
  const bills = rows.map((row) => {
    const bill = toBill(row);
    return { ...bill, dueDate: billDueDate(bill, month) };
  });
  const due = bills.filter((bill) => bill.dueDate !== null);
  const payments = findPayments(db, due, month);
  return [...due, ...bills.filter((bill) => bill.dueDate === null)].map((bill) => ({
    ...bill,
    payment: payments.get(bill.id) ?? null,
  }));
}

export function createFixedBill(
  db: DatabaseSync,
  input: NewFixedBill,
  now = new Date(),
): FixedBill {
  checkReferences(db, { ...input, kind: 'expense' });
  const id = newId();
  const timestamp = now.toISOString();
  db.prepare(
    `INSERT INTO fixed_bill (id, description, account_id, currency, amount_micros, day,
                             yearly_month, category_id, payment_method, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.description,
    input.accountId,
    input.amount.currency,
    input.amount.micros,
    input.day,
    input.yearlyMonth,
    input.categoryId,
    input.paymentMethod,
    timestamp,
    timestamp,
  );
  return getFixedBill(db, id);
}

export function updateFixedBill(
  db: DatabaseSync,
  id: string,
  changes: FixedBillChanges,
  now = new Date(),
): FixedBill {
  const saved = getFixedBill(db, id);
  const before = { ...saved, amount: Money.fromJSON(saved.amount) };
  const bill = {
    description: changes.description ?? before.description,
    amount: changes.amount ?? before.amount,
    day: changes.day ?? before.day,
    yearlyMonth: changes.yearlyMonth === undefined ? before.yearlyMonth : changes.yearlyMonth,
    accountId: changes.accountId ?? before.accountId,
    categoryId: changes.categoryId === undefined ? before.categoryId : changes.categoryId,
    paymentMethod: changes.paymentMethod ?? before.paymentMethod,
  };
  checkReferences(db, { ...bill, kind: 'expense' }, before);
  db.prepare(
    `UPDATE fixed_bill SET description = ?, account_id = ?, currency = ?, amount_micros = ?,
            day = ?, yearly_month = ?, category_id = ?, payment_method = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    bill.description,
    bill.accountId,
    bill.amount.currency,
    bill.amount.micros,
    bill.day,
    bill.yearlyMonth,
    bill.categoryId,
    bill.paymentMethod,
    now.toISOString(),
    id,
  );
  return getFixedBill(db, id);
}

/** Stops expecting a bill. The payments already made are transactions, and stay. */
export function deleteFixedBill(db: DatabaseSync, id: string): void {
  const { changes } = db.prepare('DELETE FROM fixed_bill WHERE id = ?').run(id);
  if (BigInt(changes) === 0n) throw notFound('Fixed bill');
}
