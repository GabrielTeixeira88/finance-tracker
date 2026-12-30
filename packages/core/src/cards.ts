import { z } from 'zod';
import { addDays } from './days.ts';
import { foldText } from './fold-text.ts';
import { isoDate, moneyInput } from './inputs.ts';
import { CURRENCIES, type Currency, Money, type MoneyJSON } from './money.ts';
import { addMonths, dayInMonth, listMonths, monthOf } from './months.ts';
import type { TransactionKind } from './transactions.ts';

// A card's bills are worked out from its transactions and the days it closes and is due. Nothing
// about a bill is stored, so importing or correcting a transaction corrects its bill.

/** What someone tells the app about a credit card, so it can work out the bills. */
export interface CardTerms {
  /** The day a bill closes. Purchases from this day on are in the next one. */
  closingDay: number;
  dueDay: number;
  limit: MoneyJSON | null;
  /** The account that usually pays the bill. */
  payFromAccountId: string | null;
}
export type CardDays = Pick<CardTerms, 'closingDay' | 'dueDay'>;

const day = z.int().min(1).max(31);

export const cardTermsInput = z.strictObject({
  closingDay: day,
  dueDay: day,
  limit: moneyInput
    .superRefine((limit: Money, ctx) => {
      const refuse = (message: string) =>
        ctx.addIssue({ code: 'custom', path: ['amount'], message });
      if (!limit.isPositive()) refuse('A limit must be a positive amount');
      if (!limit.fitsCurrencyDecimals()) {
        const { decimals } = CURRENCIES[limit.currency];
        refuse(`${limit.currency} amounts have at most ${decimals} decimal places`);
      }
    })
    .nullable()
    .default(null),
  payFromAccountId: z.string().min(1).nullable().default(null),
});
export type NewCardTerms = z.output<typeof cardTermsInput>;

/** Bills as they stand on a day, usually today. */
export const cardStatementsQuery = z.strictObject({ date: isoDate });

export interface BillDates {
  /** The first and last days of its purchases. */
  from: string;
  to: string;
  /** The day after the last one. */
  closingDate: string;
  dueDate: string;
}

/** The days of a bill, which is named after the month it is due in, as banks do. */
export function billDates({ closingDay, dueDay }: CardDays, month: string): BillDates {
  // Due on the 5th after closing on the 28th means that it closed the month before.
  const closing = closingDay < dueDay ? month : addMonths(month, -1);
  const closingDate = dayInMonth(closing, closingDay);
  return {
    from: dayInMonth(addMonths(closing, -1), closingDay),
    to: addDays(closingDate, -1),
    closingDate,
    dueDate: dayInMonth(month, dueDay),
  };
}

/** The month of the bill that a purchase on `date` is in. */
export function billMonthOf({ closingDay, dueDay }: CardDays, date: string): string {
  const month = monthOf(date);
  const later = (date < dayInMonth(month, closingDay) ? 0 : 1) + (closingDay < dueDay ? 0 : 1);
  return addMonths(month, later);
}

/** "Parcela 3/10", "PARC 03/10", "Parcela 3 de 10", with what separates it from the store. */
const INSTALLMENT = /[\s\-–—·,;(]*\b(?:parcela|parc)\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b\)?/i;

/**
 * Which part of a purchase a card's row is, read from its description: "Loja - Parcela 3/10" is
 * part 3 of 10 at "Loja". A bare "03/10" is not read as one, because it may be a date.
 */
export function parseInstallment(
  description: string,
): { name: string; number: number; count: number } | null {
  const found = INSTALLMENT.exec(description);
  if (!found) return null;
  const [number, count] = [Number(found[1]), Number(found[2])];
  if (number < 1 || count < 2 || number > count) return null;
  const name = description.replace(found[0], ' ').replaceAll(/\s+/g, ' ').trim();
  return { name: name || description, number, count };
}

/** One part of a purchase that was paid in installments. */
export interface InstallmentPart {
  number: number;
  /** The day it is charged. For one not charged yet, the same day some months later. */
  date: string;
  /** The month of the bill it is in. */
  month: string;
  /** Always positive. */
  amount: MoneyJSON;
  /** Whether it is already a transaction. The others are only expected. */
  posted: boolean;
}

