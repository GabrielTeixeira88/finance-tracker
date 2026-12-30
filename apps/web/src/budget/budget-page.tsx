import {
  addMonths,
  type Category,
  formatMoney,
  isoMonth,
  Money,
  type MonthBudget,
  monthDays,
  monthOf,
} from '@finance-tracker/core';
import { ArrowRight, CircleAlert, Pencil, PiggyBank, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { useCardStatements } from '../cards/queries.ts';
import { hasUpcoming, UpcomingInstallments } from '../cards/upcoming-installments.tsx';
import { useCategories } from '../categories/queries.ts';
import { buttonClass } from '../components/button.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { KICKER_CLASS } from '../components/kicker.ts';
import { LoadError } from '../components/load-error.tsx';
import { MonthStepper } from '../components/month-stepper.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { FixedBillsSection } from '../fixed-bills/fixed-bills-section.tsx';
import { useFixedBills } from '../fixed-bills/queries.ts';
import { formatMonth, localToday } from '../i18n/format-day.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { formatPercent } from '../overview/format-percent.ts';
import { HeroAmount } from '../overview/spending-summary.tsx';
import { filterParams } from '../transactions/filters.ts';
import { formatChange, partOf } from './amounts.ts';
import { BudgetBar } from './budget-bar.tsx';
import { useBudget } from './queries.ts';
import { type BudgetRow, budgetRows } from './rows.ts';

/** How many months back the page goes. */
const MONTHS_BACK = 12;

/** Orçamento: each category's target for a month next to what was spent in it. */
export function BudgetPage() {
  const { t } = useTranslation();
  const today = localToday();
  const thisMonth = monthOf(today);
  const firstMonth = addMonths(thisMonth, -MONTHS_BACK);
  const [params, setParams] = useSearchParams();
  const asked = isoMonth.safeParse(params.get('month')).data;
  const month = asked && asked >= firstMonth && asked <= thisMonth ? asked : thisMonth;
  const show = (next: string) => setParams(next === thisMonth ? {} : { month: next });

  const budget = useBudget(month);
  // Archived ones included: something may have been spent in them that month.
  const categories = useCategories();
  const accounts = useAccounts();
  const bills = useFixedBills(month);
  const cards = useCardStatements(today);
  const failed = [budget, categories, accounts, bills, cards].find((query) => query.isError);

  return (
    <>
      <TopBar
        title={t('budget.title')}
        back={{ to: '/', label: t('budget.back') }}
        actions={
          <>
            <MonthStepper
              month={month}
              onPrevious={month > firstMonth ? () => show(addMonths(month, -1)) : undefined}
              onNext={month < thisMonth ? () => show(addMonths(month, 1)) : undefined}
            />
            <Link to="/budget/edit" className={buttonClass('secondary')}>
              <Pencil aria-hidden className="size-3.5" />
              {t('budget.edit')}
            </Link>
          </>
        }
      />
      <div className="px-4 pt-1.5 pb-12 md:px-7">
        {failed ? (
          <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
        ) : budget.data && categories.data && accounts.data && bills.data && cards.data ? (
          <div className={budget.isPlaceholderData || bills.isPlaceholderData ? 'invisible' : ''}>
            <Month budget={budget.data} categories={categories.data} today={today} />
            <div
              className={`mt-6 grid items-start gap-x-7 gap-y-6 ${hasUpcoming(cards.data) ? 'xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : ''}`}
            >
              <FixedBillsSection
                bills={bills.data}
                accounts={accounts.data}
                categories={categories.data}
              />
              {hasUpcoming(cards.data) && <UpcomingInstallments statements={cards.data} />}
            </div>
          </div>
        ) : (
          <p className="text-muted text-sm">{t('common.loading')}</p>
        )}
      </div>
    </>
  );
}

interface MonthProps {
  budget: MonthBudget;
  categories: Category[];
  today: string;
}

function Month({ budget, categories, today }: MonthProps) {
  const { t, i18n } = useTranslation();
  const rows = budgetRows(budget.categories);

  if (!rows.some((row) => row.target)) {
    return (
      <EmptyState
        icon={PiggyBank}
        title={t('budget.empty.title', { month: formatMonth(budget.month, i18n.language) })}
        description={t('budget.empty.description')}
      >
        <Link to="/budget/edit" className={buttonClass('primary')}>
          {t('budget.empty.action')}
        </Link>
      </EmptyState>
    );
  }
  return (
    <>
      <Totals budget={budget} today={today} />
      <CategoryTable budget={budget} rows={rows} categories={categories} today={today} />
    </>
  );
}

/** The month as a whole, in four figures. */
function Totals({ budget: { month, categories, totals }, today }: Omit<MonthProps, 'categories'>) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  const target = Money.fromJSON(totals.target);
  const spent = Money.fromJSON(totals.spent).negate();
  const left = Money.fromJSON(totals.left);
  const carried = Money.fromJSON(totals.carried);
  const outside = Money.fromJSON(totals.spentOutside).negate();
  const days = Number(monthDays(month).to.slice(8));
  const current = month === monthOf(today);
  const daysLeft = days - Number(today.slice(8));

  return (
    <dl
      className={`${CARD_CLASS} grid grid-cols-2 divide-line overflow-hidden lg:grid-cols-4 lg:divide-x`}
    >
      <Figure
        label={t('budget.totals.target')}
        amount={target}
        detail={t('budget.totals.categories', {
          count: categories.filter((category) => category.target).length,
        })}
      />
      <Figure
        label={t('budget.totals.spent')}
        amount={spent}
        detail={[
          target.isPositive() &&
            t('budget.totals.share', {
              share: formatPercent(spent.micros, target.micros, i18n.language),
            }),
          !outside.isZero() && t('budget.totals.outside', { amount: format(outside) }),
        ]}
      />
      <Figure
        label={t('budget.totals.left')}
        amount={left}
        tone={left.isNegative() ? 'text-loss' : ''}
        detail={[
          current ? t('budget.totals.daysLeft', { count: daysLeft }) : t('budget.totals.closed'),
          !carried.isZero() &&
            t('budget.totals.carried', { amount: formatChange(carried, i18n.language) }),
        ]}
      />
      {current ? (
        <Figure
          label={t('budget.totals.perDay')}
          amount={
            left.isPositive() && daysLeft > 0 ? partOf(left, daysLeft) : Money.zero(left.currency)
          }
          detail={t('budget.totals.perDayDetail')}
        />
      ) : (
        <Figure
          label={t('budget.totals.average')}
          amount={partOf(spent, days)}
          detail={t('budget.totals.days', { count: days })}
        />
      )}
    </dl>
  );
}

