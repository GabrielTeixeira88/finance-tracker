import { type CardStatement, formatMoney, Money, monthOf } from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { CARD_CLASS, Section } from '../components/section.tsx';
import { MonthBars } from './month-bars.tsx';

/** How many months are shown. */
const MONTHS = 6;

/** Whether any card has installments still to come. */
export const hasUpcoming = (statements: CardStatement[]) =>
  statements.some(({ installments }) => installments.some(({ remaining }) => remaining.length > 0));

/** What installments already bought will add to the spending of the next months. */
export function UpcomingInstallments({ statements }: { statements: CardStatement[] }) {
  const { t, i18n } = useTranslation();
  const purchases = statements
    .flatMap(({ installments }) => installments)
    .filter(({ remaining }) => remaining.length > 0);
  // Spending counts in the month of the purchase's part, not of the bill it is in.
  const byMonth = new Map<string, Money>();
  for (const { date, amount } of purchases.flatMap(({ remaining }) => remaining)) {
    const money = Money.fromJSON(amount);
    const before = byMonth.get(monthOf(date));
    byMonth.set(monthOf(date), before ? before.plus(money) : money);
  }
  const months = [...byMonth]
    .map(([month, amount]) => ({ month, amount }))
    .sort((a, b) => (a.month < b.month ? -1 : 1));

  return (
    <Section
      title={t('cards.upcoming.title')}
      action={
        <span className="text-muted text-xs">
          {formatMoney(Money.sum(byMonth.values(), 'BRL'), i18n.language)}
        </span>
      }
    >
      <div className={`${CARD_CLASS} px-4.5 py-4`}>
        <MonthBars months={months.slice(0, MONTHS)} />
        <p className="mt-3 text-muted text-xs">
          {purchases.map(({ name, number, count }) => `${name} ${number}/${count}`).join(' · ')}
        </p>
      </div>
    </Section>
  );
}
