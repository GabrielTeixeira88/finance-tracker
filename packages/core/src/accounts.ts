import { z } from 'zod';
import { type CardTerms, cardTermsInput } from './cards.ts';
import { currencyCodes, isoDate, moneyInput } from './inputs.ts';
import type { Currency } from './money.ts';

/** An `investment` account holds assets, besides the cash waiting to be invested. */
export const ACCOUNT_TYPES = [
  'checking',
  'savings',
  'credit_card',
  'cash',
  'investment',
  'other',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** An account as the API returns it. Balances are calculated from transactions, not stored. */
export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  archived: boolean;
  /** A credit card's days and limit, or null until they are given and for other accounts. */
  card: CardTerms | null;
  createdAt: string;
  updatedAt: string;
}

const accountName = z.string().trim().min(1).max(100);

export const createAccountInput = z
  .strictObject({
    name: accountName,
    type: z.enum(ACCOUNT_TYPES),
    currency: z.enum(currencyCodes).default('BRL'),
    /**
     * What the account held before its first recorded transaction, saved with the account as its
     * opening balance, under the same rules as any transaction. It can be negative, such as a
     * card bill.
     */
    openingBalance: z.strictObject({ date: isoDate, amount: moneyInput }).optional(),
    card: cardTermsInput.nullable().optional(),
  })
  .refine(({ type, card }) => !card || type === 'credit_card', {
    path: ['card'],
    message: 'Only a credit card has these',
  });

/** The currency cannot change: existing amounts would silently mean something else. */
export const updateAccountInput = z
  .strictObject({
    name: accountName.optional(),
    type: z.enum(ACCOUNT_TYPES).optional(),
    archived: z.boolean().optional(),
    /** Replaces them all, or takes them away with null. */
    card: cardTermsInput.nullable().optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

/** What a client sends; the currency may be left out. */
export type CreateAccountInput = z.input<typeof createAccountInput>;
/** The validated values, with defaults filled in. */
export type NewAccount = z.output<typeof createAccountInput>;
export type UpdateAccountInput = z.input<typeof updateAccountInput>;
export type AccountChanges = z.output<typeof updateAccountInput>;
