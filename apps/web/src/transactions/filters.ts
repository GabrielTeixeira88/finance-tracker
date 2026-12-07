import {
  type Account,
  type Category,
  TRANSACTION_KINDS,
  type TransactionKind,
} from '@finance-tracker/core';

/** What the transaction list is narrowed to. Each one left out means "any". */
export interface TransactionListFilters {
  accountId?: string;
  categoryId?: string;
  kind?: TransactionKind;
}

/** Each filter's name in the page address. Short and stable, since people bookmark them. */
const PARAM_NAMES = { accountId: 'account', categoryId: 'category', kind: 'kind' } as const;

export function isKind(value: string | null): value is TransactionKind {
  return (TRANSACTION_KINDS as readonly (string | null)[]).includes(value);
}

/**
 * The filters in a page address. One that matches nothing, say from an old bookmark, is left
 * out, so the filters shown are always the filters applied:
 * - an account or category that does not exist
 * - a category of another kind; an opening balance has no category at all
 */
export function readFilters(
  params: URLSearchParams,
  accounts: Account[],
  categories: Category[],
): TransactionListFilters {
  const filters: TransactionListFilters = {};
  const kind = params.get(PARAM_NAMES.kind);
  if (isKind(kind)) filters.kind = kind;
  const account = accounts.find((item) => item.id === params.get(PARAM_NAMES.accountId));
  if (account) filters.accountId = account.id;
  const category = categories.find((item) => item.id === params.get(PARAM_NAMES.categoryId));
  if (category && (!filters.kind || filters.kind === category.kind)) {
    filters.categoryId = category.id;
  }
  return filters;
}

/** The page address for `filters`, without the ones left as "any". */
export function filterParams(filters: TransactionListFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of ['accountId', 'categoryId', 'kind'] as const) {
    const value = filters[key];
    if (value) params.set(PARAM_NAMES[key], value);
  }
  return params;
}

export function hasFilters(filters: TransactionListFilters): boolean {
  return filterParams(filters).size > 0;
}

/** Changes the kind, letting go of a category that belongs to another kind. */
export function withKind(
  filters: TransactionListFilters,
  kind: TransactionKind | undefined,
  categories: Category[],
): TransactionListFilters {
  const category = categories.find((item) => item.id === filters.categoryId);
  const { categoryId, ...rest } = filters;
  const keepsCategory = category && (!kind || kind === category.kind);
  return { ...rest, kind, ...(keepsCategory && { categoryId }) };
}
