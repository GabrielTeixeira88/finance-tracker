import { z } from 'zod';
import { CATEGORY_KINDS } from './categories.ts';
import { foldText } from './fold-text.ts';
import { amountSize } from './inputs.ts';

// A category rule gives a category to transactions that arrive without one, by their
// description. It never replaces a category, so what someone chose always stays.

export const RULE_MATCHES = ['contains', 'starts_with'] as const;
export type RuleMatch = (typeof RULE_MATCHES)[number];

export interface CategoryRule {
  id: string;
  match: RuleMatch;
  /** What the description contains or starts with, whatever its case, accents and spacing. */
  text: string;
  /** Only transactions of this account, or null for any. */
  accountId: string | null;
  /** Only amounts of at least this size, such as "42.50", whatever their sign. */
  minAmount: string | null;
  maxAmount: string | null;
  /** The category it gives. It only applies to transactions of the category's kind. */
  categoryId: string;
  active: boolean;
  /** How many transactions have the category because of it. */
  appliedCount: number;
  createdAt: string;
  updatedAt: string;
}

/** What a rule looks at, with its amounts read into micro-units. */
export interface RuleConditions {
  match: RuleMatch;
  text: string;
  accountId: string | null;
  minAmount: bigint | null;
  maxAmount: bigint | null;
}

const normalize = (text: string) => foldText(text).replaceAll(/\s+/g, ' ').trim();

export function ruleMatches(
  rule: RuleConditions,
  transaction: { description: string; accountId: string; amountMicros: bigint },
): boolean {
  if (rule.accountId !== null && rule.accountId !== transaction.accountId) return false;
  const { amountMicros } = transaction;
  const size = amountMicros < 0n ? -amountMicros : amountMicros;
  if (rule.minAmount !== null && size < rule.minAmount) return false;
  if (rule.maxAmount !== null && size > rule.maxAmount) return false;
  const [description, text] = [normalize(transaction.description), normalize(rule.text)];
  return rule.match === 'contains' ? description.includes(text) : description.startsWith(text);
}

/**
 * Sorts rules by which one wins when several match: the longest text first, since it says the
 * most, then one for a single account, then the oldest.
 */
export function compareRules(
  a: RuleConditions & { id: string },
  b: RuleConditions & { id: string },
): number {
  return (
    normalize(b.text).length - normalize(a.text).length ||
    Number(b.accountId !== null) - Number(a.accountId !== null) ||
    (a.id < b.id ? -1 : 1)
  );
}

const conditions = {
  match: z.enum(RULE_MATCHES),
  // Marks alone would match everything.
  text: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((text) => normalize(text) !== '', { message: 'Expected some text to look for' }),
  accountId: z.string().min(1).nullable(),
  minAmount: amountSize.nullable(),
  maxAmount: amountSize.nullable(),
};

/** The amounts in order. The server checks it again when only one of them changes. */
export function amountsInOrder({
  minAmount,
  maxAmount,
}: {
  minAmount?: bigint | null | undefined;
  maxAmount?: bigint | null | undefined;
}): boolean {
  return minAmount == null || maxAmount == null || minAmount <= maxAmount;
}
const outOfOrder = {
  path: ['maxAmount'],
  message: 'Expected an amount of at least "minAmount"',
};

export const createCategoryRuleInput = z
  .strictObject({
    ...conditions,
    accountId: conditions.accountId.default(null),
    minAmount: conditions.minAmount.default(null),
    maxAmount: conditions.maxAmount.default(null),
    categoryId: z.string().min(1),
    active: z.boolean().default(true),
    /** Also categorizes the transactions already in the app that have no category. */
    applyToExisting: z.boolean().default(false),
  })
  .refine(amountsInOrder, outOfOrder);

export const updateCategoryRuleInput = z
  .strictObject({
    ...conditions,
    categoryId: z.string().min(1),
    active: z.boolean(),
    applyToExisting: z.boolean(),
  })
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  })
  .refine(amountsInOrder, outOfOrder);

/** Which transactions without a category a rule would categorize, before saving it. */
export const ruleMatchesQuery = z
  .strictObject({
    match: conditions.match,
    text: conditions.text,
    accountId: z.string().min(1).optional(),
    minAmount: amountSize.optional(),
    maxAmount: amountSize.optional(),
    /** The kind of the category it would give. */
    kind: z.enum(CATEGORY_KINDS),
  })
  .refine(amountsInOrder, outOfOrder);

/** The most descriptions a rule's preview shows. */
export const MAX_RULE_EXAMPLES = 3;

export interface RuleMatches {
  count: number;
  /** Different descriptions among them, newest first, at most `MAX_RULE_EXAMPLES`. */
  examples: string[];
}

export type CreateCategoryRuleInput = z.input<typeof createCategoryRuleInput>;
export type UpdateCategoryRuleInput = z.input<typeof updateCategoryRuleInput>;
export type RuleMatchesQuery = z.input<typeof ruleMatchesQuery>;
export type NewCategoryRule = z.output<typeof createCategoryRuleInput>;
export type CategoryRuleChanges = z.output<typeof updateCategoryRuleInput>;
export type RuleMatchesFilter = z.output<typeof ruleMatchesQuery>;
