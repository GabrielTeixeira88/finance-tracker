import { type Account, type Category, isoDate, parseAmount } from '@finance-tracker/core';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS, LABEL_CLASS } from '../components/form-styles.ts';
import { SelectField } from '../components/select-field.tsx';
import { TextField } from '../components/text-field.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { useCreateTransaction } from './queries.ts';

/** The kinds people choose between. Opening balances are set on the account instead. */
const ENTRY_KINDS = ['expense', 'income'] as const;
type EntryKind = (typeof ENTRY_KINDS)[number];

/** API errors shown under the field they concern rather than below the form. */
const ACCOUNT_ERRORS = new Set(['unknown_account', 'account_archived']);
const CATEGORY_ERRORS = new Set([
  'unknown_category',
  'category_archived',
  'category_kind_mismatch',
]);

const KIND_OPTION_CLASS =
  'cursor-pointer rounded px-3 py-1.5 text-center font-medium text-sm text-zinc-600 transition-colors has-checked:bg-white has-checked:text-zinc-900 has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-accent-600 dark:text-zinc-400 dark:has-checked:bg-zinc-900 dark:has-checked:text-zinc-100';

interface TransactionFormProps {
  /** Every account and category, archived ones included. Only active ones are offered. */
  accounts: Account[];
  categories: Category[];
  onDone: () => void;
}

export function TransactionForm({ accounts, categories, onDone }: TransactionFormProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const activeAccounts = sortByName(
    accounts.filter((account) => !account.archived),
    i18n.language,
  );
  const [kind, setKind] = useState<EntryKind>('expense');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => localToday());
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});
  const save = useCreateTransaction();

  if (activeAccounts.length === 0) return <NoAccounts onDone={onDone} />;

  const kindCategories = sortByName(
    categories.filter((category) => category.kind === kind && !category.archived),
    i18n.language,
  );
  const code = save.error instanceof ApiError ? save.error.code : '';
  const accountError = ACCOUNT_ERRORS.has(code) ? errorMessage(save.error, t) : null;
  const categoryError = CATEGORY_ERRORS.has(code) ? errorMessage(save.error, t) : null;
  const formError =
    save.error && !accountError && !categoryError ? errorMessage(save.error, t) : null;

  function changeKind(next: EntryKind) {
    setKind(next);
    // A category belongs to one kind, so switching kinds clears it.
    if (categories.find((category) => category.id === categoryId)?.kind !== next) {
      setCategoryId('');
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const currency = accounts.find((account) => account.id === accountId)?.currency ?? 'BRL';
    const parsed = parseAmount(amount, currency);
    const found: typeof errors = {};
    if (!parsed) found.amount = t('transactions.form.amountInvalid');
    else if (!parsed.isPositive()) found.amount = t('transactions.form.amountNotPositive');
    if (!isoDate.safeParse(date).success) found.date = t('transactions.form.dateInvalid');
    setErrors(found);
    if (!parsed || found.amount || found.date) return;

    save.mutate(
      {
        accountId,
        kind,
        date,
        // People type the amount without a sign; an expense is stored as negative.
        amount: (kind === 'expense' ? parsed.negate() : parsed).toJSON(),
        categoryId: categoryId || null,
        description: description.trim(),
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <fieldset>
        <legend className={LABEL_CLASS}>{t('transactions.form.kind')}</legend>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-zinc-100 p-1 dark:bg-zinc-800">
          {ENTRY_KINDS.map((value) => (
            <label key={value} className={KIND_OPTION_CLASS}>
              <input
                type="radio"
                name={`${id}-kind`}
                value={value}
                checked={kind === value}
                onChange={() => changeKind(value)}
                className="sr-only"
              />
              {t(`transactions.kinds.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <TextField
        label={t('transactions.form.amount')}
        value={amount}
        onChange={setAmount}
        inputMode="decimal"
        autoComplete="off"
        error={errors.amount}
      />
      <TextField
        type="date"
        label={t('transactions.form.date')}
        value={date}
        onChange={setDate}
        min="1900-01-01"
        max="2999-12-31"
        error={errors.date}
      />
      <SelectField
        label={t('transactions.form.account')}
        value={accountId}
        onChange={setAccountId}
        error={accountError}
      >
        {activeAccounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={t('transactions.form.category')}
        value={categoryId}
        onChange={setCategoryId}
        error={categoryError}
      >
        <option value="">{t('transactions.form.noCategory')}</option>
        {kindCategories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('transactions.form.description')}
        value={description}
        onChange={setDescription}
        maxLength={200}
      />

      {formError && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {formError}
        </p>
      )}

      <div className="mt-2 flex justify-end gap-2">
        <Button onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {t('transactions.form.create')}
        </Button>
      </div>
    </form>
  );
}

/** Every transaction belongs to an account, so the form needs one first. */
function NoAccounts({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('transactions.form.noAccounts')}
      </p>
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>{t('common.cancel')}</Button>
        <Link
          to="/accounts"
          onClick={onDone}
          className="inline-flex items-center justify-center rounded-md bg-accent-600 px-3 py-2 font-medium text-sm text-white shadow-sm hover:bg-accent-700 focus-visible:outline-2 focus-visible:outline-accent-600 focus-visible:outline-offset-2 dark:bg-accent-500 dark:hover:bg-accent-400"
        >
          {t('transactions.form.goToAccounts')}
        </Link>
      </div>
    </div>
  );
}
