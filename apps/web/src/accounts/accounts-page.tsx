import {
  type Account,
  type AccountBalance,
  formatMoney,
  Money,
  type MoneyJSON,
  type Portfolio,
} from '@finance-tracker/core';
import { Landmark, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { ArchivedSection, EmptyState, ItemList, ItemRow } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { investedIn } from '../portfolio/invested-in.ts';
import { usePortfolio } from '../portfolio/queries.ts';
import { useBalances } from '../transactions/queries.ts';
import { AccountForm } from './account-form.tsx';
import { ACCOUNT_ICONS } from './account-icons.ts';
import { useAccounts, useSetAccountArchived } from './queries.ts';

export function AccountsPage() {
  const { t } = useTranslation();
  const accounts = useAccounts();
  // As of today, like a bank's balance: transactions dated later do not count yet.
  const balances = useBalances(localToday());
  const portfolio = usePortfolio(localToday());
  // 'new' while creating an account, the account while editing one, null when closed.
  const [editing, setEditing] = useState<Account | 'new' | null>(null);

  return (
    <>
      <PageHeader
        title={t('settings.sections.accounts.title')}
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus aria-hidden className="size-4" />
            {t('accounts.new')}
          </Button>
        }
      />

      {accounts.isPending ? (
        <p className="text-sm text-muted">{t('common.loading')}</p>
      ) : accounts.isError ? (
        <LoadError error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : (
        <>
          {/* The accounts stay usable without their balances. */}
          {balances.isError && (
            <div className="mb-6">
              <LoadError error={balances.error} onRetry={() => void balances.refetch()} />
            </div>
          )}
          <AccountLists
            accounts={accounts.data}
            balances={balances.data}
            portfolio={portfolio.data}
            onEdit={setEditing}
          />
        </>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('accounts.form.createTitle') : t('accounts.form.editTitle')}
      >
        <AccountForm
          account={editing === 'new' || editing === null ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      </Dialog>
    </>
  );
}

interface AccountListsProps {
  accounts: Account[];
  /** Left out while loading, or when they could not be loaded. */
  balances: AccountBalance[] | undefined;
  /** What an investment account's assets are worth, which its balance does not have. */
  portfolio: Portfolio | undefined;
  onEdit: (account: Account) => void;
}

function AccountLists({ accounts, balances, portfolio, onEdit }: AccountListsProps) {
  const { t, i18n } = useTranslation();
  const balanceOf = new Map(balances?.map(({ accountId, balance }) => [accountId, balance]));
  for (const { id, type } of accounts) {
    if (type !== 'investment') continue;
    // Its cash alone would look like all there is.
    if (portfolio) balanceOf.set(id, investedIn(portfolio, id));
    else balanceOf.delete(id);
  }
  const sorted = sortByName(accounts, i18n.language);
  const active = sorted.filter((account) => !account.archived);
  const archived = sorted.filter((account) => account.archived);

  if (accounts.length === 0) {
    return (
      <EmptyState
        icon={Landmark}
        title={t('accounts.empty.title')}
        description={t('accounts.empty.description')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {active.length > 0 ? (
        <AccountList accounts={active} balanceOf={balanceOf} onEdit={onEdit} />
      ) : (
        <p className="text-sm text-muted">{t('accounts.noActive')}</p>
      )}

      {archived.length > 0 && (
        <ArchivedSection
          title={t('accounts.archived.title')}
          count={archived.length}
          description={t('accounts.archived.description')}
        >
          <AccountList accounts={archived} balanceOf={balanceOf} onEdit={onEdit} />
        </ArchivedSection>
      )}
    </div>
  );
}

interface AccountListProps {
  accounts: Account[];
  balanceOf: Map<string, MoneyJSON>;
  onEdit: (account: Account) => void;
}

function AccountList({ accounts, balanceOf, onEdit }: AccountListProps) {
  return (
    <ItemList>
      {accounts.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          balance={balanceOf.get(account.id)}
          onEdit={() => onEdit(account)}
        />
      ))}
    </ItemList>
  );
}

interface AccountRowProps {
  account: Account;
  balance: MoneyJSON | undefined;
  onEdit: () => void;
}

function AccountRow({ account, balance, onEdit }: AccountRowProps) {
  const { t, i18n } = useTranslation();
  const setArchived = useSetAccountArchived();

  return (
    <ItemRow
      icon={ACCOUNT_ICONS[account.type]}
      name={account.name}
      detail={t(`accounts.types.${account.type}`)}
      value={balance && formatMoney(Money.fromJSON(balance), i18n.language)}
      archived={account.archived}
      onEdit={onEdit}
      onToggleArchived={() => setArchived.mutate({ id: account.id, archived: !account.archived })}
      busy={setArchived.isPending}
      error={setArchived.error}
    />
  );
}
