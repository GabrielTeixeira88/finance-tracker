import { type Account, type AccountBalance, formatMoney, Money } from '@finance-tracker/core';
import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { LoadError } from '../components/load-error.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { filterParams } from '../transactions/filters.ts';
import { useBalances } from '../transactions/queries.ts';
import { BalanceTrend } from './balance-trend.tsx';

/** How much `accounts` hold today, together and one by one. */
export function BalancesSection({ accounts }: { accounts: Account[] }) {
  const { t } = useTranslation();
  // As of today, like the Contas page: transactions dated later do not count yet.
  const balances = useBalances(localToday());

  if (balances.isError) {
    return <LoadError error={balances.error} onRetry={() => void balances.refetch()} />;
  }
  if (balances.isPending) {
    return <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>;
  }
  return <Balances accounts={accounts} balances={balances.data} />;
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
        <h2 id={totalId} className="font-medium text-sm text-paper-600 dark:text-paper-400">
          {t('overview.balances.total')}
        </h2>
        {totals.map((total) => (
          <BigAmount key={total.currency} text={formatMoney(total, i18n.language)} />
        ))}
        <BalanceTrend />
      </section>

      <section aria-labelledby={listId}>
        <h2 id={listId} className="mb-3 font-semibold text-base">
          {t('overview.balances.accounts')}
        </h2>
        {listed.length > 0 ? (
          <ul className="divide-y divide-paper-200 overflow-hidden rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 dark:divide-paper-800 dark:border-paper-800">
            {listed.map((account) => (
              <AccountRow key={account.id} account={account} balance={balanceOf.get(account.id)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-paper-600 dark:text-paper-400">{t('accounts.noActive')}</p>
        )}
      </section>
    </div>
  );
}

/**
 * An amount in large type, its cents lighter so the whole units stand out. Screen readers get
 * it as one piece of text.
 */
function BigAmount({ text }: { text: string }) {
  const cents = /[.,]\d{2}$/.exec(text)?.[0] ?? '';
  return (
    <p className="mt-1 font-semibold text-4xl tabular-nums tracking-tight">
      <span aria-hidden>
        {text.slice(0, text.length - cents.length)}
        <span className="text-paper-500 dark:text-paper-400">{cents}</span>
      </span>
      <span className="sr-only">{text}</span>
    </p>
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
        className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-paper-50 focus-visible:outline-2 focus-visible:outline-accent-600 focus-visible:-outline-offset-2 dark:hover:bg-paper-900"
      >
        <div className={`min-w-0 grow ${account.archived ? 'text-paper-500' : ''}`}>
          <p className="font-medium">{account.name}</p>
          <p className="text-sm text-paper-600 dark:text-paper-400">
            {account.archived ? t('overview.balances.archived', { type }) : type}
          </p>
        </div>
        {balance && (
          <span className="shrink-0 font-medium tabular-nums">
            {formatMoney(balance, i18n.language)}
          </span>
        )}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-paper-400" />
      </Link>
    </li>
  );
}
