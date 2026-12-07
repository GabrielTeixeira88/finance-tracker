import type { Account } from '@finance-tracker/core';
import { Archive, ArchiveRestore, Landmark, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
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
      <div className="flex flex-col items-center rounded-lg border border-zinc-300 border-dashed px-6 py-12 text-center dark:border-zinc-700">
        <Landmark aria-hidden className="mb-3 size-8 text-zinc-400" />
        <p className="font-medium">{t('accounts.empty.title')}</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {t('accounts.empty.description')}
        </p>
      </div>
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
        <section aria-labelledby="archived-accounts">
          <h2 id="archived-accounts" className="font-semibold text-base">
            {t('accounts.archived.title')}
          </h2>
          <p className="mt-1 mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            {t('accounts.archived.description')}
          </p>
          <AccountList accounts={archived} onEdit={onEdit} />
        </section>
      )}
    </div>
  );
}

function AccountList({ accounts, onEdit }: AccountListsProps) {
  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {accounts.map((account) => (
        <AccountRow key={account.id} account={account} onEdit={() => onEdit(account)} />
      ))}
    </ul>
  );
}

function AccountRow({ account, onEdit }: { account: Account; onEdit: () => void }) {
  const { t } = useTranslation();
  const setArchived = useSetAccountArchived();
  const toggle = () => setArchived.mutate({ id: account.id, archived: !account.archived });

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className={account.archived ? 'text-zinc-500' : undefined}>
        <p className="font-medium">{account.name}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t(`accounts.types.${account.type}`)}
        </p>
        {setArchived.error && (
          <p role="alert" className="mt-1 text-red-700 text-sm dark:text-red-400">
            {errorMessage(setArchived.error, t)}
          </p>
        )}
      </div>
      <div className="flex gap-1">
        <Button
          variant="ghost"
          onClick={onEdit}
          aria-label={t('accounts.editNamed', { name: account.name })}
        >
          <Pencil aria-hidden className="size-4" />
          {t('accounts.edit')}
        </Button>
        <Button
          variant="ghost"
          onClick={toggle}
          disabled={setArchived.isPending}
          aria-label={
            account.archived
              ? t('accounts.restoreNamed', { name: account.name })
              : t('accounts.archiveNamed', { name: account.name })
          }
        >
          {account.archived ? (
            <ArchiveRestore aria-hidden className="size-4" />
          ) : (
            <Archive aria-hidden className="size-4" />
          )}
          {account.archived ? t('accounts.restore') : t('accounts.archive')}
        </Button>
      </div>
    </li>
  );
}
