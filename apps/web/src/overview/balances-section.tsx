import { type Account, type AccountBalance, formatMoney, Money } from '@finance-tracker/core';
import { ChevronRight, Landmark } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { buttonClass } from '../components/button.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { filterParams } from '../transactions/filters.ts';
import { useBalances } from '../transactions/queries.ts';

/** How much the accounts hold today, together and one by one. */
export function BalancesSection() {
  const { t } = useTranslation();
  const accounts = useAccounts();
  // As of today, like the Contas page: transactions dated later do not count yet.
  const balances = useBalances(localToday());

  if (accounts.isError) {
    return <LoadError error={accounts.error} onRetry={() => void accounts.refetch()} />;
  }
  if (balances.isError) {
    return <LoadError error={balances.error} onRetry={() => void balances.refetch()} />;
  }
  if (accounts.isPending || balances.isPending) {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('common.loading')}</p>;
  }

  if (accounts.data.length === 0) {
    return (
      <EmptyState
        icon={Landmark}
        title={t('overview.noAccounts.title')}
        description={t('overview.noAccounts.description')}
      >
        <Link to="/accounts" className={buttonClass('primary')}>
          {t('overview.noAccounts.action')}
        </Link>
      </EmptyState>
    );
  }

  return <Balances accounts={accounts.data} balances={balances.data} />;
}

/** One total per currency, never converted, in a stable order. */
function totalsByCurrency(amounts: Money[]): Money[] {
  const currencies = [...new Set(amounts.map((amount) => amount.currency))].sort();
  return currencies.map((currency) =>
    Money.sum(
      amounts.filter((amount) => amount.currency === currency),
      currency,
    ),
  );
}

interface BalancesProps {
  accounts: Account[];
  balances: AccountBalance[];
}

function Balances({ accounts, balances }: BalancesProps) {
  const { t, i18n } = useTranslation();
  const totalId = useId();
  const listId = useId();
  const balanceOf = new Map(
    balances.map(({ accountId, balance }) => [accountId, Money.fromJSON(balance)]),
  );
  // Archived accounts count too: whatever they still hold is still there.
  const totals = totalsByCurrency([...balanceOf.values()]);
  // They are listed while they hold something, so the rows always add up to the total.
  const sorted = sortByName(accounts, i18n.language);
  const listed = [
    ...sorted.filter((account) => !account.archived),
    ...sorted.filter((account) => account.archived && !balanceOf.get(account.id)?.isZero()),
  ];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby={totalId}>
        <h2 id={totalId} className="font-medium text-sm text-zinc-600 dark:text-zinc-400">
          {t('overview.balances.total')}
        </h2>
        {totals.map((total) => (
          <p
            key={total.currency}
            className="mt-1 font-semibold text-4xl tracking-tight sm:text-5xl"
          >
            {formatMoney(total, i18n.language)}
          </p>
        ))}
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t('overview.balances.totalNote')}
        </p>
      </section>

      <section aria-labelledby={listId}>
        <h2 id={listId} className="mb-3 font-semibold text-base">
          {t('overview.balances.accounts')}
        </h2>
        {listed.length > 0 ? (
          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {listed.map((account) => (
              <AccountRow key={account.id} account={account} balance={balanceOf.get(account.id)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('accounts.noActive')}</p>
        )}
      </section>
    </div>
  );
}

interface AccountRowProps {
  account: Account;
  /** Left out only if the balances were loaded before this account existed. */
  balance: Money | undefined;
}

/** An account and its balance, leading to its transactions. */
function AccountRow({ account, balance }: AccountRowProps) {
  const { t, i18n } = useTranslation();
  const type = t(`accounts.types.${account.type}`);

  return (
    <li>
      <Link
        to={`/transactions?${filterParams({ accountId: account.id })}`}
        className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-accent-600 focus-visible:-outline-offset-2 dark:hover:bg-zinc-900"
      >
        <div className={`min-w-0 grow ${account.archived ? 'text-zinc-500' : ''}`}>
          <p className="font-medium">{account.name}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {account.archived ? t('overview.balances.archived', { type }) : type}
          </p>
        </div>
        {balance && (
          <span className="shrink-0 font-medium tabular-nums">
            {formatMoney(balance, i18n.language)}
          </span>
        )}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-zinc-400" />
      </Link>
    </li>
  );
}
