import {
  type Account,
  addMonths,
  type CashFlowMonth,
  type CashFlowTotals,
  type Currency,
  formatMoney,
  isoMonth,
  Money,
  monthDays,
  monthOf,
} from '@finance-tracker/core';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../components/button.tsx';
import { LoadError } from '../components/load-error.tsx';
import { formatMonth, localToday } from '../i18n/format-day.ts';
import { filterParams } from '../transactions/filters.ts';
import { CashFlowHistory } from './cash-flow-history.tsx';
import { useCashFlow } from './queries.ts';
import { SpendingByCategory } from './spending-by-category.tsx';

/** The month's name in the page address, such as `?month=2026-11`. */
const MONTH_PARAM = 'month';

/** How many months the history shows, the chosen one included. */
const HISTORY_MONTHS = 6;

/** The earliest month the API accepts. */
const FIRST_MONTH = '1900-01';

function isMonth(value: string | null): value is string {
  return isoMonth.safeParse(value).success;
}

/**
 * The month the overview shows, kept in the page address so it can be bookmarked. This month
 * when the address has none, or something that is not a month.
 */
function useOverviewMonth() {
  const [params, setParams] = useSearchParams();
  const thisMonth = monthOf(localToday());
  const param = params.get(MONTH_PARAM);
  const month = isMonth(param) ? param : thisMonth;

  function setMonth(next: string) {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      // The bare address already opens on this month.
      if (next === thisMonth) updated.delete(MONTH_PARAM);
      else updated.set(MONTH_PARAM, next);
      return updated;
    });
  }

  return { month, thisMonth, setMonth };
}

/** A month's income, expenses and result, with buttons to move to other months. */
export function MonthSection({ accounts }: { accounts: Account[] }) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const { month, thisMonth, setMonth } = useOverviewMonth();
  const firstMonth = addMonths(month, 1 - HISTORY_MONTHS);
  const cashFlow = useCashFlow({
    from: firstMonth < FIRST_MONTH ? FIRST_MONTH : firstMonth,
    to: month,
  });
  const currencies = cashFlow.isSuccess ? currenciesOf(accounts, cashFlow.data) : [];
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="-ml-2 flex items-center gap-1">
          <Button
            variant="ghost"
            className="px-2"
            aria-label={t('overview.month.previous')}
            disabled={!isMonth(previous)}
            onClick={() => setMonth(previous)}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </Button>
          {/* On wider screens, wide enough for most month names, so the buttons stay put. */}
          <h2
            id={headingId}
            className="text-center font-semibold text-base first-letter:uppercase sm:min-w-44"
          >
            {formatMonth(month, i18n.language)}
          </h2>
          <Button
            variant="ghost"
            className="px-2"
            aria-label={t('overview.month.next')}
            disabled={!isMonth(next)}
            onClick={() => setMonth(next)}
          >
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        </div>
        {month !== thisMonth && (
          <Button onClick={() => setMonth(thisMonth)}>{t('overview.month.current')}</Button>
        )}
      </div>

      {cashFlow.isError ? (
        <LoadError error={cashFlow.error} onRetry={() => void cashFlow.refetch()} />
      ) : cashFlow.isPending ? (
        <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>
      ) : (
        <MonthFigures currencies={currencies} totals={cashFlow.data.at(-1)?.totals ?? []} />
      )}

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-sm">
        <p className="text-paper-600 dark:text-paper-400">{t('overview.month.note')}</p>
        <Link
          to={`/transactions?${filterParams(monthDays(month))}`}
          className="inline-flex items-center gap-1 font-medium text-accent-700 hover:underline dark:text-accent-300"
        >
          {t('overview.month.seeTransactions')}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>

      <div className="mt-8 flex flex-col gap-8">
        <SpendingByCategory month={month} />
        {cashFlow.isSuccess && <CashFlowHistory months={cashFlow.data} currencies={currencies} />}
      </div>
    </section>
  );
}

/**
 * Each currency the accounts use or that had income or expenses, so a quiet month still
 * shows zeros. Currencies are never added together.
 */
function currenciesOf(accounts: Account[], months: CashFlowMonth[]): Currency[] {
  return [
    ...new Set<Currency>([
      ...accounts.map((account) => account.currency),
      ...months.flatMap(({ totals }) => totals.map((entry) => entry.currency)),
    ]),
  ].sort();
}

interface MonthFiguresProps {
  currencies: Currency[];
  /** The month's totals: one per currency that had income or expenses. */
  totals: CashFlowTotals[];
}

/** The figures for each currency, zero when nothing came in or went out. */
function MonthFigures({ currencies, totals }: MonthFiguresProps) {
  const totalsOf = new Map(totals.map((entry) => [entry.currency, entry]));

  return (
    <div className="flex flex-col gap-4">
      {currencies.map((currency) => (
        <CurrencyFigures
          key={currency}
          currency={currency}
          totals={totalsOf.get(currency)}
          // Only needed when there is more than one.
          showCurrency={currencies.length > 1}
        />
      ))}
    </div>
  );
}

interface CurrencyFiguresProps {
  currency: Currency;
  totals: CashFlowTotals | undefined;
  showCurrency: boolean;
}

function CurrencyFigures({ currency, totals, showCurrency }: CurrencyFiguresProps) {
  const { t, i18n } = useTranslation();
  const income = totals ? Money.fromJSON(totals.income) : Money.zero(currency);
  const expenses = totals ? Money.fromJSON(totals.expenses) : Money.zero(currency);
  const format = (money: Money) => formatMoney(money, i18n.language);

  return (
    <div>
      {showCurrency && <h3 className="mb-2 font-medium text-sm">{currency}</h3>}
      {/* Rows on a phone, so the amounts line up; side by side on wider screens. */}
      <dl className="divide-y divide-paper-200 rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-paper-800 dark:border-paper-800">
        <Figure label={t('overview.month.income')} value={format(income)} />
        {/* Shown without the minus sign: the label already says the money went out. */}
        <Figure label={t('overview.month.expenses')} value={format(expenses.abs())} />
        <Figure label={t('overview.month.result')} value={format(income.plus(expenses))} />
      </dl>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-3 sm:block">
      <dt className="text-sm text-paper-600 dark:text-paper-400">{label}</dt>
      <dd className="font-semibold text-lg tabular-nums tracking-tight sm:mt-1 sm:text-2xl sm:normal-nums">
        {value}
      </dd>
    </div>
  );
}
