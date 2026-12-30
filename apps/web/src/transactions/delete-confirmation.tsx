import { ConfirmDelete } from '../components/confirm-delete.tsx';
import { useDeleteTransactions } from './queries.ts';

interface DeleteConfirmationProps {
  /** The transactions to delete. A transfer's leg takes the whole transfer with it. */
  ids: string[];
  question: string;
  onCancel: () => void;
  onDeleted: () => void;
}

/** Asks before deleting transactions. */
export function DeleteConfirmation({
  ids,
  question,
  onCancel,
  onDeleted,
}: DeleteConfirmationProps) {
  const remove = useDeleteTransactions();

  return (
    <ConfirmDelete
      question={question}
      error={remove.error}
      pending={remove.isPending}
      onCancel={onCancel}
      onConfirm={() => remove.mutate(ids, { onSuccess: onDeleted })}
    />
  );
}
