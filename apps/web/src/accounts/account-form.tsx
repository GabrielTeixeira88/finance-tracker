import {
  ACCOUNT_TYPES,
  type Account,
  type AccountType,
  createAccountInput,
} from '@finance-tracker/core';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_CLASS, FIELD_ERROR_CLASS, LABEL_CLASS } from '../components/form-styles.ts';
import { useSaveAccount } from './queries.ts';

interface AccountFormProps {
  /** The account to edit; leave out to create a new one. */
  account?: Account;
  onDone: () => void;
}

export function AccountForm({ account, onDone }: AccountFormProps) {
  const { t } = useTranslation();
  const id = useId();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking');
  const [nameMissing, setNameMissing] = useState(false);
  const save = useSaveAccount(account);

  const nameTaken = save.error instanceof ApiError && save.error.code === 'account_name_taken';
  const nameError = nameMissing
    ? t('accounts.form.nameRequired')
    : nameTaken
      ? errorMessage(save.error, t)
      : null;
  const formError = save.error && !nameTaken ? errorMessage(save.error, t) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    // The same rules the server applies, so most mistakes are caught before sending.
    const parsed = createAccountInput.safeParse({ name, type });
    setNameMissing(!parsed.success);
    if (parsed.success) {
      save.mutate({ name: parsed.data.name, type: parsed.data.type }, { onSuccess: onDone });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor={`${id}-name`} className={LABEL_CLASS}>
          {t('accounts.form.name')}
        </label>
        <input
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          aria-invalid={nameError !== null}
          aria-describedby={nameError ? `${id}-name-error` : undefined}
          className={FIELD_CLASS}
        />
        {nameError && (
          <p id={`${id}-name-error`} className={FIELD_ERROR_CLASS}>
            {nameError}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-type`} className={LABEL_CLASS}>
          {t('accounts.form.type')}
        </label>
        <select
          id={`${id}-type`}
          value={type}
          onChange={(event) => setType(event.target.value as AccountType)}
          className={FIELD_CLASS}
        >
          {ACCOUNT_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`accounts.types.${value}`)}
            </option>
          ))}
        </select>
      </div>

      {formError && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {formError}
        </p>
      )}

      <div className="mt-2 flex justify-end gap-2">
        <Button onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {account ? t('common.save') : t('accounts.form.create')}
        </Button>
      </div>
    </form>
  );
}