export interface InstallmentPurchase {
  name: string;
  categoryId: string | null;
  /** How many parts it has, and the last one charged. */
  count: number;
  number: number;
  /** What the last one charged cost, always positive. */
  amount: MoneyJSON;
  /** The parts still to come. */
  remaining: InstallmentPart[];
}

/** An expense of the card, as `installmentPurchases` reads it. */
export interface CardExpense {
  date: string;
  /** Negative, like every expense. */
  amount: Money;
  description: string;
  categoryId: string | null;
}

/**
 * Puts the parts of each purchase together and works out the ones still to come. Purchases whose
 * parts stopped arriving, such as those paid off early, are left out.
 */
export function installmentPurchases(
  days: CardDays,
  expenses: CardExpense[],
  date: string,
): InstallmentPurchase[] {
  interface Purchase {
    name: string;
    count: number;
    categoryId: string | null;
    /** The bill its first part was in, even if that part was never seen. */
    start: string;
    parts: InstallmentPart[];
  }
  const purchases: Purchase[] = [];
  for (const expense of expenses.toSorted((a, b) => (a.date < b.date ? -1 : 1))) {
    const read = parseInstallment(expense.description);
    if (!read) continue;
    const month = billMonthOf(days, expense.date);
    const start = addMonths(month, 1 - read.number);
    const part: InstallmentPart = {
      number: read.number,
      date: expense.date,
      month,
      amount: expense.amount.negate().toJSON(),
      posted: true,
    };
    const candidates = purchases.filter(
      ({ name, count, parts }) =>
        count === read.count &&
        foldText(name) === foldText(read.name) &&
        (parts.at(-1)?.number ?? 0) < read.number,
    );
    // The same store may have two such purchases, told apart by when they started. A bank may
    // charge a part a few days early or late, which moves it to the bill beside.
    const purchase =
      candidates.find((one) => one.start === start) ??
      candidates.find((one) => [addMonths(start, 1), addMonths(start, -1)].includes(one.start));
    if (purchase) {
      purchase.parts.push(part);
      purchase.categoryId = expense.categoryId;
    } else {
      purchases.push({ ...read, categoryId: expense.categoryId, start, parts: [part] });
    }
  }

  const open = billMonthOf(days, date);
  return purchases.flatMap(({ name, count, categoryId, parts }) => {
    const current = parts.findLast((part) => part.date <= date);
    const last = parts.at(-1);
    if (!current || !last) return [];
    const stopped = current.month < addMonths(open, -1);
    const over = current.month < open && current.number === count;
    if (stopped || over) return [];
    const expected = Array.from({ length: count - last.number }, (_, index) => {
      const later = index + 1;
      return {
        number: last.number + later,
        date: dayInMonth(addMonths(monthOf(last.date), later), Number(last.date.slice(8))),
        month: addMonths(last.month, later),
        amount: last.amount,
        posted: false,
      };
    });
    const remaining = [...parts.filter((part) => part.date > date), ...expected];
    return [{ name, categoryId, count, number: current.number, amount: current.amount, remaining }];
  });
}

/**
 * - `future`: its purchases have not started, though installments may already be in it.
 * - `open`: today's purchases are in it.
 * - `closed`: it can be paid, and is not due yet.
 * - `overdue`: it was due, and something is still to be paid.
 * - `paid`: it closed, and nothing is left to pay.
 */
export type CardBillStatus = 'future' | 'open' | 'closed' | 'overdue' | 'paid';

export interface CardBill extends BillDates {
  month: string;
  status: CardBillStatus;
  /** Its purchases less its refunds. Positive is what the card charges. */
  total: MoneyJSON;
  /** The installments expected in it that are not transactions yet. */
  expected: MoneyJSON;
  /** What is left to pay of `total`. */
  unpaid: MoneyJSON;
  /** The day the payments covered it, once it closed. */
  paidOn: string | null;
}

/** A card's bills on a day. */
export interface CardStatement {
  accountId: string;
  /** The month of the bill that is open. */
  openMonth: string;
  /** What is left of the limit, once everything bought is taken from it. Null without a limit. */
  available: MoneyJSON | null;
  /** From the first one with a transaction to the last with an installment, oldest first. */
  bills: CardBill[];
  installments: InstallmentPurchase[];
}

/** The most bills listed before or after the open one: ten years. */
const MAX_BILLS = 120;

