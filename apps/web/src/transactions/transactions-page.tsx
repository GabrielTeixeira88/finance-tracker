import type { Account, Category, Transaction } from '@finance-tracker/core';
import { ArrowLeftRight, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { errorMessage } from '../api/error-message.ts';
import { useCategories } from '../categories/queries.ts';
import { Button } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { type FiltersChange, filterParams, hasFilters, readFilters } from './filters.ts';
import { useTransactions, useTransfer } from './queries.ts';
import { TransactionFilters } from './transaction-filters.tsx';
import { TransactionForm } from './transaction-form.tsx';
import { TransactionList } from './transaction-list.tsx';

export function TransactionsPage() {
  const { t } = useTranslation();
  // 'new' while adding a transaction, the transaction while editing one, null when closed.
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);

  return (
    <>
      <PageHeader
        title={t('transactions.title')}
        description={t('transactions.description')}
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus aria-hidden className="size-4" />
            {t('transactions.new')}
          </Button>
        }
      />
      <TransactionsContent onEdit={setEditing} />

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing === 'new'
            ? t('transactions.form.createTitle')
            : editing?.kind === 'transfer'
              ? t('transactions.form.editTransferTitle')
              : t('transactions.form.editTitle')
        }
      >
        <FormWithChoices
          transaction={editing === 'new' || editing === null ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      </Dialog>
    </>
  );
}

interface FormWithChoicesProps {
  /** The transaction to edit, or a leg of the transfer to edit; none to add one. */
  transaction: Transaction | undefined;
  onDone: () => void;
}

/** The form, once the accounts and categories it offers have loaded. */
function FormWithChoices({ transaction, onDone }: FormWithChoicesProps) {
  const { t } = useTranslation();
  const accounts = useAccounts();
  const categories = useCategories();
  // A leg is edited through its transfer. With an empty id, the query waits.
  const transferId = transaction?.kind === 'transfer' ? transaction.transferId : '';
  const transfer = useTransfer(transferId);

  // Data loaded earlier stays shown if refreshing it fails, as after deleting the transfer.
  const failed = [accounts, categories, ...(transferId ? [transfer] : [])].filter(
    (query) => query.isError && !query.data,
  );
  if (failed.length > 0) {
    const retry = () => {
      for (const query of failed) void query.refetch();
    };
    return <LoadError error={failed[0]?.error} onRetry={retry} />;
  }
  if (!accounts.data || !categories.data || (transferId && !transfer.data)) {
    return <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>;
  }
  return (
    <TransactionForm
      transaction={transaction?.kind === 'transfer' ? undefined : transaction}
      transfer={transferId ? transfer.data : undefined}
      accounts={accounts.data}
      categories={categories.data}
      onDone={onDone}
    />
  );
}

type EditHandler = (transaction: Transaction) => void;

/** Loads the accounts and categories that the filters and each row's names come from. */
function TransactionsContent({ onEdit }: { onEdit: EditHandler }) {
  const { t } = useTranslation();
  // Both lists include archived items, which old transactions may use.
  const accounts = useAccounts();
  const categories = useCategories();

  if (accounts.isError || categories.isError) {
    const retry = () => {
      if (accounts.isError) void accounts.refetch();
      if (categories.isError) void categories.refetch();
    };
    return <LoadError error={accounts.error ?? categories.error} onRetry={retry} />;
  }
  if (!accounts.data || !categories.data) {
    return <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>;
  }
  return (
    <FilteredTransactions accounts={accounts.data} categories={categories.data} onEdit={onEdit} />
  );
}

interface FilteredTransactionsProps {
  accounts: Account[];
  categories: Category[];
  onEdit: EditHandler;
}

/** The filters, kept in the page address so a filtered list can be bookmarked, and the list. */
function FilteredTransactions({ accounts, categories, onEdit }: FilteredTransactionsProps) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params, accounts, categories);
  const filtered = hasFilters(filters);
  const transactions = useTransactions(filters);
  const setFilters: FiltersChange = (next, options) => setParams(filterParams(next), options);

  if (!transactions.data) {
    return transactions.isError ? (
      <LoadError error={transactions.error} onRetry={() => void transactions.refetch()} />
    ) : (
      <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>
    );
  }

  const items = transactions.data.pages.flatMap((page) => page.items);
  // Nothing recorded yet: there is nothing to filter, so the filters stay out of the way.
  if (items.length === 0 && !filtered) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title={t('transactions.empty.title')}
        description={t('transactions.empty.description')}
      />
    );
  }

  return (
    <>
      <TransactionFilters
        filters={filters}
        onChange={setFilters}
        accounts={accounts}
        categories={categories}
      />
      {items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t('transactions.filters.noMatches.title')}
          description={t('transactions.filters.noMatches.description')}
        />
      ) : (
        // While another filter's list loads, the previous one stays, dimmed.
        <div
          aria-busy={transactions.isPlaceholderData}
          className={transactions.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}
        >
          <TransactionList
            transactions={items}
            accounts={accounts}
            categories={categories}
            onEdit={onEdit}
          />
        </div>
      )}
      {transactions.isFetchNextPageError && (
        <p role="alert" className={`${FIELD_ERROR_CLASS} mt-4 text-center`}>
          {errorMessage(transactions.error, t)}
        </p>
      )}
      {transactions.hasNextPage && !transactions.isPlaceholderData && (
        <div className="mt-6 flex justify-center">
          <Button
            onClick={() => void transactions.fetchNextPage()}
            disabled={transactions.isFetchingNextPage}
          >
            {transactions.isFetchingNextPage ? t('common.loading') : t('transactions.loadMore')}
          </Button>
        </div>
      )}
    </>
  );
}
