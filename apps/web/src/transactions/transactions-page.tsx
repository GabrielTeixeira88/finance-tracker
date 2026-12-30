import type { Account, Category } from '@finance-tracker/core';
import { ArrowLeftRight, CreditCard, FileUp, Plus, WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { errorMessage } from '../api/error-message.ts';
import { useCategories } from '../categories/queries.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { localToday } from '../i18n/format-day.ts';
import { TopBar } from '../layout/top-bar.tsx';
import {
  type FiltersChange,
  filterParams,
  hasFilters,
  readFilters,
  type TransactionListFilters,
  toQuery,
  withDays,
  withoutFilters,
} from './filters.ts';
import { ListToolbar } from './list-toolbar.tsx';
import { useTransactionSummary, useTransactions } from './queries.ts';
import { SelectionBar } from './selection-bar.tsx';
import { type RowHandlers, useTransactionPanels } from './transaction-panels.tsx';
import { TransactionTable } from './transaction-table.tsx';
import { TransactionTabs } from './transaction-tabs.tsx';
import { useSelection } from './use-selection.ts';

/** How many transactions load at a time: more than most months have. */
const PAGE_SIZE = 100;

/** Movimentações: every transaction, a month at a time unless asked otherwise. */
export function TransactionsPage() {
  const { t } = useTranslation();
  const { panels, onAdd, ...handlers } = useTransactionPanels();
  const accounts = useAccounts();
  const hasCard = accounts.data?.some(({ type, archived }) => type === 'credit_card' && !archived);

  return (
    <>
      <TopBar
        title={t('transactions.title')}
        tabs={<TransactionTabs />}
        actions={
          <>
            {hasCard && (
              <Link to="/transactions/bill" className={buttonClass('ghost')}>
                <CreditCard aria-hidden className="size-4" />
                {t('cards.title')}
              </Link>
            )}
            <Link to="/settings/categories/rules" className={buttonClass('ghost')}>
              <WandSparkles aria-hidden className="size-4" />
              {t('transactions.rules')}
            </Link>
            <Link to="/import" className={buttonClass('secondary')}>
              <FileUp aria-hidden className="size-4" />
              {t('transactions.import')}
            </Link>
            <Button variant="primary" onClick={() => onAdd()}>
              <Plus aria-hidden className="size-4" />
              {t('transactions.new')}
            </Button>
          </>
        }
      />
      <div className="px-4 pt-1.5 pb-12 md:px-7">
        <TransactionsContent {...handlers} />
      </div>
      {panels}
    </>
  );
}

/** Loads the accounts and categories that the filters and each row's names come from. */
function TransactionsContent(handlers: RowHandlers) {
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
    return <p className="text-sm text-muted">{t('common.loading')}</p>;
  }
  return (
    <FilteredTransactions accounts={accounts.data} categories={categories.data} {...handlers} />
  );
}

interface FilteredTransactionsProps extends RowHandlers {
  accounts: Account[];
  categories: Category[];
}

/** The filters, kept in the page address so a filtered list can be bookmarked, and the list. */
function FilteredTransactions({
  accounts,
  categories,
  onEdit,
  onMakeRule,
  onDelete,
}: FilteredTransactionsProps) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params, accounts, categories);
  const query = toQuery(filters, localToday());
  const summary = useTransactionSummary(query);
  const transactions = useTransactions({ ...query, limit: PAGE_SIZE });
  // What was chosen in the list belongs to these filters: others start with nothing chosen.
  const view = filterParams(filters).toString();
  const { chosen, select, clear } = useSelection(view);
  const setFilters: FiltersChange = (next, options) => setParams(filterParams(next), options);

  if (!summary.data || !transactions.data) {
    const failed = [summary, transactions].filter((one) => one.isError);
    const retry = () => {
      for (const one of failed) void one.refetch();
    };
    return failed.length > 0 ? (
      <LoadError error={failed[0]?.error} onRetry={retry} />
    ) : (
      <p className="text-sm text-muted">{t('common.loading')}</p>
    );
  }

  // Nothing recorded yet: there is nothing to filter, so the filters stay out of the way.
  if (summary.data.overall.firstDay === null) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title={t('transactions.empty.title')}
        description={t('transactions.empty.description')}
      />
    );
  }

  const items = transactions.data.pages.flatMap((page) => page.items);
  // One that was deleted since is no longer listed.
  const selected = items.filter(({ id }) => chosen.has(id));
  // Another filter's figures and list stay until the new ones load, dimmed.
  const stale = summary.isPlaceholderData || transactions.isPlaceholderData;

  return (
    <>
      <ListToolbar
        filters={filters}
        onChange={setFilters}
        accounts={accounts}
        categories={categories}
        summary={summary.data}
      />
      <div aria-busy={stale} className={stale ? 'opacity-60 transition-opacity' : ''}>
        {items.length === 0 ? (
          <NothingShown filters={filters} onChange={setFilters} />
        ) : (
          <TransactionTable
            transactions={items}
            hasMore={transactions.hasNextPage}
            accounts={accounts}
            categories={categories}
            selected={chosen}
            onSelect={select}
            onEdit={onEdit}
            onMakeRule={onMakeRule}
            onDelete={(transaction) => onDelete([transaction])}
          />
        )}
      </div>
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
      {selected.length > 0 && (
        <SelectionBar
          selected={selected}
          categories={categories}
          onDelete={() => onDelete(selected)}
          onClear={clear}
        />
      )}
    </>
  );
}

interface NothingShownProps {
  filters: TransactionListFilters;
  onChange: FiltersChange;
}

/** In place of the table when nothing matches, with the ways out of it. */
function NothingShown({ filters, onChange }: NothingShownProps) {
  const { t } = useTranslation();
  const filtered = hasFilters(filters);

  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-line border-dashed px-6 py-12 text-muted text-sm">
      <p>{filtered ? t('transactions.empty.filtered') : t('transactions.empty.month')}</p>
      {filtered && (
        <div className="flex flex-wrap justify-center gap-2">
          {!filters.everything && (
            <Button onClick={() => onChange(withDays(filters, { everything: true }))}>
              {t('transactions.empty.searchEverything')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => onChange(withoutFilters(filters))}>
            {t('transactions.filters.clear')}
          </Button>
        </div>
      )}
    </div>
  );
}
