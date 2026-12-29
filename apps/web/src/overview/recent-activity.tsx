import {
  addDays,
  type Category,
  formatMoney,
  Money,
  type Transaction,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { KICKER_CLASS } from '../components/kicker.ts';
import { CARD_CLASS } from '../components/section.tsx';
import { formatShortDay, formatWeekday, localToday } from '../i18n/format-day.ts';

interface RecentActivityProps {
  /** Newest first. */
  transactions: Transaction[];
  categories: Category[];
}

/** The latest income and expenses, under a heading for each day. */
export function RecentActivity({ transactions, categories }: RecentActivityProps) {
  const { t, i18n } = useTranslation();
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const today = localToday();

  function dayName(day: string): string {
    if (day === today) return t('overview.recent.today');
    if (day === addDays(today, -1)) return t('overview.recent.yesterday');
    // Only days of another year need theirs written out.
    return day.slice(0, 4) === today.slice(0, 4)
      ? formatWeekday(day, i18n.language)
      : formatShortDay(day, i18n.language);
  }

  if (transactions.length === 0) {
    return (
      <p className={`${CARD_CLASS} px-4.5 py-4 text-muted text-sm`}>{t('overview.recent.none')}</p>
    );
  }

  const days = [...new Set(transactions.map((transaction) => transaction.date))];
  return (
    <div className={`${CARD_CLASS} pb-2`}>
      {days.map((day) => (
        <section key={day}>
          <h3 className={`px-4 pt-3 pb-1 ${KICKER_CLASS}`}>{dayName(day)}</h3>
          <ul>
            {transactions
              .filter((transaction) => transaction.date === day)
              .map((transaction) => {
                const amount = Money.fromJSON(transaction.amount);
                const category = names.get(transaction.categoryId ?? '');
                return (
                  <li
                    key={transaction.id}
                    className="flex items-center justify-between gap-3 px-4 py-1.5 text-xs"
                  >
                    <span className="truncate">
                      {transaction.description ||
                        category ||
                        t(`transactions.kinds.${transaction.kind}`)}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span
                        className={`hidden rounded-full bg-sunk px-2 text-[0.65625rem] text-muted leading-[1.1875rem] sm:inline ${category ? 'font-medium uppercase tracking-wider' : 'italic'}`}
                      >
                        {category ?? t('overview.spending.uncategorized')}
                      </span>
                      <span
                        className={`min-w-24 whitespace-nowrap text-right font-medium ${amount.isPositive() ? 'text-gain' : ''}`}
                      >
                        {amount.isPositive() && '+'}
                        {formatMoney(amount, i18n.language)}
                      </span>
                    </span>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
