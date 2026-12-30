import { z } from 'zod';
import { moneyInput } from './inputs.ts';
import { CURRENCIES, type Money, type MoneyJSON } from './money.ts';
import { isoMonth, monthDays } from './months.ts';

// A fixed bill is an expense someone expects every month or every year, such as rent or a
// subscription. It is a forecast: it never creates a transaction, and counts as paid once one
// that looks like it is in the account.

export const BILL_PAYMENT_METHODS = ['boleto', 'direct_debit', 'pix', 'card'] as const;
export type BillPaymentMethod = (typeof BILL_PAYMENT_METHODS)[number];

export interface FixedBill {
  id: string;
  /** Text the payment's description has, whatever its case and accents, such as "Aluguel". */
  description: string;
  /** What is expected to be paid, always positive. */
  amount: MoneyJSON;
  /** The day of the month it is due. In a shorter month, the last day. */
  day: number;
  /** From 1 to 12 for a bill due once a year, or null for one due every month. */
  yearlyMonth: number | null;
  /** The account the payment leaves. */
  accountId: string;
  categoryId: string | null;
  paymentMethod: BillPaymentMethod;
  createdAt: string;
  updatedAt: string;
}

/** The expense that paid a bill. */
export interface BillPayment {
  transactionId: string;
  date: string;
  /** Negative like the expense, and not always what was expected. */
  amount: MoneyJSON;
}

/** A fixed bill in one month. */
export interface FixedBillInMonth extends FixedBill {
  /** The day it is due, or null when it is a yearly bill of another month. */
  dueDate: string | null;
  payment: BillPayment | null;
}

/** The day a bill is due in `month`, or null when it is not due that month. */
export function billDueDate(
  { day, yearlyMonth }: Pick<FixedBill, 'day' | 'yearlyMonth'>,
  month: string,
): string | null {
  if (yearlyMonth !== null && yearlyMonth !== Number(month.slice(5))) return null;
  const { to: lastDay } = monthDays(month);
  const due = `${month}-${String(day).padStart(2, '0')}`;
  return due < lastDay ? due : lastDay;
}

const id = z.string().min(1);

const expected = moneyInput.superRefine((money: Money, ctx) => {
  if (!money.isPositive()) {
    ctx.addIssue({
      code: 'custom',
      path: ['amount'],
      message: 'A bill must be a positive amount',
    });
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

const fields = {
  description: z.string().trim().min(1).max(200),
  amount: expected,
  day: z.int().min(1).max(31),
  yearlyMonth: z.int().min(1).max(12).nullable(),
  accountId: id,
  categoryId: id.nullable(),
  paymentMethod: z.enum(BILL_PAYMENT_METHODS),
};

export const createFixedBillInput = z.strictObject({
  ...fields,
  yearlyMonth: fields.yearlyMonth.default(null),
  categoryId: fields.categoryId.default(null),
});

export const updateFixedBillInput = z
  .strictObject(fields)
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

export const fixedBillsQuery = z.strictObject({ month: isoMonth });

export type CreateFixedBillInput = z.input<typeof createFixedBillInput>;
export type UpdateFixedBillInput = z.input<typeof updateFixedBillInput>;
export type NewFixedBill = z.output<typeof createFixedBillInput>;
export type FixedBillChanges = z.output<typeof updateFixedBillInput>;
