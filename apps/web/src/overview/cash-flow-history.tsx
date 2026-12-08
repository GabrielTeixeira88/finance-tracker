import { type CashFlowMonth, type Currency, formatMoney, Money } from '@finance-tracker/core';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formatShortMonth } from '../i18n/format-day.ts';
import { barPercent } from './bar-percent.ts';

// Checked with the palette validator against the light and dark backgrounds: the two stay
// apart for colour-blind readers too. Red and green are kept for money in and out.
const INCOME_BAR = 'bg-emerald-600';
const EXPENSES_BAR = 'bg-red-600 dark:bg-red-500';

// On the text's baseline, so a row's amounts line up whether or not a bar is below them.
const CELL = 'px-2 py-2 align-baseline sm:px-3';

interface CashFlowHistoryProps {
  /** Oldest first, as the API lists them. */
  months: CashFlowMonth[];
  currencies: Currency[];
}

/** Income and expenses month by month: a table, with a thin bar under each amount. */
export function CashFlowHistory({ months, currencies }: CashFlowHistoryProps) {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="mb-3 font-semibold text-base">
        {t('overview.history.title', { count: months.length })}
      </h3>
      <div className="flex flex-col gap-4">
        {currencies.map((currency) => (
          <HistoryTable
            key={currency}
            currency={currency}
            months={months}
            showCurrency={currencies.length > 1}
          />
        ))}
      </div>
    </section>
  );
}

interface HistoryTableProps {
  currency: Currency;
  months: CashFlowMonth[];
  showCurrency: boolean;
}

function HistoryTable({ currency, months, showCurrency }: HistoryTableProps) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  // Newest first, so the chosen month is on top.
  const rows = months
    .map(({ month, totals }) => {
      const entry = totals.find((item) => item.currency === currency);
      return {
        month,
        income: entry ? Money.fromJSON(entry.income) : Money.zero(currency),
        expenses: entry ? Money.fromJSON(entry.expenses) : Money.zero(currency),
      };
    })
    .reverse();
  // Income and expenses share one scale, so their bars can be compared.
  let longest = 0n;
  for (const { income, expenses } of rows) {
    for (const size of [income.abs().micros, expenses.abs().micros]) {
      if (size > longest) longest = size;
    }
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-sm">
        {showCurrency && <caption className={`${CELL} text-left font-medium`}>{currency}</caption>}
        <thead className="text-zinc-600 dark:text-zinc-400">
          <tr className="border-zinc-200 border-b dark:border-zinc-800">
            <th scope="col" className={`${CELL} text-left font-medium`}>
              {t('overview.history.month')}
            </th>
            <th scope="col" className={`${CELL} text-right font-medium`}>
              <SeriesName bar={INCOME_BAR}>{t('overview.month.income')}</SeriesName>
            </th>
            <th scope="col" className={`${CELL} text-right font-medium`}>
              <SeriesName bar={EXPENSES_BAR}>{t('overview.month.expenses')}</SeriesName>
            </th>
            {/* The figures above show the chosen month's result on a phone. */}
            <th scope="col" className={`${CELL} hidden text-right font-medium sm:table-cell`}>
              {t('overview.month.result')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.map(({ month, income, expenses }) => (
            <tr key={month}>
              <th scope="row" className={`${CELL} whitespace-nowrap text-left font-normal`}>
                {formatShortMonth(month, i18n.language)}
              </th>
              <AmountCell
                amount={format(income)}
                percent={barPercent(income.micros, longest)}
                bar={INCOME_BAR}
              />
              <AmountCell
                amount={format(expenses.abs())}
                percent={barPercent(expenses.micros, longest)}
                bar={EXPENSES_BAR}
              />
              <td
                className={`${CELL} hidden whitespace-nowrap text-right tabular-nums sm:table-cell`}
              >
                {format(income.plus(expenses))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A column name with the colour of its bars beside it, as the legend. */
function SeriesName({ bar, children }: { bar: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={`size-2.5 rounded-sm ${bar}`} />
      {children}
    </span>
  );
}

interface AmountCellProps {
  amount: string;
  /** The bar's length, as a share of the track. */
  percent: number;
  bar: string;
}

function AmountCell({ amount, percent, bar }: AmountCellProps) {
  return (
    <td className={`${CELL} text-right`}>
      <span className="whitespace-nowrap tabular-nums">{amount}</span>
      {/*
       * The amount is written out, so the bar is only there to compare months at a glance.
       * Its track is as wide in every column, which keeps one scale for both.
       */}
      <div aria-hidden className="mt-1 ml-auto flex h-1.5 w-16 justify-end sm:w-32">
        {percent > 0 && (
          <div className={`min-w-0.5 rounded-l-full ${bar}`} style={{ width: `${percent}%` }} />
        )}
      </div>
    </td>
  );
}
