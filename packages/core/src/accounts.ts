import { z } from 'zod';
import { currencyCodes, isoDate, moneyInput } from './inputs.ts';
import type { Currency } from './money.ts';

export const ACCOUNT_TYPES = ['checking', 'savings', 'credit_card', 'cash', 'other'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** An account as the API returns it. Balances are calculated from transactions, not stored. */
export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

const accountName = z.string().trim().min(1).max(100);

export const createAccountInput = z.strictObject({
  name: accountName,
  type: z.enum(ACCOUNT_TYPES),
  currency: z.enum(currencyCodes).default('BRL'),
  /**
   * What the account held before its first recorded transaction, saved with the account as its
   * opening balance, under the same rules as any transaction. It can be negative, such as a
   * card bill.
   */
  openingBalance: z.strictObject({ date: isoDate, amount: moneyInput }).optional(),
});

/** The currency cannot change: existing amounts would silently mean something else. */
export const updateAccountInput = z
  .strictObject({
    name: accountName.optional(),
    type: z.enum(ACCOUNT_TYPES).optional(),
    archived: z.boolean().optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

/** What a client sends; the currency may be left out. */
export type CreateAccountInput = z.input<typeof createAccountInput>;
/** The validated values, with defaults filled in. */
export type NewAccount = z.output<typeof createAccountInput>;
export type AccountChanges = z.output<typeof updateAccountInput>;
