import { ArrowLeftRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { errorMessage } from '../api/error-message.ts';
import { useCategories } from '../categories/queries.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { useTransactions } from './queries.ts';
import { TransactionList } from './transaction-list.tsx';

export function TransactionsPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('transactions.title')} description={t('transactions.description')} />
      <TransactionsContent />
    </>
  );
}

function TransactionsContent() {
  const { t } = useTranslation();
  const transactions = useTransactions();
  // Names for each row. Both lists include archived items, which old transactions may use.
  const accounts = useAccounts();
  const categories = useCategories();

  const failed = [transactions, accounts, categories].find((query) => query.isError);
  if (failed) {
    const retry = () => {
      for (const query of [transactions, accounts, categories]) {
        if (query.isError) void query.refetch();
      }
    };
    return <LoadError error={failed.error} onRetry={retry} />;
  }
  if (!transactions.data || !accounts.data || !categories.data) {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('common.loading')}</p>;
  }

  const items = transactions.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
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
      <TransactionList transactions={items} accounts={accounts.data} categories={categories.data} />
      {transactions.isFetchNextPageError && (
        <p role="alert" className={`${FIELD_ERROR_CLASS} mt-4 text-center`}>
          {errorMessage(transactions.error, t)}
        </p>
      )}
      {transactions.hasNextPage && (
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
