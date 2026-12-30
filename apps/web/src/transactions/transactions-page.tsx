import type { Account, Category, SingleTransaction, Transaction } from '@finance-tracker/core';
import { ArrowLeftRight, FileUp, Plus, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { errorMessage } from '../api/error-message.ts';
import { useCategories } from '../categories/queries.ts';
import { RulePanel, type RuleTarget } from '../category-rules/rule-panel.tsx';
import { Button, buttonClass } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PanelBody, SidePanel } from '../components/side-panel.tsx';
import { localToday } from '../i18n/format-day.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { DeleteConfirmation } from './delete-confirmation.tsx';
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
import { useTransactionSummary, useTransactions, useTransfer } from './queries.ts';
import { SelectionBar } from './selection-bar.tsx';
import { TransactionForm } from './transaction-form.tsx';
import { TransactionTable } from './transaction-table.tsx';

/** How many transactions load at a time: more than most months have. */
const PAGE_SIZE = 100;

/** No transactions chosen. */
const NOTHING: ReadonlySet<string> = new Set();

/** Movimentações: every transaction, a month at a time unless asked otherwise. */
export function TransactionsPage() {
  const { t } = useTranslation();
  // 'new' while adding a transaction, the transaction while editing one, null when closed.
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Transaction[] | null>(null);
  const [rule, setRule] = useState<RuleTarget | null>(null);

  return (
    <>
      <TopBar
        title={t('transactions.title')}
        actions={
          <>
            <Link to="/settings/categories/rules" className={buttonClass('ghost')}>
              <WandSparkles aria-hidden className="size-4" />
              {t('transactions.rules')}
            </Link>
            <Link to="/import" className={buttonClass('secondary')}>
              <FileUp aria-hidden className="size-4" />
              {t('transactions.import')}
            </Link>
            <Button variant="primary" onClick={() => setEditing('new')}>
              <Plus aria-hidden className="size-4" />
              {t('transactions.new')}
            </Button>
          </>
        }
      />
      <div className="px-4 pt-1.5 pb-12 md:px-7">
        <TransactionsContent
          onEdit={setEditing}
          onMakeRule={({ description, categoryId }) =>
            setRule({ draft: { text: description, categoryId } })
          }
          onDelete={setDeleting}
        />
      </div>

      <SidePanel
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
      </SidePanel>
      <RulePanel target={rule} onClose={() => setRule(null)} />
      <DeleteDialog transactions={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

interface DeleteDialogProps {
  /** What to delete, or null while there is nothing to ask. */
  transactions: Transaction[] | null;
  onClose: () => void;
}

/** Asks before deleting what was pressed in a row's menu, or everything chosen in the list. */
function DeleteDialog({ transactions, onClose }: DeleteDialogProps) {
  const { t } = useTranslation();
  const count = transactions?.length ?? 0;
  const transfers = transactions?.some(({ kind }) => kind === 'transfer') ?? false;
  const [title, question] =
    count > 1
      ? [
          t('transactions.selection.deleteTitle', { count }),
          transfers
            ? t('transactions.selection.deleteTransfersConfirm')
            : t('transactions.selection.deleteConfirm'),
        ]
      : transfers
        ? [t('transactions.form.deleteTransferTitle'), t('transactions.form.deleteTransferConfirm')]
        : [t('transactions.form.deleteTitle'), t('transactions.form.deleteConfirm')];

  return (
    <Dialog open={transactions !== null} onClose={onClose} title={title}>
      {transactions && (
        <DeleteConfirmation
          ids={transactions.map(({ id }) => id)}
          question={question}
          onCancel={onClose}
          onDeleted={onClose}
        />
      )}
    </Dialog>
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
    return (
      <PanelBody>
        <LoadError error={failed[0]?.error} onRetry={retry} />
      </PanelBody>
    );
  }
  if (!accounts.data || !categories.data || (transferId && !transfer.data)) {
    return (
      <PanelBody>
        <p className="text-muted text-sm">{t('common.loading')}</p>
      </PanelBody>
    );
  }
  return (
    <TransactionForm
      listed={transaction}
      transfer={transferId ? transfer.data : undefined}
      accounts={accounts.data}
      categories={categories.data}
      onDone={onDone}
    />
  );
}

interface RowHandlers {
  onEdit: (transaction: Transaction) => void;
  /** Starts a category rule from its description. */
  onMakeRule: (transaction: SingleTransaction) => void;
  /** Asks before deleting them. */
  onDelete: (transactions: Transaction[]) => void;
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
  const [selection, setSelection] = useState({ view, ids: NOTHING });
  const chosen = selection.view === view ? selection.ids : NOTHING;
  const select = (listed: Transaction[], add: boolean) => {
    const ids = new Set(chosen);
    for (const { id } of listed) {
      if (add) ids.add(id);
      else ids.delete(id);
    }
    setSelection({ view, ids });
  };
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
          onClear={() => setSelection({ view, ids: NOTHING })}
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
