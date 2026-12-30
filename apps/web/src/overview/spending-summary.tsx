import { CURRENCIES, formatMoney, formatSignedAmount, type Money } from '@finance-tracker/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KICKER_CLASS } from '../components/kicker.ts';
import type { Flow } from './flow.ts';
import { formatPercent } from './format-percent.ts';

interface HeroAmountProps {
  amount: Money;
  /** Its size, when it is not the page's main figure. */
  className?: string;
}

/** An amount in large type, its cents lighter. */
export function HeroAmount({
  amount,
  className = 'text-[2rem] leading-[1.1] tracking-[-0.035em]',
}: HeroAmountProps) {
  const { i18n } = useTranslation();
  const text = formatMoney(amount, i18n.language);
  const { decimals } = CURRENCIES[amount.currency];
  // The decimal mark and the digits after it.
  const cut = decimals > 0 ? text.length - decimals - 1 : text.length;

  return (
    <p className={`whitespace-nowrap font-semibold ${className}`}>
      {text.slice(0, cut)}
      <span className="text-faint">{text.slice(cut)}</span>
    </p>
  );
}

interface SpendingSummaryProps {
  /** What the amount is, such as "Gasto em dezembro". */
  title: string;
  flow: Flow;
  /** The period before, or null when there is nothing to compare with. */
  previous: Flow | null;
  /** What that period is, such as "em relação a novembro". */
  comparison: string;
}

/** What was spent, how that compares, and what was left of the income. */
export function SpendingSummary({ title, flow, previous, comparison }: SpendingSummaryProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <div>
        <h2 className={`mb-1 ${KICKER_CLASS}`}>{title}</h2>
        <HeroAmount amount={flow.spent} />
        {previous && !previous.spent.isZero() && (
          <Change now={flow.spent} before={previous.spent} comparison={comparison} />
        )}
      </div>
      <Balance flow={flow} />
    </div>
  );
}

function Change({ now, before, comparison }: { now: Money; before: Money; comparison: string }) {
  const { i18n } = useTranslation();
  const change = now.minus(before);
  // Spending more is the bad direction.
  const tone = change.isZero() ? '' : change.isPositive() ? 'text-loss' : 'text-gain';

  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-muted text-sm">
      <span className={`flex items-center gap-2 font-medium ${tone}`}>
        <span>{formatSignedAmount(change, i18n.language)}</span>
        <span aria-hidden className="h-3 border-line-strong border-l" />
        <span>{formatPercent(change.micros, before.micros, i18n.language, { signed: true })}</span>
      </span>
      {comparison}
    </p>
  );
}

/** Income − spending = what was left, in exact amounts, so it always adds up. */
function Balance({ flow: { income, spent } }: { flow: Flow }) {
  const { t, i18n } = useTranslation();
  const left = income.minus(spent);
  const format = (money: Money) => formatMoney(money, i18n.language);

  return (
    <dl className="mt-3.5 flex flex-wrap items-end gap-x-2.5 gap-y-2 whitespace-nowrap">
      <Figure label={t('overview.balance.income')} tone="text-gain">
        {format(income)}
      </Figure>
      <Sign>−</Sign>
      <Figure label={t('overview.balance.spent')}>{format(spent)}</Figure>
      <Sign>=</Sign>
      <Figure
        label={t('overview.balance.left')}
        tone={left.isNegative() ? 'text-loss' : 'text-gain'}
      >
        {format(left)}
      </Figure>
      <div className="ml-4">
        <Figure label={t('overview.balance.savingsRate')}>
          {income.isPositive() ? formatPercent(left.micros, income.micros, i18n.language) : '—'}
        </Figure>
      </div>
    </dl>
  );
}

interface FigureProps {
  label: string;
  tone?: string;
  children: ReactNode;
}

function Figure({ label, tone = '', children }: FigureProps) {
  return (
    <div>
      <dt className="text-muted text-xs">{label}</dt>
      <dd className={`font-semibold text-[0.8125rem] ${tone}`}>{children}</dd>
    </div>
  );
}

function Sign({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden className="text-[0.8125rem] text-muted">
      {children}
    </div>
  );
}
