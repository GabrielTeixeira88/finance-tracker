import {
  type Category,
  type CategorySpending,
  type Currency,
  formatMoney,
  formatSignedAmount,
  Money,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { CARD_CLASS } from '../components/section.tsx';

/** How many categories are listed. */
const MOST_CHANGED = 5;

interface WhatChangedProps {
  spending: CategorySpending[];
  /** The same, in the period before. */
  previous: CategorySpending[];
  categories: Category[];
  currency: Currency;
}

/** The categories whose spending moved most against the period before. */
export function WhatChanged({ spending, previous, categories, currency }: WhatChangedProps) {
  const { t, i18n } = useTranslation();

  function spentIn(list: CategorySpending[], categoryId: string): Money {
    const entry = list.find(
      (item) => item.categoryId === categoryId && item.amount.currency === currency,
    );
    return entry ? Money.fromJSON(entry.amount).negate() : Money.zero(currency);
  }

  const rows = categories
    .map(({ id, name }) => {
      const now = spentIn(spending, id);
      const before = spentIn(previous, id);
      return { id, name, now, before, change: now.minus(before) };
    })
    .filter((row) => !row.change.isZero())
    .sort((a, b) => b.change.abs().compare(a.change.abs()))
    .slice(0, MOST_CHANGED);

  if (rows.length === 0) {
    return (
      <p className={`${CARD_CLASS} px-4.5 py-4 text-muted text-sm`}>{t('overview.changes.none')}</p>
    );
  }
  return (
    <ul className={`${CARD_CLASS} divide-y divide-line px-4.5 py-2 text-sm`}>
      {rows.map(({ id, name, now, before, change }) => (
        <li key={id} className="flex flex-wrap items-center gap-x-4 py-2">
          <span className="min-w-0 grow truncate">{name}</span>
          <span className="text-muted text-xs">
            {formatMoney(before, i18n.language)} → {formatMoney(now, i18n.language)}
          </span>
          <span
            className={`min-w-24 text-right font-medium ${change.isPositive() ? 'text-loss' : 'text-gain'}`}
          >
            {formatSignedAmount(change, i18n.language)}
          </span>
        </li>
      ))}
    </ul>
  );
}
