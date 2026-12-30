import { formatMoney, type Money } from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { formatShortMonthName } from '../i18n/format-day.ts';
import { percentOf } from '../overview/percent-of.ts';

/** What some months already have in installments, each with a bar to compare them by. */
export function MonthBars({ months }: { months: { month: string; amount: Money }[] }) {
  const { i18n } = useTranslation();
  let longest = 0n;
  for (const { amount } of months) if (amount.micros > longest) longest = amount.micros;

  return (
    <ul className="flex flex-col gap-2">
      {months.map(({ month, amount }) => (
        <li key={month} className="flex items-center gap-3 text-xs">
          <span className="w-9 shrink-0">{formatShortMonthName(month, i18n.language)}</span>
          <span aria-hidden className="h-1.5 grow overflow-hidden rounded-full bg-line-strong/50">
            <span
              className="block h-full rounded-full bg-spend/45"
              style={{ width: `${percentOf(amount.micros, longest)}%` }}
            />
          </span>
          <span className="w-24 shrink-0 whitespace-nowrap text-right font-medium">
            {formatMoney(amount, i18n.language)}
          </span>
        </li>
      ))}
    </ul>
  );
}
