import {
  type Account,
  type AccountBalance,
  type Currency,
  formatMoney,
  Money,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CARD_CLASS } from '../components/section.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { filterParams } from '../transactions/filters.ts';

interface AccountsCardProps {
  accounts: Account[];
  balances: AccountBalance[];
  currency: Currency;
}

/** How much the accounts hold today, together and one by one. */
export function AccountsCard({ accounts, balances, currency }: AccountsCardProps) {
  const { t, i18n } = useTranslation();
  const balanceOf = new Map(
    balances
      .filter(({ accountId }) => accounts.some(({ id }) => id === accountId))
      .map(({ accountId, balance }) => [accountId, Money.fromJSON(balance)] as const)
      .filter(([, balance]) => balance.currency === currency),
  );
  // Archived accounts count too: whatever they still hold is still there. They are listed while
  // they hold something, after the others, so the rows always add up to the total.
  const total = Money.sum(balanceOf.values(), currency);
  const sorted = sortByName(
    accounts.filter((account) => account.currency === currency),
    i18n.language,
  );
  const listed = [
    ...sorted.filter((account) => !account.archived),
    ...sorted.filter((account) => account.archived && !balanceOf.get(account.id)?.isZero()),
  ];

  return (
    <div className={`${CARD_CLASS} px-4.5 py-4`}>
      <p className="text-muted text-xs">{t('overview.accounts.total')}</p>
      <p className="font-semibold text-2xl tracking-[-0.03em]">
        {formatMoney(total, i18n.language)}
      </p>
      <ul className="mt-3 divide-y divide-line border-line border-t text-sm">
        {listed.map((account) => {
          const type = t(`accounts.types.${account.type}`);
          const balance = balanceOf.get(account.id);
          return (
            <li key={account.id}>
              <Link
                to={`/transactions?${filterParams({ accountId: account.id, everything: true })}`}
                className="flex items-center justify-between gap-4 py-2 transition-colors hover:bg-line/40 focus-visible:outline-2 focus-visible:outline-ink"
              >
                <span className="min-w-0">
                  <span className="block truncate">{account.name}</span>
                  <span className="block text-muted text-xs">
                    {account.archived ? t('overview.accounts.archived', { type }) : type}
                  </span>
                </span>
                {balance && (
                  <span
                    className={`whitespace-nowrap font-medium ${balance.isNegative() ? 'text-loss' : ''}`}
                  >
                    {formatMoney(balance, i18n.language)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
