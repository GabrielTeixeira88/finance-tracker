import { z } from 'zod';
import { billDates, billMonthOf, type CardDays, parseInstallment } from './cards.ts';
import { isoDate, moneyInput } from './inputs.ts';
import { CURRENCIES, MICROS_PER_UNIT, Money } from './money.ts';
import { addMonths, dayInMonth, monthOf } from './months.ts';
import { transactionRuleIssues } from './transactions.ts';

/** The most parts a purchase is split into: four years. */
export const MAX_INSTALLMENTS = 48;

/** Leaves room for " - Parcela 10/12" within a transaction's description. */
export const MAX_PURCHASE_NAME = 180;

const id = z.string().min(1);

/** The smallest amount a currency has, such as one centavo. */
const smallestUnit = ({ currency }: Money) =>
  MICROS_PER_UNIT / 10n ** BigInt(CURRENCIES[currency].decimals);

/** A purchase paid in parts, which are saved as one expense each. */
export const createInstallmentsInput = z
  .strictObject({
    accountId: id,
    /** The day of the purchase, which is also the first part's. */
    date: isoDate,
    /** What the whole purchase cost: negative, like every expense. */
    amount: moneyInput,
    categoryId: id.nullable().default(null),
    /** Every part has it, so that they are known to be of the same purchase. */
    description: z.string().trim().min(1).max(MAX_PURCHASE_NAME),
    count: z.int().min(2).max(MAX_INSTALLMENTS),
  })
  .superRefine(({ amount, categoryId, count, date }, ctx) => {
    const issues = transactionRuleIssues({ kind: 'expense', amount, categoryId });
    for (const issue of issues) ctx.addIssue({ code: 'custom', ...issue });
    if (issues.length === 0 && !canSplit(amount, count)) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Too small to split into this many parts',
      });
    }
    if (addMonths(monthOf(date), count - 1) > '2999-12') {
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'The last part is after 2999' });
    }
  });

/** What a client sends. */
export type CreateInstallmentsInput = z.input<typeof createInstallmentsInput>;
export type NewInstallments = z.output<typeof createInstallmentsInput>;

/** Whether each part would cost at least the currency's smallest amount. */
export function canSplit(amount: Money, count: number): boolean {
  return amount.abs().micros >= smallestUnit(amount) * BigInt(count);
}

/**
 * Splits an amount into equal parts that add up to exactly it. What can't be split evenly goes
 * in the first one, as shops do: 100.00 in 3 is 33.34, 33.33 and 33.33.
 */
export function splitAmount(amount: Money, count: number): Money[] {
  const unit = smallestUnit(amount);
  const each = (amount.micros / unit / BigInt(count)) * unit;
  const first = amount.micros - each * BigInt(count - 1);
  return Array.from({ length: count }, (_, index) =>
    Money.fromMicros(index === 0 ? first : each, amount.currency),
  );
}

/**
 * The parts of a purchase, a month apart, described as `parseInstallment` reads them. On a card
 * whose days are known, each one is in the bill after the one before.
 */
export function splitPurchase(
  {
    date,
    amount,
    description,
    count,
  }: Pick<NewInstallments, 'date' | 'amount' | 'description' | 'count'>,
  days: CardDays | null,
): { date: string; amount: Money; description: string }[] {
  // Someone who already typed "Parcela 1/3" would have it twice.
  const name = parseInstallment(description)?.name ?? description;
  return splitAmount(amount, count).map((part, later) => ({
    date: partDate(date, later, days),
    amount: part,
    description: `${name} - Parcela ${later + 1}/${count}`,
  }));
}

/** The same day `later` months after the purchase, or the closest one in that month's bill. */
function partDate(date: string, later: number, days: CardDays | null): string {
  const sameDay = dayInMonth(addMonths(monthOf(date), later), Number(date.slice(8)));
  if (!days) return sameDay;
  // Bought on the 29th with a bill that closes on the 30th, February's part would be on the
  // 28th, when that month's bill has already closed.
  const { from, to } = billDates(days, addMonths(billMonthOf(days, date), later));
  if (sameDay < from) return from;
  if (sameDay > to) return to;
  return sameDay;
}
