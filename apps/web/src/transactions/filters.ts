import {
  type Account,
  type Category,
  isoDate,
  TRANSACTION_KINDS,
  type TransactionKind,
} from '@finance-tracker/core';

/** What the transaction list is narrowed to. Each one left out means "any". */
export interface TransactionListFilters {
  accountId?: string;
  categoryId?: string;
  kind?: TransactionKind;
  /** The first and last calendar days to show, both included. */
  from?: string;
  to?: string;
}

/** Applies new filters. `replace` swaps the current history entry instead of adding one. */
export type FiltersChange = (
  filters: TransactionListFilters,
  options?: { replace?: boolean },
) => void;

/** Each filter's name in the page address. Short and stable, since people bookmark them. */
const PARAM_NAMES = {
  accountId: 'account',
  categoryId: 'category',
  kind: 'kind',
  from: 'from',
  to: 'to',
} as const;
const FILTER_KEYS = ['accountId', 'categoryId', 'kind', 'from', 'to'] as const;

export function isDay(value: string | null | undefined): value is string {
  return isoDate.safeParse(value).success;
}

export function isKind(value: string | null): value is TransactionKind {
  return (TRANSACTION_KINDS as readonly (string | null)[]).includes(value);
}

/**
 * The filters in a page address. One that matches nothing, say from an old bookmark, is left
 * out, so the filters shown are always the filters applied:
 * - an account or category that does not exist
 * - a category of another kind; an opening balance has no category at all
 * - a day that is not a calendar day, or a period that ends before it starts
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
  const from = params.get(PARAM_NAMES.from);
  const to = params.get(PARAM_NAMES.to);
  if (!(isDay(from) && isDay(to) && from > to)) {
    if (isDay(from)) filters.from = from;
    if (isDay(to)) filters.to = to;
  }
  return filters;
}

/** The page address for `filters`, without the ones left as "any". */
export function filterParams(filters: TransactionListFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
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

/**
 * Changes one end of the period. When it passes the other end, the other end moves with it,
 * so the period never ends before it starts.
 */
export function withDay(
  filters: TransactionListFilters,
  end: 'from' | 'to',
  day: string | undefined,
): TransactionListFilters {
  const next = { ...filters, [end]: day };
  if (next.from && next.to && next.from > next.to) {
    if (end === 'from') next.to = next.from;
    else next.from = next.to;
  }
  return next;
}
