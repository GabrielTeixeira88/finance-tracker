import {
  type Account,
  type Category,
  isoDate,
  Money,
  parseAmount,
  type SingleTransaction,
  type Transaction,
  type Transfer,
} from '@finance-tracker/core';
import { ArrowLeftRight, Trash2 } from 'lucide-react';
import { type FormEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { FIELD_ERROR_CLASS, LABEL_CLASS } from '../components/form-styles.ts';
import { SelectField } from '../components/select-field.tsx';
import { PanelBody, PanelFooter } from '../components/side-panel.tsx';
import { TextField } from '../components/text-field.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { amountText } from './amount-text.ts';
import { DeleteConfirmation } from './delete-confirmation.tsx';
import { useSaveTransaction, useSaveTransfer } from './queries.ts';

/**
 * The kinds people choose between. A new transaction can also be a transfer; an existing one
 * keeps being one or not, and an opening balance keeps its kind.
 */
const NEW_KINDS = ['expense', 'income', 'transfer'] as const;
const ENTRY_KINDS = ['expense', 'income'] as const;
type ChosenKind = (typeof NEW_KINDS)[number];

/** API errors shown under the field they concern rather than below the form. */
const ACCOUNT_ERRORS = new Set(['unknown_account', 'account_archived', 'opening_balance_exists']);
const CATEGORY_ERRORS = new Set([
  'unknown_category',
  'category_archived',
  'category_kind_mismatch',
]);

const KIND_OPTION_CLASS =
  'inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-muted text-sm transition-colors hover:text-ink has-checked:bg-page has-checked:font-medium has-checked:text-ink has-checked:shadow-sm has-checked:ring-1 has-checked:ring-line has-focus-visible:outline-2 has-focus-visible:outline-ink';

/** Gives a field the focus when the panel opens. React keeps `autoFocus` to itself. */
const focusFirst = (field: HTMLInputElement | null) => field?.setAttribute('autofocus', '');

interface TransactionFormProps {
  /**
   * The transaction to edit, or a leg of the transfer to edit; leave it out to add a new one,
   * which may be either. A transfer stays a transfer, and a transaction can't become one.
   */
  listed?: Transaction;
  /** The whole transfer, when `listed` is one of its legs. */
  transfer?: Transfer;
  /** Every account and category, archived ones included. Only active ones are offered. */
  accounts: Account[];
  categories: Category[];
  onDone: () => void;
}

export function TransactionForm({
  listed,
  transfer,
  accounts,
  categories,
  onDone,
}: TransactionFormProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const transaction = listed?.kind === 'transfer' ? undefined : listed;
  const editing = transaction ?? transfer;
  // Active accounts, plus those the transaction or transfer has if they were archived since.
  const ownAccounts = [transaction?.accountId, transfer?.fromAccountId, transfer?.toAccountId];
  const accountChoices = sortByName(
    accounts.filter((account) => !account.archived || ownAccounts.includes(account.id)),
    i18n.language,
  );
  const [kind, setKind] = useState<ChosenKind | 'opening_balance'>(
    transfer ? 'transfer' : (transaction?.kind ?? 'expense'),
  );
  const [amount, setAmount] = useState(() => (editing ? typedAmount(editing, i18n.language) : ''));
  const [date, setDate] = useState(() => editing?.date ?? localToday());
  // Where the money is, or where a transfer comes from.
  const [accountId, setAccountId] = useState(
    transaction?.accountId ?? transfer?.fromAccountId ?? accountChoices[0]?.id ?? '',
  );
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  // Where a transfer goes.
  const [toAccountId, setToAccountId] = useState(transfer?.toAccountId ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});
  const saveTransaction = useSaveTransaction(transaction);
  const saveTransfer = useSaveTransfer(transfer);
  const [deleting, setDeleting] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);

  if (accountChoices.length === 0) return <NoAccounts onDone={onDone} />;

  const isOpening = kind === 'opening_balance';
  const isTransfer = kind === 'transfer';
  const save = isTransfer ? saveTransfer : saveTransaction;
  // A transfer goes to another account: the one chosen, or else the first one.
  const toChoices = accountChoices.filter((account) => account.id !== accountId);
  const toId = toChoices.some((account) => account.id === toAccountId)
    ? toAccountId
    : (toChoices[0]?.id ?? '');
  // Active categories of this kind, plus the transaction's own if it was archived since.
  const categoryChoices = sortByName(
    categories.filter(
      (category) =>
        category.kind === kind && (!category.archived || category.id === transaction?.categoryId),
    ),
    i18n.language,
  );
  const optionName = (item: { name: string; archived: boolean }) =>
    item.archived ? t('transactions.form.archived', { name: item.name }) : item.name;

  const code = save.error instanceof ApiError ? save.error.code : '';
  // A transfer's account errors don't say which of its two accounts, so they go below the form.
  const accountError = ACCOUNT_ERRORS.has(code) && !isTransfer ? errorMessage(save.error, t) : null;
  const categoryError = CATEGORY_ERRORS.has(code) ? errorMessage(save.error, t) : null;
  const formError =
    save.error && !accountError && !categoryError ? errorMessage(save.error, t) : null;

  function changeKind(next: ChosenKind) {
    setKind(next);
    // A category belongs to one kind, so switching kinds clears it.
    if (categories.find((category) => category.id === categoryId)?.kind !== next) {
      setCategoryId('');
    }
  }

  /** Backs out of deleting, returning the focus to the button that asked. */
  function keep() {
    flushSync(() => setDeleting(false));
    deleteRef.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const currency = accounts.find((account) => account.id === accountId)?.currency ?? 'BRL';
    const parsed = parseAmount(amount, currency);
    const found: typeof errors = {};
    if (!parsed) found.amount = t('transactions.form.amountInvalid');
    else if (!isOpening && !parsed.isPositive()) {
      found.amount = t('transactions.form.amountNotPositive');
    }
    if (!isoDate.safeParse(date).success) found.date = t('transactions.form.dateInvalid');
    setErrors(found);
    if (!parsed || found.amount || found.date) return;

    if (isTransfer) {
      if (!toId) return;
      saveTransfer.mutate(
        {
          fromAccountId: accountId,
          toAccountId: toId,
          date,
          amount: parsed.toJSON(),
          description: description.trim(),
        },
        { onSuccess: onDone },
      );
      return;
    }
    saveTransaction.mutate(
      {
        accountId,
        kind,
        date,
        // People type income and expenses without a sign; an expense is stored as negative.
        amount: (kind === 'expense' ? parsed.negate() : parsed).toJSON(),
        categoryId: isOpening ? null : categoryId || null,
        description: description.trim(),
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <PanelBody>
        {isOpening || transfer ? (
          // These keep their kind.
          <div>
            <p className={LABEL_CLASS}>{t('transactions.form.kind')}</p>
            <p className="text-sm">{t(`transactions.kinds.${kind}`)}</p>
            {isOpening && (
              <p className="mt-1 text-muted text-sm">{t('transactions.form.openingHint')}</p>
            )}
          </div>
        ) : (
          <fieldset>
            <legend className="sr-only">{t('transactions.form.kind')}</legend>
            <div className="inline-flex gap-0.5 rounded-full border border-line bg-sunk p-0.75">
              {(transaction ? ENTRY_KINDS : NEW_KINDS).map((value) => (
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
        )}

        <div className="grid grid-cols-2 items-start gap-4">
          <TextField
            ref={focusFirst}
            label={t('transactions.form.amount')}
            value={amount}
            onChange={setAmount}
            inputMode="decimal"
            autoComplete="off"
            placeholder={amountText(Money.zero('BRL'), i18n.language)}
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
        </div>
        <div className={isTransfer ? 'grid grid-cols-2 items-start gap-4' : ''}>
          <SelectField
            label={isTransfer ? t('transactions.form.from') : t('transactions.form.account')}
            value={accountId}
            onChange={setAccountId}
            error={accountError}
          >
            {accountChoices.map((account) => (
              <option key={account.id} value={account.id}>
                {optionName(account)}
              </option>
            ))}
          </SelectField>
          {isTransfer && (
            <SelectField
              label={t('transactions.form.to')}
              value={toId}
              onChange={setToAccountId}
              error={toChoices.length === 0 ? t('transactions.form.noOtherAccount') : null}
            >
              {toChoices.length === 0 && <option value="">—</option>}
              {toChoices.map((account) => (
                <option key={account.id} value={account.id}>
                  {optionName(account)}
                </option>
              ))}
            </SelectField>
          )}
        </div>
        {isTransfer && (
          <p className="flex gap-2.5 rounded-lg bg-sunk px-3 py-2.5 text-[0.75rem] text-muted">
            <ArrowLeftRight aria-hidden className="mt-px size-4 shrink-0" />
            {t('transactions.form.transferNote')}
          </p>
        )}
        {!isOpening && !isTransfer && (
          <SelectField
            label={t('transactions.form.category')}
            value={categoryId}
            onChange={setCategoryId}
            error={categoryError}
          >
            <option value="">{t('transactions.form.noCategory')}</option>
            {categoryChoices.map((category) => (
              <option key={category.id} value={category.id}>
                {optionName(category)}
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          label={t('transactions.form.description')}
          value={description}
          onChange={setDescription}
          maxLength={200}
          placeholder={kind === 'opening_balance' ? '' : t(`transactions.form.examples.${kind}`)}
        />

        {formError && (
          <p role="alert" className={FIELD_ERROR_CLASS}>
            {formError}
          </p>
        )}
        {deleting && listed && (
          <DeleteConfirmation
            ids={[listed.id]}
            question={
              transfer
                ? t('transactions.form.deleteTransferConfirm')
                : t('transactions.form.deleteConfirm')
            }
            onCancel={keep}
            onDeleted={onDone}
          />
        )}
      </PanelBody>
      {!deleting && (
        <PanelFooter>
          {editing && (
            <Button
              ref={deleteRef}
              variant="ghost"
              className="mr-auto"
              onClick={() => setDeleting(true)}
            >
              <Trash2 aria-hidden className="size-4" />
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {editing ? t('common.save') : t('transactions.form.create')}
          </Button>
        </PanelFooter>
      )}
    </form>
  );
}

/** The amount as the form shows it: without a sign, except for an opening balance. */
function typedAmount(editing: SingleTransaction | Transfer, language: string): string {
  const money = Money.fromJSON(editing.amount);
  const keepsSign = 'kind' in editing && editing.kind === 'opening_balance';
  return amountText(keepsSign ? money : money.abs(), language);
}

/** Every transaction belongs to an account, so the form needs one first. */
function NoAccounts({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();

  return (
    <>
      <PanelBody>
        <p className="text-muted text-sm">{t('transactions.form.noAccounts')}</p>
      </PanelBody>
      <PanelFooter>
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Link to="/settings/accounts" onClick={onDone} className={buttonClass('primary')}>
          {t('transactions.form.goToAccounts')}
        </Link>
      </PanelFooter>
    </>
  );
}