export function cardStatement(
  card: { accountId: string; currency: Currency; terms: CardDays & { limit: MoneyJSON | null } },
  /** The card's transactions, or what each kind adds up to on each day. */
  entries: { date: string; kind: TransactionKind; amount: Money }[],
  installments: InstallmentPurchase[],
  date: string,
): CardStatement {
  const { accountId, currency, terms } = card;
  const zero = Money.zero(currency);
  const sum = (amounts: Iterable<Money>) => Money.sum(amounts, currency);
  const openMonth = billMonthOf(terms, date);

  const charged = new Map<string, Money>();
  for (const { kind, date, amount } of entries) {
    if (kind !== 'expense' && kind !== 'income') continue;
    const month = billMonthOf(terms, date);
    charged.set(month, (charged.get(month) ?? zero).minus(amount));
  }
  const expected = new Map<string, Money>();
  for (const { month, amount, posted } of installments.flatMap(({ remaining }) => remaining)) {
    if (!posted) expected.set(month, (expected.get(month) ?? zero).plus(Money.fromJSON(amount)));
  }

  const months = [...charged.keys(), ...expected.keys(), openMonth, addMonths(openMonth, 1)].sort();
  const first = months[0] ?? openMonth;
  const last = months.at(-1) ?? openMonth;

  // Payments cover the oldest purchases first, starting with what was owed before them.
  const opening = entries.filter(({ kind }) => kind === 'opening_balance');
  const transfers = entries
    .filter((entry) => entry.kind === 'transfer' && entry.date <= date)
    .toSorted((a, b) => (a.date < b.date ? -1 : 1));
  const payments =
    opening.length > 0
      ? transfers
      : withoutUnknownBills(transfers, billDates(terms, first).closingDate, {
          nextClosing: billDates(terms, addMonths(first, 1)).closingDate,
          total: charged.get(first) ?? zero,
        });
  const paid = sum(payments.map(({ amount }) => amount));
  const clamp = (amount: Money) => (amount.isNegative() ? zero : amount);

  let owed = sum(opening.map(({ amount }) => amount)).negate();
  const bills = listMonths(first, last).map((month): CardBill => {
    const total = charged.get(month) ?? zero;
    owed = owed.plus(total);
    const left = clamp(owed.minus(paid));
    const unpaid = left.compare(total) > 0 ? clamp(total) : left;
    const dates = billDates(terms, month);
    const closed = date >= dates.closingDate;
    const status = !closed
      ? date < dates.from
        ? 'future'
        : 'open'
      : unpaid.isZero()
        ? 'paid'
        : date > dates.dueDate
          ? 'overdue'
          : 'closed';
    return {
      month,
      ...dates,
      status,
      total: total.toJSON(),
      expected: (expected.get(month) ?? zero).toJSON(),
      unpaid: unpaid.toJSON(),
      paidOn: status === 'paid' && total.isPositive() ? dayCovered(payments, owed) : null,
    };
  });

  const used = clamp(owed.minus(paid)).plus(sum(expected.values()));
  return {
    accountId,
    openMonth,
    available: terms.limit && Money.fromJSON(terms.limit).minus(used).toJSON(),
    bills: bills.filter(
      ({ month }) =>
        month >= addMonths(openMonth, -MAX_BILLS) && month <= addMonths(openMonth, MAX_BILLS),
    ),
    installments,
  };
}

interface Payment {
  date: string;
  amount: Money;
}

/**
 * Leaves out what paid bills from before the first transaction. Without an opening balance the
 * app doesn't know those, nor all of the first bill, so the payments made until the second one
 * closed pay no more than what is known of the first.
 */
function withoutUnknownBills(
  payments: Payment[],
  firstClosing: string,
  { nextClosing, total }: { nextClosing: string; total: Money },
): Payment[] {
  let left = total;
  return payments
    .filter((payment) => payment.date >= firstClosing)
    .map((payment) => {
      if (payment.date >= nextClosing) return payment;
      const amount = payment.amount.compare(left) > 0 ? left : payment.amount;
      left = left.minus(amount);
      return { ...payment, amount };
    });
}

/** The first day the payments added up to `owed`. */
function dayCovered(payments: Payment[], owed: Money): string | null {
  let paid = Money.zero(owed.currency);
  if (paid.compare(owed) >= 0) return null;
  for (const { date, amount } of payments) {
    paid = paid.plus(amount);
    if (paid.compare(owed) >= 0) return date;
  }
  return null;
}
