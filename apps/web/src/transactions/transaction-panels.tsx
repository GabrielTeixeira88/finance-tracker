import type { SingleTransaction, Transaction } from '@finance-tracker/core';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { useCategories } from '../categories/queries.ts';
import { RulePanel, type RuleTarget } from '../category-rules/rule-panel.tsx';
import { Dialog } from '../components/dialog.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PanelBody, SidePanel } from '../components/side-panel.tsx';
import { DeleteConfirmation } from './delete-confirmation.tsx';
import { useTransfer } from './queries.ts';
import { TransactionForm, type TransferDraft } from './transaction-form.tsx';

/** What a row of a transaction list can ask for. */
export interface RowHandlers {
  onEdit: (transaction: Transaction) => void;
  /** Starts a category rule from its description. */
  onMakeRule: (transaction: SingleTransaction) => void;
  /** Asks before deleting them. */
  onDelete: (transactions: Transaction[]) => void;
}

interface TransactionPanels extends RowHandlers {
  /** Adds a transaction, or a transfer that starts as `draft`. */
  onAdd: (draft?: TransferDraft) => void;
  /** To put once in the page. */
  panels: ReactNode;
}

/** The panels that add, edit and delete transactions, for any page that lists them. */
export function useTransactionPanels(): TransactionPanels {
  const { t } = useTranslation();
  // Without a transaction, one is being added. Null while closed.
  const [editing, setEditing] = useState<{
    transaction?: Transaction;
    draft?: TransferDraft | undefined;
  } | null>(null);
  const [deleting, setDeleting] = useState<Transaction[] | null>(null);
  const [rule, setRule] = useState<RuleTarget | null>(null);
  const transaction = editing?.transaction;

  return {
    onAdd: (draft) => setEditing({ draft }),
    onEdit: (transaction) => setEditing({ transaction }),
    onMakeRule: ({ description, categoryId }) =>
      setRule({ draft: { text: description, categoryId } }),
    onDelete: setDeleting,
    panels: (
      <>
        <SidePanel
          open={editing !== null}
          onClose={() => setEditing(null)}
          title={
            !transaction
              ? t('transactions.form.createTitle')
              : transaction.kind === 'transfer'
                ? t('transactions.form.editTransferTitle')
                : t('transactions.form.editTitle')
          }
        >
          <FormWithChoices
            transaction={transaction}
            draft={editing?.draft}
            onDone={() => setEditing(null)}
          />
        </SidePanel>
        <RulePanel target={rule} onClose={() => setRule(null)} />
        <DeleteDialog transactions={deleting} onClose={() => setDeleting(null)} />
      </>
    ),
  };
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
  /** What a new transfer starts as. */
  draft: TransferDraft | undefined;
  onDone: () => void;
}

/** The form, once the accounts and categories it offers have loaded. */
function FormWithChoices({ transaction, draft, onDone }: FormWithChoicesProps) {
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
      draft={draft}
      transfer={transferId ? transfer.data : undefined}
      accounts={accounts.data}
      categories={categories.data}
      onDone={onDone}
    />
  );
}