interface FigureProps {
  label: string;
  amount: Money;
  /** What goes under the amount; the parts that are false are left out. */
  detail: string | (string | false)[];
  tone?: string;
}

function Figure({ label, amount, detail, tone = '' }: FigureProps) {
  return (
    <div className="min-w-0 px-4 pt-3 pb-3.5">
      <dt className={KICKER_CLASS}>{label}</dt>
      <dd className="mt-0.5">
        <HeroAmount
          amount={amount}
          className={`text-[1.1875rem] leading-normal tracking-[-0.03em] ${tone}`}
        />
        <p className="mt-0.5 text-muted text-xs">{[detail].flat().filter(Boolean).join(' · ')}</p>
      </dd>
    </div>
  );
}

const HEAD_CLASS = 'whitespace-nowrap px-3.5 py-2.5 font-medium text-muted text-xs';
const CELL_CLASS = 'border-line border-t px-3.5 py-2.5';
const NUMBER_CLASS = `${CELL_CLASS} whitespace-nowrap text-right`;

interface CategoryTableProps extends MonthProps {
  rows: BudgetRow[];
}

function CategoryTable({ budget, rows, categories, today }: CategoryTableProps) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const range = monthDays(budget.month);
  const pace =
    budget.month === monthOf(today)
      ? (Number(today.slice(8)) / Number(range.to.slice(8))) * 100
      : null;
  const uncategorized = Money.fromJSON(budget.uncategorized).negate();
  const none = <span className="text-faint">—</span>;

  return (
    <div className={`${CARD_CLASS} mt-3.5 overflow-x-auto`}>
      <table className="w-full text-sm">
        <thead className="bg-sunk/60">
          <tr>
            <th scope="col" className={`${HEAD_CLASS} text-left`}>
              {t('budget.table.category')}
            </th>
            <NumberHead>{t('budget.table.target')}</NumberHead>
            <NumberHead title={t('budget.table.carriedHint')}>
              {t('budget.table.carried')}
            </NumberHead>
            <NumberHead>{t('budget.table.spent')}</NumberHead>
            <NumberHead>{t('budget.table.left')}</NumberHead>
            <th scope="col" className={`${HEAD_CLASS} text-left`}>
              {t('budget.table.progress')}
            </th>
            <NumberHead>%</NumberHead>
          </tr>
        </thead>
        <tbody>
          {rows.map(
            ({ categoryId, target, carried, rolloverSince, spent, left, available, over }) => (
              <tr key={categoryId} className="transition-colors hover:bg-line/40">
                <th scope="row" className={`${CELL_CLASS} text-left font-medium`}>
                  <Link
                    to={`/transactions?${filterParams({ categoryId, ...range })}`}
                    className="rounded hover:underline focus-visible:outline-2 focus-visible:outline-ink"
                  >
                    {names.get(categoryId) ?? t('overview.spending.unknown')}
                  </Link>
                </th>
                <td className={NUMBER_CLASS}>{target ? format(target) : none}</td>
                <td
                  className={`${NUMBER_CLASS} ${carried?.isNegative() ? 'text-loss' : carried?.isPositive() ? 'text-gain' : 'text-muted'}`}
                  title={
                    rolloverSince
                      ? t('budget.table.carriedSince', {
                          month: formatMonth(rolloverSince, i18n.language),
                        })
                      : undefined
                  }
                >
                  {carried && target ? formatChange(carried, i18n.language) : none}
                </td>
                <td className={NUMBER_CLASS}>{format(spent)}</td>
                <td className={`${NUMBER_CLASS} ${over ? 'text-loss' : ''}`}>
                  {left ? format(left) : none}
                </td>
                <td className={`${CELL_CLASS} w-60 min-w-36`}>
                  {available && (
                    <BudgetBar spent={spent} available={available} over={over} pace={pace} />
                  )}
                </td>
                <td className={`${NUMBER_CLASS} text-xs ${over ? 'text-loss' : 'text-muted'}`}>
                  {over && (
                    <>
                      <TriangleAlert aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
                      <span className="sr-only">{t('budget.table.over')} </span>
                    </>
                  )}
                  {available?.isPositive()
                    ? formatPercent(spent.micros, available.micros, i18n.language)
                    : none}
                </td>
              </tr>
            ),
          )}
          {!uncategorized.isZero() && (
            <tr>
              <th scope="row" className={`${CELL_CLASS} text-left font-medium`}>
                <CircleAlert aria-hidden className="mr-2 inline size-4 text-warn" />
                {t('overview.spending.uncategorized')}
              </th>
              <td className={NUMBER_CLASS}>{none}</td>
              <td className={NUMBER_CLASS}>{none}</td>
              <td className={NUMBER_CLASS}>{format(uncategorized)}</td>
              <td className={NUMBER_CLASS}>{none}</td>
              <td className={CELL_CLASS} colSpan={2}>
                <Link
                  to={`/transactions?${filterParams({ uncategorized: true, kind: 'expense', ...range })}`}
                  className="inline-flex items-center gap-1 rounded text-muted text-xs transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                >
                  {t('budget.table.categorize')}
                  <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function NumberHead({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <th scope="col" title={title} className={`${HEAD_CLASS} text-right`}>
      {children}
    </th>
  );
}
