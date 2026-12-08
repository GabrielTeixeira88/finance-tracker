import { z } from 'zod';
import { isoDate, moneyInput } from './inputs.ts';
import { CURRENCIES, type Money, type MoneyJSON } from './money.ts';

/**
 * - `income` and `expense` are money coming in and going out. Amounts are signed: income is
 *   positive and an expense is negative, so an account's balance is the sum of its amounts.
 * - `opening_balance` is what an account held before its first recorded transaction. It can
 *   be negative (a card bill, an overdraft) and is never counted as income or expense.
 * - `transfer` is one leg of a transfer between two accounts: negative leaving one, positive
 *   arriving in the other. It is never income or expense, and changes only with its transfer.
 */
export const TRANSACTION_KINDS = ['income', 'expense', 'opening_balance', 'transfer'] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

/** What every transaction has, whatever its kind. */
interface TransactionFields {
  id: string;
  accountId: string;
  /** The calendar day it happened, such as "2026-12-07". */
  date: string;
  amount: MoneyJSON;
  categoryId: string | null;
  /** What the bank or the person called it, such as "Padaria Pão Quente". May be empty. */
  description: string;
  createdAt: string;
  updatedAt: string;
}

/** Income, an expense or an opening balance: a transaction that changes on its own. */
export interface SingleTransaction extends TransactionFields {
  kind: Exclude<TransactionKind, 'transfer'>;
  transferId: null;
}

/** One leg of a transfer. It has no category, and changes only with its transfer. */
export interface TransferLeg extends TransactionFields {
  kind: 'transfer';
  /** The transfer, shared by both legs. */
  transferId: string;
}

/** A transaction as the API returns it. */
export type Transaction = SingleTransaction | TransferLeg;

/** An account's balance: the sum of its transactions up to a date. */
export interface AccountBalance {
  accountId: string;
  balance: MoneyJSON;
}

/** The fields the rules below look at, whether a transaction is new or being changed. */
export interface TransactionDraft {
  kind: TransactionKind;
  amount: Money;
  categoryId: string | null;
}

export interface RuleIssue {
  path: string[];
  message: string;
}

/**
 * Rules that need no database, shared by the API and the web forms. The server also checks
 * what needs the database: that the account and category exist, are active and match.
 */
export function transactionRuleIssues({ kind, amount, categoryId }: TransactionDraft): RuleIssue[] {
  const issues: RuleIssue[] = [];
  if (!amount.fitsCurrencyDecimals()) {
    const { decimals } = CURRENCIES[amount.currency];
    issues.push({
      path: ['amount'],
      message: `${amount.currency} amounts have at most ${decimals} decimal places`,
    });
  }
  if (kind === 'income' && !amount.isPositive()) {
    issues.push({ path: ['amount'], message: 'Income must be a positive amount' });
  }
  if (kind === 'expense' && !amount.isNegative()) {
    issues.push({ path: ['amount'], message: 'An expense must be a negative amount' });
  }
  if (kind === 'opening_balance' && categoryId !== null) {
    issues.push({ path: ['categoryId'], message: 'An opening balance has no category' });
  }
  return issues;
}

const id = z.string().min(1);
const description = z.string().trim().max(200);

/** A transfer's legs are created together, as a transfer, never one at a time. */
export const createTransactionInput = z
  .strictObject({
    accountId: id,
    kind: z.enum(TRANSACTION_KINDS).exclude(['transfer']),
    date: isoDate,
    amount: moneyInput,
    categoryId: id.nullable().default(null),
    description: description.default(''),
  })
  .superRefine((draft, ctx) => {
    for (const issue of transactionRuleIssues(draft)) ctx.addIssue({ code: 'custom', ...issue });
  });

/**
 * Any of the fields may change. Only income and expense can swap kinds; an opening balance
 * stays one. The server checks the rules again on the transaction as it would be saved.
 */
export const updateTransactionInput = z
  .strictObject({
    accountId: id.optional(),
    kind: z.enum(['income', 'expense']).optional(),
    date: isoDate.optional(),
    amount: moneyInput.optional(),
    categoryId: id.nullable().optional(),
    description: description.optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

/**
 * Filters for the transaction list, read from the query string. `from` and `to` include
 * their days. Pages go newest first; `cursor` is the previous page's `nextCursor`.
 */
export const listTransactionsQuery = z
  .strictObject({
    accountId: id.optional(),
    categoryId: id.optional(),
    kind: z.enum(TRANSACTION_KINDS).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
    limit: z.coerce
      .number<number | string>()
      .int()
      .min(1)
      .max(MAX_PAGE_SIZE)
      .default(DEFAULT_PAGE_SIZE),
    cursor: z.string().min(1).optional(),
  })
  .refine((query) => !(query.from && query.to && query.from > query.to), {
    path: ['to'],
    message: 'Expected a day on or after "from"',
  });

/** One page of the transaction list. `nextCursor` is null on the last page. */
export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

/** Balances up to and including `date`, or of every transaction when it is left out. */
export const balancesQuery = z.strictObject({ date: isoDate.optional() });

/** What a client sends. */
export type CreateTransactionInput = z.input<typeof createTransactionInput>;
export type UpdateTransactionInput = z.input<typeof updateTransactionInput>;
export type ListTransactionsQuery = z.input<typeof listTransactionsQuery>;
export type BalancesQuery = z.input<typeof balancesQuery>;
/** The validated values, with the amount read into Money. */
export type NewTransaction = z.output<typeof createTransactionInput>;
export type TransactionChanges = z.output<typeof updateTransactionInput>;
export type TransactionFilters = z.output<typeof listTransactionsQuery>;
