import type { Account } from '@finance-tracker/core';
import { Landmark, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { ArchivedSection, EmptyState, ItemList, ItemRow } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { AccountForm } from './account-form.tsx';
import { useAccounts, useSetAccountArchived } from './queries.ts';

export function AccountsPage() {
  const { t } = useTranslation();
  const accounts = useAccounts();
  // 'new' while creating an account, the account while editing one, null when closed.
  const [editing, setEditing] = useState<Account | 'new' | null>(null);

  return (
    <>
      <PageHeader
        title={t('accounts.title')}
        description={t('accounts.description')}
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus aria-hidden className="size-4" />
            {t('accounts.new')}
          </Button>
        }
      />

      {accounts.isPending ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('common.loading')}</p>
      ) : accounts.isError ? (
        <LoadError error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : (
        <AccountLists accounts={accounts.data} onEdit={setEditing} />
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
  onEdit: (account: Account) => void;
}

function AccountLists({ accounts, onEdit }: AccountListsProps) {
  const { t, i18n } = useTranslation();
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
    <div className="flex flex-col gap-8">
      {active.length > 0 ? (
        <AccountList accounts={active} onEdit={onEdit} />
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('accounts.noActive')}</p>
      )}

      {archived.length > 0 && (
        <ArchivedSection
          title={t('accounts.archived.title')}
          description={t('accounts.archived.description')}
        >
          <AccountList accounts={archived} onEdit={onEdit} />
        </ArchivedSection>
      )}
    </div>
  );
}

function AccountList({ accounts, onEdit }: AccountListsProps) {
  return (
    <ItemList>
      {accounts.map((account) => (
        <AccountRow key={account.id} account={account} onEdit={() => onEdit(account)} />
      ))}
    </ItemList>
  );
}

function AccountRow({ account, onEdit }: { account: Account; onEdit: () => void }) {
  const { t } = useTranslation();
  const setArchived = useSetAccountArchived();

  return (
    <ItemRow
      name={account.name}
      detail={t(`accounts.types.${account.type}`)}
      archived={account.archived}
      onEdit={onEdit}
      onToggleArchived={() => setArchived.mutate({ id: account.id, archived: !account.archived })}
      busy={setArchived.isPending}
      error={setArchived.error}
    />
  );
}
