import {
  type Category,
  type CategorySpending,
  type Currency,
  formatMoney,
  Money,
} from '@finance-tracker/core';
import { ChevronDown, ChevronRight, CircleAlert } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { DateRange } from '../components/days-form.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { filterParams } from '../transactions/filters.ts';
import { formatPercent } from './format-percent.ts';
import { percentOf } from './percent-of.ts';

/** How many categories are listed before the rest fold into one row. */
const TOP_CATEGORIES = 6;

const ROW_CLASS =
  'grid w-full grid-cols-[1.125rem_minmax(0,1fr)_auto_6.5rem] items-center gap-2.5 border-line border-t py-2 text-left text-sm sm:grid-cols-[1.125rem_minmax(0,1fr)_minmax(3.75rem,30%)_4rem_7rem]';
const PRESSABLE_CLASS =
  'transition-colors hover:bg-line/40 focus-visible:outline-2 focus-visible:outline-ink';

interface WhereItWentProps {
  /** Most spent first, as the API lists them. */
  spending: CategorySpending[];
  categories: Category[];
  currency: Currency;
  range: DateRange;
}

/** Each category's spending: the largest ones, the rest in one row, then what has none. */
export function WhereItWent({ spending, categories, currency, range }: WhereItWentProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const names = new Map(categories.map((category) => [category.id, category.name]));
  // Sizes, without the expenses' minus sign.
  const rows = spending
    .filter(({ amount }) => amount.currency === currency)
    .map(({ categoryId, amount }) => ({ categoryId, spent: Money.fromJSON(amount).negate() }));
  const sum = (items: typeof rows) =>
    Money.sum(
      items.map((row) => row.spent),
      currency,
    );
  const total = sum(rows);
  const named = rows.filter((row) => row.categoryId !== null);
  // One category too many is listed rather than folded alone.
  const cut = named.length === TOP_CATEGORIES + 1 ? named.length : TOP_CATEGORIES;
  const rest = named.slice(cut);
  const restTotal = sum(rest);
  const uncategorized = sum(rows.filter((row) => row.categoryId === null));
  let longest = restTotal;
  for (const { spent } of rows) if (spent.compare(longest) > 0) longest = spent;

  if (total.isZero()) {
    return (
      <p className={`${CARD_CLASS} px-4.5 py-4 text-muted text-sm`}>
        {t('overview.spending.none')}
      </p>
    );
  }

  /** The columns every row ends with: its bar, its share and its amount. */
  const cells = (spent: Money) => (
    <>
      {/* The amount is written out; the bar is only there to compare at a glance. */}
      <span
        aria-hidden
        className="hidden h-1.5 overflow-hidden rounded-full bg-line-strong/70 sm:block"
      >
        <span
          className="block h-full rounded-full bg-spend"
          style={{ width: `${percentOf(spent.micros, longest.micros)}%` }}
        />
      </span>
      <span className="text-right text-muted text-xs">
        {formatPercent(spent.micros, total.micros, i18n.language)}
      </span>
      <span className="whitespace-nowrap text-right font-medium text-xs">
        {formatMoney(spent, i18n.language)}
      </span>
    </>
  );

  const categoryRow = ({ categoryId, spent }: (typeof rows)[number], icon: ReactNode) => (
    <li key={categoryId}>
      <Link
        to={`/transactions?${filterParams({ categoryId: categoryId ?? undefined, ...range })}`}
        className={`${ROW_CLASS} ${PRESSABLE_CLASS}`}
      >
        {icon}
        <span className="truncate">
          {names.get(categoryId ?? '') ?? t('overview.spending.unknown')}
        </span>
        {cells(spent)}
      </Link>
    </li>
  );
  const dot = (
    <span aria-hidden className="justify-self-center">
      <span className="block size-1.5 rounded-full bg-spend" />
    </span>
  );
  const FoldIcon = open ? ChevronDown : ChevronRight;

  return (
    <ul className={`${CARD_CLASS} px-4.5 py-4 *:first:*:border-t-0`}>
      {named.slice(0, cut).map((row) => categoryRow(row, dot))}
      {rest.length > 0 && (
        <li>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={`${ROW_CLASS} ${PRESSABLE_CLASS}`}
          >
            <FoldIcon aria-hidden className="size-4 text-muted" />
            <span className="truncate">{t('overview.spending.rest', { count: rest.length })}</span>
            {cells(restTotal)}
          </button>
        </li>
      )}
      {open && rest.map((row) => categoryRow(row, <span aria-hidden />))}
      {!uncategorized.isZero() && (
        <li>
          <Link
            to={`/transactions?${filterParams({ uncategorized: true, kind: 'expense', ...range })}`}
            className={`${ROW_CLASS} ${PRESSABLE_CLASS}`}
          >
            <CircleAlert aria-hidden className="size-4 text-warn" />
            <span className="truncate">{t('overview.spending.uncategorized')}</span>
            {cells(uncategorized)}
          </Link>
        </li>
      )}
    </ul>
  );
}
