import type { SingleTransaction, Transfer } from '@finance-tracker/core';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { useDeleteTransaction, useDeleteTransfer } from './queries.ts';

interface DeleteConfirmationProps {
  /** A single transaction, or a transfer with both of its legs. */
  target: { transaction: SingleTransaction } | { transfer: Transfer };
  onCancel: () => void;
  onDeleted: () => void;
}

/** Asks before deleting, in place of the form's buttons, since a deletion cannot be undone. */
export function DeleteConfirmation({ target, onCancel, onDeleted }: DeleteConfirmationProps) {
  const { t } = useTranslation();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const removeTransaction = useDeleteTransaction();
  const removeTransfer = useDeleteTransfer();
  const isTransfer = 'transfer' in target;
  const remove = isTransfer ? removeTransfer : removeTransaction;
  const id = isTransfer ? target.transfer.id : target.transaction.id;

  // The Delete button that opened this is gone, so keep the focus here, on the safe choice.
  useEffect(() => cancelRef.current?.focus(), []);

  // A fieldset, so the buttons are read with the question they answer.
  return (
    <fieldset className="mt-2 rounded-md border border-red-200 bg-red-50 p-3 dark:border-red-900/60 dark:bg-red-950/40">
      {/* Floated, so the legend sits inside the box rather than on its border. */}
      <legend className="float-left text-sm">
        {isTransfer
          ? t('transactions.form.deleteTransferConfirm')
          : t('transactions.form.deleteConfirm')}
      </legend>
      {remove.error && (
        <p role="alert" className={`${FIELD_ERROR_CLASS} clear-left pt-1`}>
          {errorMessage(remove.error, t)}
        </p>
      )}
      <div className="clear-left flex justify-end gap-2 pt-3">
        <Button ref={cancelRef} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(id, { onSuccess: onDeleted })}
        >
          {t('common.delete')}
        </Button>
      </div>
    </fieldset>
  );
}
