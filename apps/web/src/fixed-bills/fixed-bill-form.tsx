import {
  type Account,
  BILL_PAYMENT_METHODS,
  type Category,
  type FixedBill,
  Money,
  parseAmount,
} from '@finance-tracker/core';
import { Trash2 } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { ConfirmDelete } from '../components/confirm-delete.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { PillOptions } from '../components/pill-options.tsx';
import { SelectField } from '../components/select-field.tsx';
import { PanelBody, PanelFooter } from '../components/side-panel.tsx';
import { TextField } from '../components/text-field.tsx';
import { formatMonthName } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { amountText } from '../transactions/amount-text.ts';
import { useDeleteFixedBill, useSaveFixedBill } from './queries.ts';

const REPEATS = ['monthly', 'yearly'] as const;

/** Any year has the twelve months to name. */
const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1);

/** Gives a field the focus when the panel opens. React keeps `autoFocus` to itself. */
const focusFirst = (field: HTMLInputElement | null) => field?.setAttribute('autofocus', '');

interface FixedBillFormProps {
  /** The bill to edit; leave it out to add one. */
  bill?: FixedBill | undefined;
  /** Every account and category, archived ones included. Only active ones are offered. */
  accounts: Account[];
  categories: Category[];
  onDone: () => void;
}

export function FixedBillForm({ bill, accounts, categories, onDone }: FixedBillFormProps) {
  const { t, i18n } = useTranslation();
  // Active ones, plus the bill's own if it was archived since.
  const accountChoices = sortByName(
    accounts.filter((account) => !account.archived || account.id === bill?.accountId),
    i18n.language,
  );
  const categoryChoices = sortByName(
    categories.filter(
      ({ id, kind, archived }) => kind === 'expense' && (!archived || id === bill?.categoryId),
    ),
    i18n.language,
  );
  const [description, setDescription] = useState(bill?.description ?? '');
  const [amount, setAmount] = useState(() =>
    bill ? amountText(Money.fromJSON(bill.amount), i18n.language) : '',
  );
  const [day, setDay] = useState(bill ? String(bill.day) : '');
  const [yearlyMonth, setYearlyMonth] = useState(bill?.yearlyMonth ?? null);
  const [accountId, setAccountId] = useState(bill?.accountId ?? accountChoices[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(bill?.categoryId ?? '');
  const [paymentMethod, setPaymentMethod] = useState(bill?.paymentMethod ?? 'boleto');
  const [errors, setErrors] = useState<{ description?: string; amount?: string; day?: string }>({});
  const save = useSaveFixedBill(bill);
  const remove = useDeleteFixedBill();
  const [deleting, setDeleting] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const optionName = (item: { name: string; archived: boolean }) =>
    item.archived ? t('transactions.form.archived', { name: item.name }) : item.name;

  /** Backs out of deleting, returning the focus to the button that asked. */
  function keep() {
    flushSync(() => setDeleting(false));
    deleteRef.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const currency = accounts.find((account) => account.id === accountId)?.currency ?? 'BRL';
    const money = parseAmount(amount, currency);
    const dayNumber = /^\d{1,2}$/.test(day.trim()) ? Number(day) : 0;
    const found: typeof errors = {};
    if (description.trim() === '') found.description = t('fixedBills.form.descriptionRequired');
    if (!money?.isPositive()) found.amount = t('fixedBills.form.amountInvalid');
    if (dayNumber < 1 || dayNumber > 31) found.day = t('fixedBills.form.dayInvalid');
    setErrors(found);
    if (!money || Object.keys(found).length > 0) return;

    save.mutate(
      {
        description: description.trim(),
        amount: money.toJSON(),
        day: dayNumber,
        yearlyMonth,
        accountId,
        categoryId: categoryId || null,
        paymentMethod,
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <PanelBody>
        <TextField
          ref={focusFirst}
          label={t('fixedBills.form.description')}
          value={description}
          onChange={setDescription}
          maxLength={200}
          placeholder={t('fixedBills.form.descriptionExample')}
          error={errors.description}
        />
        <div className="grid grid-cols-2 items-start gap-4">
          <TextField
            label={t('fixedBills.form.amount')}
            value={amount}
            onChange={setAmount}
            inputMode="decimal"
            autoComplete="off"
            placeholder={amountText(Money.zero('BRL'), i18n.language)}
            error={errors.amount}
          />
          <TextField
            label={t('fixedBills.form.day')}
            value={day}
            onChange={setDay}
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            placeholder={t('fixedBills.form.dayExample')}
            error={errors.day}
          />
        </div>
        <div className="grid grid-cols-2 items-start gap-4">
          <SelectField
            label={t('transactions.form.category')}
            value={categoryId}
            onChange={setCategoryId}
          >
            <option value="">{t('transactions.form.noCategory')}</option>
            {categoryChoices.map((category) => (
              <option key={category.id} value={category.id}>
                {optionName(category)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('transactions.form.account')}
            value={accountId}
            onChange={setAccountId}
          >
            {accountChoices.map((account) => (
              <option key={account.id} value={account.id}>
                {optionName(account)}
              </option>
            ))}
          </SelectField>
        </div>
        <PillOptions
          label={t('fixedBills.form.paymentMethod')}
          options={BILL_PAYMENT_METHODS.map((value) => ({
            value,
            label: t(`fixedBills.methods.${value}`),
          }))}
          value={paymentMethod}
          onChange={setPaymentMethod}
        />
        <PillOptions
          label={t('fixedBills.form.repeats')}
          options={REPEATS.map((value) => ({ value, label: t(`fixedBills.repeats.${value}`) }))}
          value={yearlyMonth === null ? 'monthly' : 'yearly'}
          onChange={(value) => setYearlyMonth(value === 'monthly' ? null : 1)}
        />
        {yearlyMonth !== null && (
          <SelectField
            label={t('fixedBills.form.month')}
            value={String(yearlyMonth)}
            onChange={(value) => setYearlyMonth(Number(value))}
          >
            {MONTH_NUMBERS.map((number) => (
              <option key={number} value={number}>
                {formatMonthName(`2000-${String(number).padStart(2, '0')}`, i18n.language)}
              </option>
            ))}
          </SelectField>
        )}
        {save.error && (
          <p role="alert" className={FIELD_ERROR_CLASS}>
            {errorMessage(save.error, t)}
          </p>
        )}
        {deleting && bill && (
          <ConfirmDelete
            question={t('fixedBills.form.deleteConfirm')}
            error={remove.error}
            pending={remove.isPending}
            onCancel={keep}
            onConfirm={() => remove.mutate(bill.id, { onSuccess: onDone })}
          />
        )}
      </PanelBody>
      {!deleting && (
        <PanelFooter>
          {bill && (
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
            {bill ? t('common.save') : t('fixedBills.form.create')}
          </Button>
        </PanelFooter>
      )}
    </form>
  );
}
