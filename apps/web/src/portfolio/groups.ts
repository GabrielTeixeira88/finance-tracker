import {
  type Account,
  type Asset,
  type AssetClass,
  type Currency,
  foldText,
  Money,
  type Portfolio,
  type Position,
} from '@finance-tracker/core';
import { CLASS_ORDER } from './asset-classes.ts';

export const GROUPINGS = ['class', 'account', 'none'] as const;
export type Grouping = (typeof GROUPINGS)[number];

/** A position with what its row shows about the asset and the account. */
export interface PositionRow {
  position: Position;
  asset: Asset;
  account: Account | undefined;
}

/** The cash of an investment account. */
export interface CashRow {
  account: Account;
  balance: Money;
}

export interface PositionGroup {
  /** A class, `cash`, or an account's id. Empty for a single list. */
  key: AssetClass | 'cash' | string;
  positions: PositionRow[];
  cash: CashRow[];
  /** The positions and the cash. */
  value: Money;
  /** Only of the positions. */
  cost: Money;
  totalReturn: Money;
}

interface GroupsInput {
  portfolio: Portfolio;
  assets: Asset[];
  /** Already in the order to list them. */
  accounts: Account[];
  currency: Currency;
  /** Text to find in an asset's code or name. */
  search: string;
}

/** Splits the positions and the cash into the groups of the table, leaving out empty ones. */
export function groupPositions(
  { portfolio, assets, accounts, currency, search }: GroupsInput,
  by: Grouping,
): PositionGroup[] {
  const assetOf = new Map(assets.map((asset) => [asset.id, asset]));
  const accountOf = new Map(accounts.map((account) => [account.id, account]));
  const wanted = foldText(search.trim());
  const rows = portfolio.positions.flatMap((position): PositionRow[] => {
    const asset = assetOf.get(position.assetId);
    if (!asset || asset.currency !== currency) return [];
    if (!foldText(`${asset.code} ${asset.name}`).includes(wanted)) return [];
    return [{ position, asset, account: accountOf.get(position.accountId) }];
  });
  // Cash is not an asset to find.
  const cash = wanted
    ? []
    : accounts.flatMap((account): CashRow[] => {
        const found = portfolio.cash.find(({ accountId }) => accountId === account.id);
        const balance = found && Money.fromJSON(found.balance);
        return balance && balance.currency === currency && !balance.isZero()
          ? [{ account, balance }]
          : [];
      });

  const group = (key: string, positions: PositionRow[], cash: CashRow[]): PositionGroup => {
    const sum = (field: 'value' | 'cost' | 'totalReturn') =>
      Money.sum(
        positions.map(({ position }) => Money.fromJSON(position[field])),
        currency,
      );
    const held = Money.sum(
      cash.map(({ balance }) => balance),
      currency,
    );
    return {
      key,
      positions,
      cash,
      value: sum('value').plus(held),
      cost: sum('cost'),
      totalReturn: sum('totalReturn'),
    };
  };
  const groups =
    by === 'none'
      ? [group('', rows, cash)]
      : by === 'class'
        ? [
            ...CLASS_ORDER.map((one) =>
              group(
                one,
                rows.filter(({ asset }) => asset.class === one),
                [],
              ),
            ),
            group('cash', [], cash),
          ]
        : accounts.map(({ id }) =>
            group(
              id,
              rows.filter(({ position }) => position.accountId === id),
              cash.filter(({ account }) => account.id === id),
            ),
          );
  return groups.filter(({ positions, cash }) => positions.length + cash.length > 0);
}
