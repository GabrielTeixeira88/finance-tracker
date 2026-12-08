import { z } from 'zod';
import { isoDate, moneyInput } from './inputs.ts';
import { CURRENCIES, type Money, type MoneyJSON } from './money.ts';
import type { RuleIssue } from './transactions.ts';

/**
 * Money moved between two of the person's accounts. It is stored as two transactions of kind
 * `transfer`, its legs: one leaving `fromAccountId` and one arriving in `toAccountId`.
 */
export interface Transfer {
  /** Also each leg's `transferId`. */
  id: string;
  fromAccountId: string;
  toAccountId: string;
  /** The calendar day it happened, such as "2026-12-07". */
  date: string;
  /** What moved, always positive. The leg leaving the source account has it negative. */
  amount: MoneyJSON;
  description: string;
  createdAt: string;
  updatedAt: string;
}

/** The fields the rules below look at, whether a transfer is new or being changed. */
export interface TransferDraft {
  fromAccountId: string;
  toAccountId: string;
  amount: Money;
}

/**
 * Rules that need no database, shared by the API and the web forms. The server also checks
 * what needs the database: that both accounts exist, are active and use the amount's currency.
 */
export function transferRuleIssues({
  fromAccountId,
  toAccountId,
  amount,
}: TransferDraft): RuleIssue[] {
  const issues: RuleIssue[] = [];
  if (fromAccountId === toAccountId) {
    issues.push({ path: ['toAccountId'], message: 'A transfer goes to another account' });
  }
  if (!amount.fitsCurrencyDecimals()) {
    const { decimals } = CURRENCIES[amount.currency];
    issues.push({
      path: ['amount'],
      message: `${amount.currency} amounts have at most ${decimals} decimal places`,
    });
  }
  if (!amount.isPositive()) {
    issues.push({ path: ['amount'], message: 'A transfer must be a positive amount' });
  }
  return issues;
}

const id = z.string().min(1);
const description = z.string().trim().max(200);

export const createTransferInput = z
  .strictObject({
    fromAccountId: id,
    toAccountId: id,
    date: isoDate,
    amount: moneyInput,
    description: description.default(''),
  })
  .superRefine((draft, ctx) => {
    for (const issue of transferRuleIssues(draft)) ctx.addIssue({ code: 'custom', ...issue });
  });

/** Any of the fields may change. The server checks the rules again on the whole transfer. */
export const updateTransferInput = z
  .strictObject({
    fromAccountId: id.optional(),
    toAccountId: id.optional(),
    date: isoDate.optional(),
    amount: moneyInput.optional(),
    description: description.optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

/** What a client sends. */
export type CreateTransferInput = z.input<typeof createTransferInput>;
export type UpdateTransferInput = z.input<typeof updateTransferInput>;
/** The validated values, with the amount read into Money. */
export type NewTransfer = z.output<typeof createTransferInput>;
export type TransferChanges = z.output<typeof updateTransferInput>;
