import {
  type Category,
  type CategorySpending,
  type Currency,
  formatMoney,
  Money,
  monthDays,
} from '@finance-tracker/core';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCategories } from '../categories/queries.ts';
import { LoadError } from '../components/load-error.tsx';
import { formatMonth } from '../i18n/format-day.ts';
import { filterParams } from '../transactions/filters.ts';
import { percentOf } from './percent-of.ts';
import { useSpending } from './queries.ts';
import { EXPENSES_BAR } from './series-colors.ts';

/** Where a month's money went: each category's expenses, most first. */
export function SpendingByCategory({ month }: { month: string }) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const spending = useSpending(monthDays(month));
  // Archived ones included: their expenses still happened.
  const categories = useCategories();

  let content: ReactNode;
  if (spending.isError) {
    content = <LoadError error={spending.error} onRetry={() => void spending.refetch()} />;
  } else if (categories.isError) {
    content = <LoadError error={categories.error} onRetry={() => void categories.refetch()} />;
  } else if (spending.isPending || categories.isPending) {
    content = <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>;
  } else if (spending.data.length === 0) {
    content = (
      <p className="text-sm text-paper-600 dark:text-paper-400">
        {t('overview.spending.none', { month: formatMonth(month, i18n.language) })}
      </p>
    );
  } else {
    const currencies = [...new Set(spending.data.map(({ amount }) => amount.currency))].sort();
    content = (
      <div className="flex flex-col gap-4">
        {currencies.map((currency) => (
          <SpendingList
            key={currency}
            currency={currency}
            spending={spending.data.filter(({ amount }) => amount.currency === currency)}
            categories={categories.data}
            month={month}
            showCurrency={currencies.length > 1}
          />
        ))}
      </div>
    );
  }

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="mb-3 font-semibold text-base">
        {t('overview.spending.title')}
      </h3>
      {content}
    </section>
  );
}

interface SpendingListProps {
  currency: Currency;
  /** In this currency, most spent first, as the API lists them. */
  spending: CategorySpending[];
  categories: Category[];
  month: string;
  showCurrency: boolean;
}

function SpendingList({ currency, spending, categories, month, showCurrency }: SpendingListProps) {
  const { t, i18n } = useTranslation();
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const share = new Intl.NumberFormat(i18n.language, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  // Sizes, without the expenses' minus sign.
  const rows = spending.map(({ categoryId, amount }) => ({
    categoryId,
    amount: Money.fromJSON(amount).abs(),
  }));
  const total = Money.sum(
    rows.map(({ amount }) => amount),
    currency,
  );
  let largest = 0n;
  for (const { amount } of rows) if (amount.micros > largest) largest = amount.micros;

  return (
    <div>
      {showCurrency && <h4 className="mb-2 font-medium text-sm">{currency}</h4>}
      <ol className="overflow-hidden rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 py-1.5 text-sm dark:border-paper-800">
        {rows.map(({ categoryId, amount }) => (
          <SpendingRow
            key={categoryId ?? ''}
            name={
              categoryId === null
                ? t('overview.spending.uncategorized')
                : (names.get(categoryId) ?? t('overview.spending.unknown'))
            }
            muted={categoryId === null}
            amount={formatMoney(amount, i18n.language)}
            // A share of the month's expenses, for reading; the bar compares with the largest.
            share={share.format(percentOf(amount.micros, total.micros) / 100)}
            percent={percentOf(amount.micros, largest)}
            // The transaction list can show one category, but not "no category".
            to={
              categoryId === null
                ? undefined
                : `/transactions?${filterParams({ categoryId, ...monthDays(month) })}`
            }
          />
        ))}
      </ol>
    </div>
  );
}

interface SpendingRowProps {
  name: string;
  /** For expenses without a category, set apart from the named ones. */
  muted: boolean;
  amount: string;
  share: string;
  /** The bar's length, next to the largest category's. */
  percent: number;
  /** Where the category's transactions are listed, if they can be. */
  to: string | undefined;
}

function SpendingRow({ name, muted, amount, share, percent, to }: SpendingRowProps) {
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <span
          className={`min-w-0 font-medium ${muted ? 'text-paper-600 dark:text-paper-400' : ''}`}
        >
          {name}
        </span>
        <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
          <span className="font-medium">{amount}</span>
          <span className="w-12 text-right text-paper-600 dark:text-paper-400">{share}</span>
        </span>
      </div>
      {/* The amount is written out; the bar is only there to compare at a glance. */}
      <div aria-hidden className="mt-1.5 h-1.5">
        <div
          className={`h-full min-w-0.5 rounded-r-full ${EXPENSES_BAR}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </>
  );

  return (
    <li>
      {to ? (
        <Link
          to={to}
          className="block px-4 py-2 transition-colors hover:bg-paper-50 focus-visible:outline-2 focus-visible:outline-accent-600 focus-visible:-outline-offset-2 dark:hover:bg-paper-900"
        >
          {body}
        </Link>
      ) : (
        <div className="px-4 py-2">{body}</div>
      )}
    </li>
  );
}
