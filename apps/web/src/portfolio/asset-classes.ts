import type { AssetClass } from '@finance-tracker/core';

/** The classes in the order the pages list them. */
export const CLASS_ORDER = [
  'stock',
  'real_estate_fund',
  'etf',
  'fixed_income',
  'pension',
  'crypto',
] as const satisfies AssetClass[];

/** Each class keeps its color on every page and chart. Cash has one too. */
export const CLASS_COLORS: Record<AssetClass | 'cash', string> = {
  fixed_income: 'var(--color-series-1)',
  stock: 'var(--color-series-2)',
  real_estate_fund: 'var(--color-series-3)',
  etf: 'var(--color-series-4)',
  pension: 'var(--color-series-5)',
  crypto: 'var(--color-series-6)',
  cash: 'var(--color-series-7)',
};
