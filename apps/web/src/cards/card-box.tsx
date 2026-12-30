import {
  type Account,
  addMonths,
  type CardBill,
  type CardStatement,
  formatMoney,
  Money,
} from '@finance-tracker/core';
import { Calendar, CircleCheck, Clock, CreditCard } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { KICKER_CLASS } from '../components/kicker.ts';
import { CARD_CLASS } from '../components/section.tsx';
import { formatDayAndMonth, formatMonthName } from '../i18n/format-day.ts';
import { percentOf } from '../overview/percent-of.ts';
import { HeroAmount } from '../overview/spending-summary.tsx';
import { MonthBars } from './month-bars.tsx';

/** How many of the next bills are shown. */
const NEXT_BILLS = 3;

/** What a bill that has not opened yet already has, with what is still expected in it. */
const inAdvance = ({ total, expected }: CardBill) =>
  Money.fromJSON(total).plus(Money.fromJSON(expected));

interface CardBoxProps {
  card: Account;
  statement: CardStatement;
}

/** A card at a glance: its open bill, its limit, and what installments add to the next bills. */
export function CardBox({ card, statement }: CardBoxProps) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  const day = (date: string) => formatDayAndMonth(date, i18n.language);
  const { bills, openMonth, installments } = statement;
  const open = bills.find(({ month }) => month === openMonth);
  const last = bills.find(({ month }) => month === addMonths(openMonth, -1));
  const next = bills.filter(({ month }) => month > openMonth).slice(0, NEXT_BILLS);
  const nextMonths = next
    .map((bill) => ({ month: bill.month, amount: inAdvance(bill) }))
    .filter(({ amount }) => amount.isPositive());
  if (!open) return null;

  return (
    <div className={`${CARD_CLASS} px-4.5 py-4`}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 font-medium text-sm">
          <CreditCard aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{card.name}</span>
        </p>
        <span className="shrink-0 rounded-full bg-sunk px-2 text-[0.6875rem] text-muted leading-5">
          {t('cards.box.open')}
        </span>
      </div>
      <HeroAmount
        amount={Money.fromJSON(open.total)}
        className="mt-2.5 text-2xl tracking-[-0.03em]"
      />
      <p className="mt-0.5 text-muted text-xs">
        {t('cards.box.days', {
          month: formatMonthName(open.month, i18n.language),
          closing: day(open.closingDate),
          due: day(open.dueDate),
        })}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5 text-muted text-xs">
        <Calendar aria-hidden className="size-3.5" />
        {t('cards.bestDay', { day: Number(open.closingDate.slice(8)) })}
      </p>
      <Limit card={card} statement={statement} />
      {nextMonths.length > 0 && (
        <>
          <h3 className={`mt-5 mb-2.5 ${KICKER_CLASS}`}>{t('cards.box.next')}</h3>
          <MonthBars months={nextMonths} />
        </>
      )}
      {installments.length > 0 && (
        <>
          <h3 className={`mt-5 mb-1 ${KICKER_CLASS}`}>{t('cards.box.installments')}</h3>
          <ul>
            {installments.map(({ name, number, count, amount }, index) => (
              <li
                // The same store can have two purchases on the same part.
                // biome-ignore lint/suspicious/noArrayIndexKey: the list is never reordered
                key={index}
                className="flex items-center justify-between gap-3 py-1.5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm">{name}</span>
                  <span className="block text-muted text-xs">
                    {t('cards.box.parts', { count, amount: format(Money.fromJSON(amount)) })}
                  </span>
                </span>
                <span className="whitespace-nowrap text-right">
                  <span className="block font-medium text-sm">
                    {number}/{count}
                  </span>
                  <span className="block text-muted text-xs">
                    {number === count
                      ? t('cards.box.lastPart')
                      : t('cards.box.partsLeft', { count: count - number })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {last && <LastBill bill={last} />}
    </div>
  );
}

/** The bill before the open one: whether it was paid, or when it is due. */
function LastBill({ bill }: { bill: CardBill }) {
  const { t, i18n } = useTranslation();
  const paid = bill.status === 'paid';
  const Icon = paid ? CircleCheck : Clock;
  const month = formatMonthName(bill.month, i18n.language);

  return (
    <p className="mt-3 flex items-center justify-between gap-3 border-line border-t pt-3 text-xs">
      <span className="flex items-center gap-1.5">
        <Icon aria-hidden className={`size-4 ${paid ? 'text-gain' : 'text-warn'}`} />
        {paid
          ? t('cards.box.lastPaid', { month })
          : t(bill.status === 'overdue' ? 'cards.box.lastOverdue' : 'cards.box.lastDue', {
              month,
              day: formatDayAndMonth(bill.dueDate, i18n.language),
            })}
      </span>
      <span className="text-muted">
        {formatMoney(Money.fromJSON(paid ? bill.total : bill.unpaid), i18n.language)}
      </span>
    </p>
  );
}

/** How much of the limit is taken, by what is owed now and by the installments to come. */
function Limit({ card, statement: { bills, openMonth, available } }: CardBoxProps) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  if (!card.card?.limit || !available) return null;
  const limit = Money.fromJSON(card.card.limit);
  const free = Money.fromJSON(available);
  const later = Money.sum(
    bills.map((bill) => (bill.month > openMonth ? inAdvance(bill) : Money.fromJSON(bill.expected))),
    card.currency,
  );
  const now = limit.minus(free).minus(later);
  const width = (part: Money) => Math.min(100, percentOf(part.micros, limit.micros));
  const parts = [
    { key: 'now', label: t('cards.box.now'), color: 'bg-spend', width: width(now) },
    { key: 'later', label: t('cards.box.later'), color: 'bg-spend/45', width: width(later) },
  ];

  return (
    <div className="mt-3.5">
      <p className="flex justify-between gap-3 text-muted text-xs">
        <span>{t('cards.box.limit')}</span>
        <span className="whitespace-nowrap">
          {t('cards.box.available', { available: format(free), limit: format(limit) })}
        </span>
      </p>
      <span aria-hidden className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-line-strong/70">
        {parts.map((part) => (
          <span key={part.key} className={part.color} style={{ width: `${part.width}%` }} />
        ))}
      </span>
      <p aria-hidden className="mt-2 flex flex-wrap gap-x-3.5 text-muted text-xs">
        {parts.map((part) => (
          <span key={part.key} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-xs ${part.color}`} />
            {part.label}
          </span>
        ))}
      </p>
    </div>
  );
}
