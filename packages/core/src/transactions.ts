import { z } from 'zod';
import type { ImportSource } from './imports.ts';
import { amountSize, isoDate, moneyInput } from './inputs.ts';
import { CURRENCIES, type Currency, type Money, type MoneyJSON } from './money.ts';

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
  /** The import that brought it in, or null when it was typed by hand. */
  importedFrom: ImportOrigin | null;
  createdAt: string;
  updatedAt: string;
}

/** Where an imported transaction came from. */
export interface ImportOrigin {
  format: ImportSource;
  /** The bank file's name, or the Pluggy account's. */
  fileName: string;
}

/** Income, an expense or an opening balance: a transaction that changes on its own. */
export interface SingleTransaction extends TransactionFields {
  kind: Exclude<TransactionKind, 'transfer'>;
  transferId: null;
  otherAccountId: null;
}

/** One leg of a transfer. It has no category, and changes only with its transfer. */
export interface TransferLeg extends TransactionFields {
  kind: 'transfer';
  /** The transfer, shared by both legs. */
  transferId: string;
  /** The account on the other side, which has the other leg. */
  otherAccountId: string;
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

/** The most transactions one request changes or deletes. */
export const MAX_SELECTED_TRANSACTIONS = 1000;

const ids = z
  .array(id)
  .min(1)
  .max(MAX_SELECTED_TRANSACTIONS)
  .refine((values) => new Set(values).size === values.length, {
    message: 'Expected each transaction at most once',
  });

/** Gives several transactions the same category, or takes theirs away with null. */
export const categorizeTransactionsInput = z.strictObject({ ids, categoryId: id.nullable() });

/** Deletes several transactions. A transfer goes as a whole, whichever leg is listed. */
export const deleteTransactionsInput = z.strictObject({ ids });

/** How many transactions a request about several of them changed or deleted. */
export interface SelectionResult {
  count: number;
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

/** What the transaction list can be narrowed to, read from the query string. */
const transactionFilterFields = {
  /** Part of the description, ignoring case and accents. */
  search: z.string().trim().max(200).optional(),
  accountId: id.optional(),
  categoryId: id.optional(),
  /** Only income and expenses still without a category. */
  uncategorized: z.literal('true').optional(),
  kind: z.enum(TRANSACTION_KINDS).optional(),
  /** Both include their days. */
  from: isoDate.optional(),
  to: isoDate.optional(),
  /** Both include their amounts, which are compared without the sign. */
  minAmount: amountSize.optional(),
  maxAmount: amountSize.optional(),
  /**
   * `once` lists a transfer by one of its legs: the one of `accountId`, or else the one leaving
   * its account.
   */
  transfers: z.literal('once').optional(),
};

type FilterValues = z.output<z.ZodObject<typeof transactionFilterFields>>;

/** Refuses filters that contradict each other, which would silently list nothing. */
function checkFilters(filters: FilterValues, ctx: z.RefinementCtx) {
  const refuse = (field: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [field], message });
  const { from, to, minAmount, maxAmount } = filters;
  if (from && to && from > to) refuse('to', 'Expected a day on or after "from"');
  if (minAmount !== undefined && maxAmount !== undefined && minAmount > maxAmount) {
    refuse('maxAmount', 'Expected an amount no smaller than "minAmount"');
  }
  if (filters.categoryId && filters.uncategorized) {
    refuse('uncategorized', 'Choose this or a category, not both');
  }
}

/** Pages go newest first; `cursor` is the previous page's `nextCursor`. */
export const listTransactionsQuery = z
  .strictObject({
    ...transactionFilterFields,
    limit: z.coerce
      .number<number | string>()
      .int()
      .min(1)
      .max(MAX_PAGE_SIZE)
      .default(DEFAULT_PAGE_SIZE),
    cursor: z.string().min(1).optional(),
  })
  .superRefine(checkFilters);

/** The same filters, for the summary of everything they match. */
export const summarizeTransactionsQuery = z
  .strictObject(transactionFilterFields)
  .superRefine(checkFilters);

/** One page of the transaction list. `nextCursor` is null on the last page. */
export interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

/** What the transactions that match some filters add up to. */
export interface TransactionSummary {
  count: number;
  /** One entry for each currency that has a match. */
  totals: {
    currency: Currency;
    income: MoneyJSON;
    /** Negative, or zero, like the expenses it adds up. */
    expenses: MoneyJSON;
    /** The size of the transfers listed, without a sign. Neither income nor an expense. */
    transfers: MoneyJSON;
  }[];
  /** About every transaction there is, whatever the filters. */
  overall: {
    /** The first and last days with a transaction, or null without any. */
    firstDay: string | null;
    lastDay: string | null;
    uncategorizedExpenses: number;
  };
}

/** Balances up to and including `date`, or of every transaction when it is left out. */
export const balancesQuery = z.strictObject({ date: isoDate.optional() });

/** What a client sends. */
export type CreateTransactionInput = z.input<typeof createTransactionInput>;
export type UpdateTransactionInput = z.input<typeof updateTransactionInput>;
export type CategorizeTransactionsInput = z.input<typeof categorizeTransactionsInput>;
export type DeleteTransactionsInput = z.input<typeof deleteTransactionsInput>;
export type ListTransactionsQuery = z.input<typeof listTransactionsQuery>;
export type SummarizeTransactionsQuery = z.input<typeof summarizeTransactionsQuery>;
export type BalancesQuery = z.input<typeof balancesQuery>;
/** The validated values, with the amount read into Money. */
export type NewTransaction = z.output<typeof createTransactionInput>;
export type TransactionChanges = z.output<typeof updateTransactionInput>;
export type TransactionListing = z.output<typeof listTransactionsQuery>;
export type TransactionFilters = z.output<typeof summarizeTransactionsQuery>;
