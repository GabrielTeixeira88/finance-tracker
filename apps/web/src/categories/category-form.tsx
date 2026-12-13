import { type Category, type CategoryKind, createCategoryInput } from '@finance-tracker/core';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { TextField } from '../components/text-field.tsx';
import { useSaveCategory } from './queries.ts';

interface CategoryFormProps {
  kind: CategoryKind;
  /** The category to rename; leave out to create a new one. */
  category?: Category;
  onDone: () => void;
}

export function CategoryForm({ kind, category, onDone }: CategoryFormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(category?.name ?? '');
  const [nameMissing, setNameMissing] = useState(false);
  const save = useSaveCategory(kind, category);

  const nameTaken = save.error instanceof ApiError && save.error.code === 'category_name_taken';
  const nameError = nameMissing
    ? t('categories.form.nameRequired')
    : nameTaken
      ? errorMessage(save.error, t)
      : null;
  const formError = save.error && !nameTaken ? errorMessage(save.error, t) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    // The same rules the server applies, so most mistakes are caught before sending.
    const parsed = createCategoryInput.safeParse({ name, kind });
    setNameMissing(!parsed.success);
    if (parsed.success) save.mutate(parsed.data.name, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label={t('categories.form.name')}
        value={name}
        onChange={setName}
        maxLength={60}
        error={nameError}
      />

      {category && (
        <p className="text-sm text-paper-600 dark:text-paper-400">
          {t('categories.form.kindFixed')}
        </p>
      )}

      {formError && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {formError}
        </p>
      )}

      <div className="mt-2 flex justify-end gap-2">
        <Button onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {category ? t('common.save') : t('categories.form.create')}
        </Button>
      </div>
    </form>
  );
}
