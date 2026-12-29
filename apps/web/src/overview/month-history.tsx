import {
  type Currency,
  type DailyCashFlow,
  formatMoney,
  type Money,
  monthDays,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { CARD_CLASS } from '../components/section.tsx';
import { formatMonth, formatShortMonthName } from '../i18n/format-day.ts';
import { flowIn } from './flow.ts';
import { percentOf } from './percent-of.ts';

interface MonthHistoryProps {
  /** Newest first. */
  months: string[];
  /** Everything that came in and went out in those months. */
  days: DailyCashFlow['days'];
  currency: Currency;
}

/** Income and spending month by month, with a thin bar for each. */
export function MonthHistory({ months, days, currency }: MonthHistoryProps) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  const rows = months.map((month) => ({ month, ...flowIn(days, monthDays(month), currency) }));
  // Both share one scale, so their bars can be compared.
  let longest = 0n;
  for (const { income, spent } of rows) {
    for (const { micros } of [income, spent]) if (micros > longest) longest = micros;
  }
  const bar = (amount: Money, color: string) => (
    <div
      className={`h-1 rounded-full ${color}`}
      style={{ width: `${percentOf(amount.micros, longest)}%` }}
    />
  );

  return (
    <div className={`${CARD_CLASS} px-4.5 py-2`}>
      <table className="w-full text-xs">
        <thead className="text-muted">
          <tr>
            <th scope="col" className="py-2 text-left font-normal">
              {t('overview.history.month')}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {t('overview.balance.income')}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {t('overview.balance.spent')}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {t('overview.balance.left')}
            </th>
          </tr>
        </thead>
        {rows.map(({ month, income, spent }) => {
          const left = income.minus(spent);
          return (
            <tbody key={month} className="border-line border-t">
              <tr>
                <th
                  scope="row"
                  title={formatMonth(month, i18n.language)}
                  className="pt-2 text-left font-normal"
                >
                  {formatShortMonthName(month, i18n.language)}
                </th>
                <td className="whitespace-nowrap pt-2 pl-2 text-right">{format(income)}</td>
                <td className="whitespace-nowrap pt-2 pl-2 text-right">{format(spent)}</td>
                <td
                  className={`whitespace-nowrap pt-2 pl-2 text-right font-medium ${left.isNegative() ? 'text-loss' : 'text-gain'}`}
                >
                  {format(left)}
                </td>
              </tr>
              {/* The amounts are written out; the bars are only there to compare at a glance. */}
              <tr aria-hidden>
                <td colSpan={4} className="pt-1.5 pb-2.5">
                  <div className="flex flex-col gap-0.5">
                    {bar(income, 'bg-gain')}
                    {bar(spent, 'bg-spend')}
                  </div>
                </td>
              </tr>
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
