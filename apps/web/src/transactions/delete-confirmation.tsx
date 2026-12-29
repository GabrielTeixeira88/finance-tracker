import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { useDeleteTransactions } from './queries.ts';

interface DeleteConfirmationProps {
  /** The transactions to delete. A transfer's leg takes the whole transfer with it. */
  ids: string[];
  question: string;
  onCancel: () => void;
  onDeleted: () => void;
}

/** Asks before deleting, in place of the form's buttons, since a deletion cannot be undone. */
export function DeleteConfirmation({
  ids,
  question,
  onCancel,
  onDeleted,
}: DeleteConfirmationProps) {
  const { t } = useTranslation();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const remove = useDeleteTransactions();

  // The Delete button that opened this is gone, so keep the focus here, on the safe choice.
  useEffect(() => cancelRef.current?.focus(), []);

  // A fieldset, so the buttons are read with the question they answer.
  return (
    <fieldset className="mt-2 rounded-md border border-loss/30 bg-loss/10 p-3">
      {/* Floated, so the legend sits inside the box rather than on its border. */}
      <legend className="float-left text-sm">{question}</legend>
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
          onClick={() => remove.mutate(ids, { onSuccess: onDeleted })}
        >
          {t('common.delete')}
        </Button>
      </div>
    </fieldset>
  );
}
