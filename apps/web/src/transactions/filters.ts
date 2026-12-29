import {
  type Account,
  amountSize,
  type Category,
  isoDate,
  isoMonth,
  monthDays,
  monthOf,
  type SummarizeTransactionsQuery,
  TRANSACTION_KINDS,
  type TransactionKind,
} from '@finance-tracker/core';

/**
 * What the transaction list is narrowed to. Each one left out means "any", except for the days:
 * the list shows one month unless `from`, `to` or `everything` say otherwise.
 */
export interface TransactionListFilters {
  /** Part of the description. */
  search?: string;
  accountId?: string;
  categoryId?: string;
  /** Only what has no category yet. Never set along with `categoryId`. */
  uncategorized?: boolean;
  kind?: TransactionKind;
  /** Exact decimal strings such as "42.50", compared without the sign. */
  minAmount?: string;
  maxAmount?: string;
  /** Such as "2026-11". This month when left out. */
  month?: string;
  /** The first and last calendar days to show, both included, in place of a month. */
  from?: string;
  to?: string;
  /** Every day there is, in place of a month. */
  everything?: boolean;
}

/** Applies new filters. `replace` swaps the current history entry instead of adding one. */
export type FiltersChange = (
  filters: TransactionListFilters,
  options?: { replace?: boolean },
) => void;

function isDay(value: string | null): value is string {
  return isoDate.safeParse(value).success;
}

export function isKind(value: string | null): value is TransactionKind {
  return (TRANSACTION_KINDS as readonly (string | null)[]).includes(value);
}

/** The longest text the API searches for. */
export const MAX_SEARCH_LENGTH = 200;

/** Only income and expenses have categories. */
export function hasCategories(kind: TransactionKind | undefined): boolean {
  return kind !== 'opening_balance' && kind !== 'transfer';
}

/** The micro-units of an amount in the page address, or null when it is not one. */
function sizeOf(value: string | null): bigint | null {
  return value === null ? null : (amountSize.safeParse(value).data ?? null);
}

/**
 * The filters in a page address. One that matches nothing, say from an old bookmark, is left
 * out, so the filters shown are always the filters applied:
 * - an account or category that does not exist
 * - a category of another kind; an opening balance has no category at all
 * - something that is not an amount, or a smallest amount above the largest
 * - a day that is not a calendar day, or a period that ends before it starts
 */
export function readFilters(
  params: URLSearchParams,
  accounts: Account[],
  categories: Category[],
): TransactionListFilters {
  const filters: TransactionListFilters = {};
  const search = params.get('q')?.trim().slice(0, MAX_SEARCH_LENGTH);
  if (search) filters.search = search;
  const kind = params.get('kind');
  if (isKind(kind)) filters.kind = kind;
  const account = accounts.find((item) => item.id === params.get('account'));
  if (account) filters.accountId = account.id;
  const category = categories.find((item) => item.id === params.get('category'));
  if (category && (!filters.kind || filters.kind === category.kind)) {
    filters.categoryId = category.id;
  } else if (params.get('category') === 'none' && hasCategories(filters.kind)) {
    filters.uncategorized = true;
  }
  const [min, max] = [params.get('min'), params.get('max')];
  const [smallest, largest] = [sizeOf(min), sizeOf(max)];
  if (smallest === null || largest === null || smallest <= largest) {
    if (min !== null && smallest !== null) filters.minAmount = min;
    if (max !== null && largest !== null) filters.maxAmount = max;
  }
  return { ...filters, ...readDays(params) };
}

function readDays(params: URLSearchParams): TransactionListFilters {
  const [from, to] = [params.get('from'), params.get('to')];
  const ordered = !(isDay(from) && isDay(to) && from > to);
  if (ordered && (isDay(from) || isDay(to))) {
    return { ...(isDay(from) && { from }), ...(isDay(to) && { to }) };
  }
  if (params.get('period') === 'all') return { everything: true };
  const month = isoMonth.safeParse(params.get('month')).data;
  return month ? { month } : {};
}

/** The page address for `filters`, without the ones left as "any". People bookmark these. */
export function filterParams(filters: TransactionListFilters): URLSearchParams {
  const values = {
    q: filters.search,
    account: filters.accountId,
    category: filters.uncategorized ? 'none' : filters.categoryId,
    kind: filters.kind,
    min: filters.minAmount,
    max: filters.maxAmount,
    month: filters.month,
    from: filters.from,
    to: filters.to,
    period: filters.everything ? 'all' : undefined,
  };
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) if (value) params.set(name, value);
  return params;
}

/** The month on screen, or null when the filters show other days. */
export function shownMonth(filters: TransactionListFilters, today: string): string | null {
  if (filters.from || filters.to || filters.everything) return null;
  return filters.month ?? monthOf(today);
}

/** Whether anything but the month was chosen. */
export function hasFilters({ month: _, ...filters }: TransactionListFilters): boolean {
  return filterParams(filters).size > 0;
}

/** Takes every filter away. The month stays: it is where the list is, not what it leaves out. */
export function withoutFilters({ month }: TransactionListFilters): TransactionListFilters {
  return month ? { month } : {};
}

/** What to ask the API for: the transactions to list, each transfer once. */
export function toQuery(
  filters: TransactionListFilters,
  today: string,
): SummarizeTransactionsQuery {
  const { month: _, everything: __, uncategorized, ...rest } = filters;
  const month = shownMonth(filters, today);
  return {
    ...rest,
    ...(uncategorized && { uncategorized: 'true' }),
    ...(month && monthDays(month)),
    transfers: 'once',
  };
}

/** Changes the kind, letting go of a category that belongs to another kind. */
export function withKind(
  filters: TransactionListFilters,
  kind: TransactionKind | undefined,
  categories: Category[],
): TransactionListFilters {
  const category = categories.find((item) => item.id === filters.categoryId);
  const { categoryId, uncategorized, ...rest } = filters;
  const keepsCategory = category && (!kind || kind === category.kind);
  return {
    ...rest,
    kind,
    ...(keepsCategory && { categoryId }),
    ...(uncategorized && hasCategories(kind) && { uncategorized }),
  };
}

/** Changes the days, letting go of whatever said them before. */
export function withDays(
  { month: _, from: __, to: ___, everything: ____, ...filters }: TransactionListFilters,
  days: Pick<TransactionListFilters, 'month' | 'from' | 'to' | 'everything'>,
): TransactionListFilters {
  return { ...filters, ...days };
}
