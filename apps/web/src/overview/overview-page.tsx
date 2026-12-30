import {
  type Account,
  addMonths,
  type Currency,
  type DailyCashFlow,
  listMonths,
  monthDays,
  monthOf,
} from '@finance-tracker/core';
import type { UseQueryResult } from '@tanstack/react-query';
import { Landmark } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { BudgetCard } from '../budget/budget-card.tsx';
import { useBudget } from '../budget/queries.ts';
import { CardBox } from '../cards/card-box.tsx';
import { useCardStatements } from '../cards/queries.ts';
import { useCategories } from '../categories/queries.ts';
import { buttonClass } from '../components/button.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { MoreLink, Section } from '../components/section.tsx';
import { useFixedBills } from '../fixed-bills/queries.ts';
import { formatDays, formatMonthName, localToday } from '../i18n/format-day.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { filterParams } from '../transactions/filters.ts';
import { useBalances, useTransactions } from '../transactions/queries.ts';
import { AccountsCard } from './accounts-card.tsx';
import { flowIn } from './flow.ts';
import { MonthHistory } from './month-history.tsx';
import { chartSlots } from './period.ts';
import { PeriodPicker } from './period-picker.tsx';
import { useDailyCashFlow, useSpending } from './queries.ts';
import { RecentActivity } from './recent-activity.tsx';
import { ChartLegend, SpendingChart } from './spending-chart.tsx';
import { SpendingSummary } from './spending-summary.tsx';
import { type PeriodState, usePeriod } from './use-period.ts';
import { WhatChanged } from './what-changed.tsx';
import { WhereItWent } from './where-it-went.tsx';

/** How many months the history shows, this one included. */
const HISTORY_MONTHS = 6;

/** How many of the latest transactions are listed. */
const RECENT_TRANSACTIONS = 12;

/** Painel: what was spent in a period, where it went, and what the accounts hold. */
export function OverviewPage() {
  const { t } = useTranslation();
  // Loaded once here: every section is about the accounts, and none has anything to show
  // without them.
  const accounts = useAccounts();
  const [account] = accounts.data ?? [];

  return (
    <>
      <TopBar title={t('overview.title')} />
      <div className="px-4 pt-1.5 pb-12 md:px-7">
        {accounts.isSuccess && !account ? (
          <EmptyState
            icon={Landmark}
            title={t('overview.noAccounts.title')}
            description={t('overview.noAccounts.description')}
          >
            <Link to="/settings/accounts" className={buttonClass('primary')}>
              {t('overview.noAccounts.action')}
            </Link>
          </EmptyState>
        ) : (
          <Loaded queries={[accounts]}>
            {/* The app has one currency for now; with more, the page follows the first account's. */}
            {account && <Overview accounts={accounts.data ?? []} currency={account.currency} />}
          </Loaded>
        )}
      </div>
    </>
  );
}

interface LoadedProps {
  // Whatever each one loads.
  queries: Pick<UseQueryResult<unknown>, 'isError' | 'isSuccess' | 'error' | 'refetch'>[];
  children: ReactNode;
}

/** Shows its content once every query has loaded, and offers to retry one that failed. */
function Loaded({ queries, children }: LoadedProps) {
  const { t } = useTranslation();
  const failed = queries.find((query) => query.isError);
  if (failed) return <LoadError error={failed.error} onRetry={() => void failed.refetch()} />;
  if (queries.some((query) => !query.isSuccess)) {
    return <p className="text-muted text-sm">{t('common.loading')}</p>;
  }
  return children;
}

