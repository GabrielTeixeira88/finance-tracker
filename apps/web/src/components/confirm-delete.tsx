import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from './button.tsx';
import { FIELD_ERROR_CLASS } from './form-styles.ts';

interface ConfirmDeleteProps {
  question: string;
  /** What went wrong the last time, if anything. */
  error: unknown;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Asks before deleting, in place of the form's buttons, since a deletion cannot be undone. */
export function ConfirmDelete({
  question,
  error,
  pending,
  onCancel,
  onConfirm,
}: ConfirmDeleteProps) {
  const { t } = useTranslation();
  const cancelRef = useRef<HTMLButtonElement>(null);

  // The Delete button that opened this is gone, so keep the focus here, on the safe choice.
  useEffect(() => cancelRef.current?.focus(), []);

  // A fieldset, so the buttons are read with the question they answer.
  return (
    <fieldset className="mt-2 rounded-md border border-loss/30 bg-loss/10 p-3">
      {/* Floated, so the legend sits inside the box rather than on its border. */}
      <legend className="float-left text-sm">{question}</legend>
      {Boolean(error) && (
        <p role="alert" className={`${FIELD_ERROR_CLASS} clear-left pt-1`}>
          {errorMessage(error, t)}
        </p>
      )}
      <div className="clear-left flex justify-end gap-2 pt-3">
        <Button ref={cancelRef} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" disabled={pending} onClick={onConfirm}>
          {t('common.delete')}
        </Button>
      </div>
    </fieldset>
  );
}
