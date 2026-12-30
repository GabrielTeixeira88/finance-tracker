import {
  ACCOUNT_TYPES,
  type Account,
  type AccountType,
  type CreateAccountInput,
  createAccountInput,
  isoDate,
  Money,
  parseAmount,
} from '@finance-tracker/core';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_CLASS, FIELD_ERROR_CLASS, LABEL_CLASS } from '../components/form-styles.ts';
import { TextField } from '../components/text-field.tsx';
import { localToday } from '../i18n/format-day.ts';
import { amountText } from '../transactions/amount-text.ts';
import { CardFields, cardValues, readCard } from './card-fields.tsx';
import { useAccounts, useSaveAccount } from './queries.ts';

type OpeningBalanceInput = NonNullable<CreateAccountInput['openingBalance']>;

interface AccountFormProps {
  /** The account to edit; leave out to create a new one. */
  account?: Account;
  onDone: () => void;
}

export function AccountForm({ account, onDone }: AccountFormProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const accounts = useAccounts();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking');
  const [nameMissing, setNameMissing] = useState(false);
  const [openingAmount, setOpeningAmount] = useState('');
  const [openingDate, setOpeningDate] = useState(() => localToday());
  const [openingErrors, setOpeningErrors] = useState<{ amount?: string; date?: string }>({});
  const [card, setCard] = useState(() => {
    const limit = account?.card?.limit;
    return cardValues(account?.card, limit ? amountText(Money.fromJSON(limit), i18n.language) : '');
  });
  const [checked, setChecked] = useState(false);
  const isCard = type === 'credit_card';
  const readTerms = readCard(card);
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
    setChecked(true);
    // The same rules the server applies, so most mistakes are caught before sending.
    const parsed = createAccountInput.safeParse({ name, type });
    setNameMissing(!parsed.success);
    const opening = account ? {} : readOpeningBalance();
    const wrongCard = isCard && Object.keys(readTerms.errors).length > 0;
    if (parsed.success && !opening.invalid && !wrongCard) {
      save.mutate(
        {
          name: parsed.data.name,
          type: parsed.data.type,
          openingBalance: opening.value,
          ...(isCard && { card: readTerms.card }),
        },
        { onSuccess: onDone },
      );
    }
  }

  /** The opening balance typed in. Left blank or zero, the account starts without one. */
  function readOpeningBalance(): { value?: OpeningBalanceInput; invalid?: true } {
    const blank = openingAmount.trim() === '';
    // New accounts use the default currency, the only one for now.
    const amount = blank ? null : parseAmount(openingAmount, 'BRL');
    const found: typeof openingErrors = {};
    if (!blank && !amount) found.amount = t('accounts.form.opening.amountInvalid');
    if (!blank && !isoDate.safeParse(openingDate).success) {
      found.date = t('accounts.form.opening.dateInvalid');
    }
    setOpeningErrors(found);
    if (found.amount || found.date) return { invalid: true };
    if (!amount || amount.isZero()) return {};
    return { value: { date: openingDate, amount: amount.toJSON() } };
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label={t('accounts.form.name')}
        value={name}
        onChange={setName}
        maxLength={100}
        error={nameError}
      />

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

      {isCard && (
        <CardFields
          values={card}
          onChange={setCard}
          errors={checked ? readTerms.errors : {}}
          accounts={accounts.data ?? []}
        />
      )}

      {/* Only when creating: later, the opening balance is edited as a transaction. */}
      {!account && (
        <fieldset>
          <legend className={LABEL_CLASS}>{t('accounts.form.opening.title')}</legend>
          <p className="mb-3 text-sm text-muted">{t('accounts.form.opening.hint')}</p>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t('accounts.form.opening.amount')}
              value={openingAmount}
              onChange={setOpeningAmount}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              error={openingErrors.amount}
            />
            <TextField
              type="date"
              label={t('accounts.form.opening.date')}
              value={openingDate}
              onChange={setOpeningDate}
              min="1900-01-01"
              max="2999-12-31"
              error={openingErrors.date}
            />
          </div>
        </fieldset>
      )}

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
