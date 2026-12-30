import { z } from 'zod';
import { isoDate, moneyInput } from './inputs.ts';
import { CURRENCIES, type Currency, type Money, type MoneyJSON } from './money.ts';
import { hasSanePrice, quantityInput } from './quantity.ts';

export const ASSET_CLASSES = [
  'fixed_income',
  'stock',
  'real_estate_fund',
  'etf',
  'pension',
  'crypto',
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

/** Something a person invests in, such as a share, a fund or a CDB. */
export interface Asset {
  id: string;
  /** Its ticker, or a short name for what has none, such as "CDB-2027". Always in capitals. */
  code: string;
  name: string;
  class: AssetClass;
  currency: Currency;
  createdAt: string;
  updatedAt: string;
}

/**
 * - `opening` is a position held before the first recorded purchase, at what it cost. It takes no
 *   cash from the account.
 * - `buy` and `sell` move the asset and the account's cash. Applying to a CDB and redeeming it are
 *   the same two.
 * - `dividend`, `jcp` (juros sobre capital próprio) and `income` (such as a real estate fund's)
 *   are cash an asset pays, after any tax withheld.
 * - `fee` is a cost charged on its own, about an asset or not.
 */
export const ACTIVITY_TYPES = [
  'opening',
  'buy',
  'sell',
  'dividend',
  'jcp',
  'income',
  'fee',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** The types that change how much of an asset is held, and so have a quantity. */
export const TRADE_TYPES = ['opening', 'buy', 'sell'] as const satisfies ActivityType[];
export type TradeType = (typeof TRADE_TYPES)[number];
export const isTrade = (type: ActivityType): type is TradeType =>
  (TRADE_TYPES as readonly ActivityType[]).includes(type);

/** One thing that happened in an investment account. */
export interface Activity {
  id: string;
  accountId: string;
  /** Null only for a fee that is about no asset. */
  assetId: string | null;
  type: ActivityType;
  date: string;
  /** A decimal string such as "0.0421", or null for what has no quantity. */
  quantity: string | null;
  /** What it was worth, before fees and always without a sign. */
  amount: MoneyJSON;
  /** What was charged to buy or sell, added to the cost or taken from the proceeds. */
  fees: MoneyJSON;
  createdAt: string;
  updatedAt: string;
}

/** The fields the rules below look at, whether an activity is new or being changed. */
export interface ActivityDraft {
  type: ActivityType;
  assetId: string | null;
  quantity: bigint | null;
  amount: Money;
  /** Left out, there were none. */
  fees: Money | null;
}

/** Rules that need no database, shared by the API and the web forms. */
export function activityRuleIssues({ type, assetId, quantity, amount, fees }: ActivityDraft) {
  const issues: { path: string[]; message: string }[] = [];
  const refuse = (field: string, message: string) => issues.push({ path: [field], message });
  if (assetId === null && type !== 'fee') refuse('assetId', 'Expected an asset');
  if (isTrade(type) && quantity === null) refuse('quantity', 'Expected a quantity');
  if (!isTrade(type) && quantity !== null) refuse('quantity', 'Only trades have a quantity');
  // Shares received for free have an opening position that cost nothing.
  if (amount.isNegative() || (amount.isZero() && type !== 'opening')) {
    refuse('amount', 'Expected an amount above zero');
  }
  for (const [field, money] of [['amount', amount] as const, ['fees', fees] as const]) {
    if (money && !money.fitsCurrencyDecimals()) {
      const { decimals } = CURRENCIES[money.currency];
      refuse(field, `${money.currency} amounts have at most ${decimals} decimal places`);
    }
  }
  // Fees become part of the cost, and so of the average price.
  const cost = fees?.currency === amount.currency ? amount.plus(fees) : amount;
  if (quantity !== null && !hasSanePrice(cost, quantity)) {
    refuse('quantity', 'Too small a quantity for this amount');
  }
  if (fees?.isNegative()) refuse('fees', 'Fees have no sign');
  if (fees && !fees.isZero() && type !== 'buy' && type !== 'sell') {
    refuse('fees', 'Only buying and selling have fees');
  }
  return issues;
}

const id = z.string().min(1);
const code = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .transform((value) => value.toUpperCase());
const name = z.string().trim().min(1).max(100);
const assetClass = z.enum(ASSET_CLASSES);

export const createAssetInput = z.strictObject({ code, name, class: assetClass });
export const updateAssetInput = z
  .strictObject({ code: code.optional(), name: name.optional(), class: assetClass.optional() })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

const activityFields = {
  accountId: id,
  assetId: id.nullable(),
  type: z.enum(ACTIVITY_TYPES),
  date: isoDate,
  quantity: quantityInput.nullable(),
  amount: moneyInput,
  fees: moneyInput.nullable(),
};

export const createActivityInput = z
  .strictObject({
    ...activityFields,
    assetId: activityFields.assetId.default(null),
    quantity: activityFields.quantity.default(null),
    fees: activityFields.fees.default(null),
  })
  .superRefine((draft, ctx) => {
    for (const issue of activityRuleIssues(draft)) ctx.addIssue({ code: 'custom', ...issue });
  });

/** Any of the fields may change. The server checks the rules again on the result. */
export const updateActivityInput = z
  .strictObject(activityFields)
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

/** What one of an asset was worth on a day, typed by hand. */
export interface AssetPrice {
  assetId: string;
  date: string;
  price: MoneyJSON;
}

export const assetPriceInput = z.strictObject({
  price: moneyInput.refine((price) => !price.isNegative(), {
    path: ['amount'],
    message: 'A price has no sign',
  }),
});

/** What a client sends. */
export type CreateAssetInput = z.input<typeof createAssetInput>;
export type UpdateAssetInput = z.input<typeof updateAssetInput>;
export type CreateActivityInput = z.input<typeof createActivityInput>;
export type UpdateActivityInput = z.input<typeof updateActivityInput>;
export type AssetPriceInput = z.input<typeof assetPriceInput>;
/** The validated values, with the amounts read into Money. */
export type NewAsset = z.output<typeof createAssetInput>;
export type AssetChanges = z.output<typeof updateAssetInput>;
export type NewActivity = z.output<typeof createActivityInput>;
export type ActivityChanges = z.output<typeof updateActivityInput>;
