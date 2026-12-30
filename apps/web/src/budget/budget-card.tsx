import {
  type Category,
  type FixedBillInMonth,
  formatMoney,
  Money,
  type MonthBudget,
} from '@finance-tracker/core';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '../components/button.tsx';
import { KICKER_CLASS } from '../components/kicker.ts';
import { CARD_CLASS } from '../components/section.tsx';
import { HeroAmount } from '../overview/spending-summary.tsx';
import { BudgetBar } from './budget-bar.tsx';
import { budgetPace } from './pace.ts';
import { PaceChart } from './pace-chart.tsx';
import { budgetRows } from './rows.ts';

/** How many categories are listed, those closest to their target first. */
const TOP_CATEGORIES = 5;

interface BudgetCardProps {
  /** This month's. */
  budget: MonthBudget;
  categories: Category[];
  /** As they stand this month. */
  bills: FixedBillInMonth[];
  today: string;
}

/** What is left of this month's targets, how spending keeps up with them, and the categories that need the most attention. */
export function BudgetCard({ budget, categories, bills, today }: BudgetCardProps) {
  const { t, i18n } = useTranslation();
  const format = (money: Money) => formatMoney(money, i18n.language);
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const planned = budgetRows(budget.categories).filter((row) => row.target);
  const target = Money.fromJSON(budget.totals.target);
  const left = Money.fromJSON(budget.totals.left);

  if (planned.length === 0) {
    return (
      <div
        className={`${CARD_CLASS} flex flex-wrap items-center justify-between gap-3 px-4.5 py-4`}
      >
        <p className="text-muted text-sm">{t('overview.budget.none')}</p>
        <Link to="/budget/edit" className={buttonClass('secondary')}>
          {t('budget.empty.action')}
        </Link>
      </div>
    );
  }

  const pace = budgetPace(budget, bills, today);
  const ahead = pace.under.isNegative();
  const StatusIcon = ahead ? TriangleAlert : CircleCheck;
  return (
    <div className={`${CARD_CLASS} px-4.5 py-4`}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-medium text-sm">
          <StatusIcon aria-hidden className={`size-4 ${ahead ? 'text-warn' : 'text-gain'}`} />
          {t(ahead ? 'overview.budget.aheadOfPace' : 'overview.budget.onPace')}
        </p>
        <p className="text-muted text-xs">
          {t('overview.budget.day', { day: pace.spent.length, last: pace.planned.length })}
        </p>
      </div>
      <p className="sr-only">{t('budget.totals.left')}</p>
      <HeroAmount
        amount={left}
        className={`mt-3 text-2xl tracking-[-0.03em] ${left.isNegative() ? 'text-loss' : ''}`}
      />
      <p className="mt-0.5 text-muted text-xs">
        {t('overview.budget.ofTarget', { target: format(target) })}
      </p>
      <PaceChart pace={pace} />
      <dl className="mt-3.5 flex justify-between gap-4 border-line border-t pt-3">
        <div>
          <dt className={KICKER_CLASS}>{t('overview.budget.soFar')}</dt>
          <dd className="mt-0.5 font-medium text-sm">
            {format(pace.spent.at(-1) ?? Money.zero(target.currency))}
          </dd>
        </div>
        <div className="text-right">
          <dt className={KICKER_CLASS}>{t('overview.budget.forecast')}</dt>
          <dd className="mt-0.5 font-medium text-sm">{format(pace.forecast)}</dd>
        </div>
      </dl>
      <h3 className={`mt-5 mb-3 ${KICKER_CLASS}`}>{t('overview.budget.byCategory')}</h3>
      <ul className="flex flex-col gap-3">
        {planned.slice(0, TOP_CATEGORIES).map((row) => (
          <li key={row.categoryId}>
            <p className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-center gap-1.5">
                {row.over && <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-loss" />}
                <span className="truncate">
                  {names.get(row.categoryId) ?? t('overview.spending.unknown')}
                </span>
              </span>
              <span className="whitespace-nowrap text-muted">
                <span className={`font-medium ${row.over ? 'text-loss' : 'text-ink'}`}>
                  {format(row.spent)}
                </span>{' '}
                {t('overview.budget.of', { amount: format(row.available ?? target) })}
              </span>
            </p>
            {row.available && (
              <BudgetBar spent={row.spent} available={row.available} over={row.over} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