function Overview({ accounts, currency }: { accounts: Account[]; currency: Currency }) {
  const { t, i18n } = useTranslation();
  const today = localToday();
  const thisMonth = monthOf(today);
  const state = usePeriod();
  const { from, to, previous, grain } = state.period;

  // One request covers the period and the one before it.
  const daily = useDailyCashFlow({ from: previous?.from ?? from, to });
  const spending = useSpending({ from, to });
  const spendingBefore = useSpending(previous ?? { from, to });
  // Archived ones included: their expenses still happened.
  const categories = useCategories();
  const budget = useBudget(thisMonth);
  const bills = useFixedBills(thisMonth);
  const cards = useCardStatements(today);
  const recent = useTransactions({ to: today });
  const balances = useBalances(today);
  const months = listMonths(addMonths(thisMonth, 1 - HISTORY_MONTHS), thisMonth);
  // Up to today, like everything else here, so this month reads the same everywhere.
  const history = useDailyCashFlow({ from: monthDays(months[0] ?? thisMonth).from, to: today });

  // A period that starts before the first transaction has nothing whole to be compared with.
  const firstDay = daily.data?.firstDay;
  const comparable = previous !== null && firstDay != null && previous.from >= firstDay;

  return (
    <>
      <Loaded queries={[daily]}>
        {daily.data && (
          <Spending
            state={state}
            daily={daily.data}
            loading={daily.isPlaceholderData}
            currency={currency}
            comparable={comparable}
          />
        )}
      </Loaded>
      <div className="mt-3 grid gap-x-7 gap-y-7 xl:grid-cols-[minmax(0,2fr)_minmax(25rem,1fr)]">
        <div className="flex min-w-0 flex-col gap-7">
          <Section
            title={t('overview.spending.title')}
            action={
              <MoreLink to={`/transactions?${filterParams({ kind: 'expense', from, to })}`}>
                {t('overview.spending.more')}
              </MoreLink>
            }
          >
            <Loaded queries={[spending, categories]}>
              <WhereItWent
                spending={spending.data ?? []}
                categories={categories.data ?? []}
                currency={currency}
                range={{ from, to }}
              />
            </Loaded>
          </Section>
          {grain !== 'day' && comparable && (
            <Section
              title={t('overview.changes.title')}
              action={
                <span className="text-muted text-xs">{t('overview.changes.comparison')}</span>
              }
            >
              <Loaded queries={[spending, spendingBefore, categories]}>
                <WhatChanged
                  spending={spending.data ?? []}
                  previous={spendingBefore.data ?? []}
                  categories={categories.data ?? []}
                  currency={currency}
                />
              </Loaded>
            </Section>
          )}
          <Section
            title={t('overview.recent.title')}
            action={<MoreLink to="/transactions">{t('overview.recent.more')}</MoreLink>}
          >
            <Loaded queries={[recent, categories]}>
              <RecentActivity
                transactions={(recent.data?.pages[0]?.items ?? [])
                  .filter(({ kind }) => kind === 'income' || kind === 'expense')
                  .slice(0, RECENT_TRANSACTIONS)}
                categories={categories.data ?? []}
              />
            </Loaded>
          </Section>
        </div>
        <div className="flex min-w-0 flex-col gap-7">
          <Section
            title={t('overview.budget.title', { month: formatMonthName(thisMonth, i18n.language) })}
            action={<MoreLink to="/budget">{t('overview.budget.more')}</MoreLink>}
          >
            <Loaded queries={[budget, categories, bills]}>
              {budget.data && (
                <BudgetCard
                  budget={budget.data}
                  categories={categories.data ?? []}
                  bills={bills.data ?? []}
                  today={today}
                />
              )}
            </Loaded>
          </Section>
          {cards.isError && <LoadError error={cards.error} onRetry={() => void cards.refetch()} />}
          {cards.data?.map((statement) => {
            const card = accounts.find(({ id }) => id === statement.accountId);
            return (
              card && (
                <Section
                  key={card.id}
                  title={t('cards.box.title')}
                  action={
                    <MoreLink to={`/transactions/bill?card=${card.id}`}>
                      {t('cards.box.more')}
                    </MoreLink>
                  }
                >
                  <CardBox card={card} statement={statement} />
                </Section>
              )
            );
          })}
          <Section
            title={t('overview.accounts.title')}
            action={<MoreLink to="/settings/accounts">{t('overview.accounts.more')}</MoreLink>}
          >
            <Loaded queries={[balances]}>
              <AccountsCard
                // Investments are in Carteira.
                accounts={accounts.filter(({ type }) => type !== 'investment')}
                balances={balances.data ?? []}
                currency={currency}
              />
            </Loaded>
          </Section>
          <Section title={t('overview.history.title', { count: HISTORY_MONTHS })}>
            <Loaded queries={[history]}>
              <MonthHistory
                months={months.toReversed()}
                days={history.data?.days ?? []}
                currency={currency}
              />
            </Loaded>
          </Section>
        </div>
      </div>
    </>
  );
}

interface SpendingProps {
  state: PeriodState;
  daily: DailyCashFlow;
  /** `daily` is still the last period's, so nothing can be read from it for this one. */
  loading: boolean;
  currency: Currency;
  comparable: boolean;
}

/** The period's spending: its figures, its chart and the buttons to change it. */
function Spending({ state, daily, loading, currency, comparable }: SpendingProps) {
  const { t, i18n } = useTranslation();
  const { period, choice } = state;
  const { previous, grain } = period;
  const month = (day: string) => formatMonthName(monthOf(day), i18n.language);

  const title =
    choice === 'this_month' || choice === 'last_month'
      ? t('overview.summary.month', { month: month(period.from) })
      : t('overview.summary.period', {
          period: choice
            ? t(`overview.period.long.${choice}`).toLowerCase()
            : formatDays(period.from, period.to, i18n.language),
        });
  const comparison =
    previous && choice === 'this_month'
      ? t('overview.summary.versusDay', {
          month: month(previous.from),
          day: Number(previous.to.slice(8)),
        })
      : previous && choice === 'last_month'
        ? t('overview.summary.versusMonth', { month: month(previous.from) })
        : t('overview.summary.versusPeriod');

  return (
    <>
      {/* Hidden rather than removed while loading, so the page does not jump. */}
      <div className={loading ? 'invisible' : ''}>
        <SpendingSummary
          title={title}
          flow={flowIn(daily.days, period, currency)}
          previous={comparable && previous ? flowIn(daily.days, previous, currency) : null}
          comparison={comparison}
        />
        <div className="mt-4.5">
          <SpendingChart
            grain={grain}
            currency={currency}
            bars={chartSlots(period, daily.firstDay).map((slot) => ({
              ...slot,
              spent: flowIn(daily.days, slot, currency).spent,
            }))}
          />
        </div>
      </div>
      <div className="mt-3.5 grid items-center justify-items-center gap-4 lg:grid-cols-[1fr_auto_1fr] lg:justify-items-start">
        <ChartLegend grain={grain} />
        <PeriodPicker {...state} />
      </div>
    </>
  );
}
