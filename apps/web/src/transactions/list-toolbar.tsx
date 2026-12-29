import {
  type Account,
  addMonths,
  type Category,
  formatMoney,
  Money,
  type MoneyJSON,
  monthOf,
  type TransactionSummary,
} from '@finance-tracker/core';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatMonth, localToday } from '../i18n/format-day.ts';
import { FilterChips } from './filter-chips.tsx';
import {
  type FiltersChange,
  filterParams,
  MAX_SEARCH_LENGTH,
  shownMonth,
  type TransactionListFilters,
} from './filters.ts';

/** How long typing pauses before the list follows it. */
const SEARCH_DELAY_MS = 200;

interface ListToolbarProps {
  filters: TransactionListFilters;
  onChange: FiltersChange;
  accounts: Account[];
  categories: Category[];
  /** Of what the filters match, once it has loaded. */
  summary: TransactionSummary;
}

/** Everything above the list: what it shows, and what that adds up to. */
export function ListToolbar(props: ListToolbarProps) {
  const { filters, onChange, accounts, categories, summary } = props;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchField
          value={filters.search ?? ''}
          onChange={(search) => onChange({ ...filters, search }, { replace: true })}
        />
        <FilterChips
          filters={filters}
          onChange={onChange}
          accounts={accounts}
          categories={categories}
        />
        <MonthSwitcher filters={filters} onChange={onChange} overall={summary.overall} />
      </div>
      <div className="mb-2.5 flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <SummaryLine summary={summary} />
        <UncategorizedLink filters={filters} count={summary.overall.uncategorizedExpenses} />
      </div>
    </>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const [sent, setSent] = useState(value);
  // Follows the filter when it changes from outside, such as when the filters are cleared, but
  // not when it is only catching up with what was typed.
  const [applied, setApplied] = useState(value);
  if (value !== applied) {
    setApplied(value);
    if (value !== sent) {
      setText(value);
      setSent(value);
    }
  }

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => {
      setSent(text.trim());
      onChange(text.trim());
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);

  return (
    <label className="flex h-7 w-52 items-center gap-2 rounded-lg bg-sunk px-2.5 text-[0.75rem] text-muted focus-within:outline-2 focus-within:outline-ink">
      <Search aria-hidden className="size-3.5 shrink-0" />
      <input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={MAX_SEARCH_LENGTH}
        aria-label={t('transactions.filters.search')}
        placeholder={t('transactions.filters.search')}
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
      />
    </label>
  );
}

const STEP_CLASS =
  'grid size-6.5 place-items-center rounded-full border border-line bg-page text-muted shadow-sm transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-40';

interface MonthSwitcherProps {
  filters: TransactionListFilters;
  onChange: FiltersChange;
  overall: TransactionSummary['overall'];
}

/** The month on screen, and the ones next to it. Hidden while other days were chosen. */
function MonthSwitcher({ filters, onChange, overall }: MonthSwitcherProps) {
  const { t, i18n } = useTranslation();
  const today = localToday();
  const month = shownMonth(filters, today);
  if (!month) return null;
  // The first and last months with a transaction. This month is always within reach.
  const thisMonth = monthOf(today);
  const [first, last] = [monthOf(overall.firstDay ?? today), monthOf(overall.lastDay ?? today)];
  const show = (next: string) =>
    // This month is the bare address.
    onChange({ ...filters, month: next === thisMonth ? undefined : next });

  return (
    <div className="ml-auto flex items-center gap-1">
      <button
        type="button"
        aria-label={t('transactions.month.previous')}
        disabled={month <= first}
        onClick={() => show(addMonths(month, -1))}
        className={STEP_CLASS}
      >
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      <h2 className="min-w-36 text-center font-medium text-sm first-letter:uppercase">
        {formatMonth(month, i18n.language)}
      </h2>
      <button
        type="button"
        aria-label={t('transactions.month.next')}
        disabled={month >= thisMonth && month >= last}
        onClick={() => show(addMonths(month, 1))}
        className={STEP_CLASS}
      >
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </div>
  );
}

function SummaryLine({ summary: { count, totals } }: { summary: TransactionSummary }) {
  const { t, i18n } = useTranslation();
  // The empty list says so already.
  if (count === 0) return <span />;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-0.5 text-[0.75rem] text-muted">
      <span className="font-medium text-ink">{t('transactions.summary.count', { count })}</span>
      {totals.map(({ currency, income, expenses, transfers }) => {
        const amount = (value: MoneyJSON) =>
          formatMoney(Money.fromJSON(value).abs(), i18n.language);
        return (
          <span key={currency} className="contents">
            <span>
              {t('transactions.summary.expenses')}{' '}
              <b className="font-medium text-ink">{amount(expenses)}</b>
            </span>
            <span>
              {t('transactions.summary.income')}{' '}
              <b className="font-medium text-gain">{amount(income)}</b>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeftRight aria-hidden className="size-3" />
              {t('transactions.summary.transfers')} {amount(transfers)}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Every expense still without a category, whatever its month. */
const QUEUE: TransactionListFilters = {
  uncategorized: true,
  kind: 'expense',
  everything: true,
};

/** How many expenses still need a category, leading to them, or back when they are shown. */
function UncategorizedLink({ filters, count }: { filters: TransactionListFilters; count: number }) {
  const { t } = useTranslation();
  const shown = filterParams(filters).toString() === filterParams(QUEUE).toString();
  const base =
    'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[0.75rem]';

  if (count === 0 && !shown) {
    return (
      <span className={`${base} bg-gain/10 text-gain`}>
        <CircleCheck aria-hidden className="size-3.5" />
        {t('transactions.summary.allCategorized')}
      </span>
    );
  }
  const Icon = shown ? X : Tag;
  return (
    <Link
      to={shown ? '/transactions' : `/transactions?${filterParams(QUEUE)}`}
      aria-current={shown ? 'true' : undefined}
      className={`${base} border border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-ink ${shown ? 'bg-ink text-page' : 'bg-warn-soft text-warn hover:border-warn/40'}`}
    >
      <Icon aria-hidden className="size-3.5" />
      {t('transactions.summary.uncategorized', { count })}
    </Link>
  );
}
