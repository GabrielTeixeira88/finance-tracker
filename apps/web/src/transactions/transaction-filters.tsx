import {
  type Account,
  CATEGORY_KINDS,
  type Category,
  TRANSACTION_KINDS,
} from '@finance-tracker/core';
import { X } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { FIELD_CLASS } from '../components/form-styles.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { hasFilters, isKind, type TransactionListFilters, withKind } from './filters.ts';

interface TransactionFiltersProps {
  filters: TransactionListFilters;
  onChange: (filters: TransactionListFilters) => void;
  /** Every account and category, archived ones included, since old transactions use them. */
  accounts: Account[];
  categories: Category[];
}

export function TransactionFilters({
  filters,
  onChange,
  accounts,
  categories,
}: TransactionFiltersProps) {
  const { t, i18n } = useTranslation();
  const optionName = (item: { name: string; archived: boolean }) =>
    item.archived ? t('transactions.form.archived', { name: item.name }) : item.name;
  const categoryOptions = (items: Category[]) =>
    sortByName(items, i18n.language).map((category) => (
      <option key={category.id} value={category.id}>
        {optionName(category)}
      </option>
    ));
  const { kind } = filters;

  return (
    <div className="mb-6 flex flex-wrap gap-2">
      <FilterSelect
        label={t('transactions.filters.account')}
        value={filters.accountId ?? ''}
        onChange={(accountId) => onChange({ ...filters, accountId })}
      >
        <option value="">{t('transactions.filters.allAccounts')}</option>
        {sortByName(accounts, i18n.language).map((account) => (
          <option key={account.id} value={account.id}>
            {optionName(account)}
          </option>
        ))}
      </FilterSelect>
      <FilterSelect
        label={t('transactions.filters.kind')}
        value={kind ?? ''}
        onChange={(value) =>
          onChange(withKind(filters, isKind(value) ? value : undefined, categories))
        }
      >
        <option value="">{t('transactions.filters.allKinds')}</option>
        {TRANSACTION_KINDS.map((value) => (
          <option key={value} value={value}>
            {t(`transactions.filters.kinds.${value}`)}
          </option>
        ))}
      </FilterSelect>
      <FilterSelect
        label={t('transactions.filters.category')}
        value={filters.categoryId ?? ''}
        onChange={(categoryId) => onChange({ ...filters, categoryId })}
        // An opening balance has no category.
        disabled={kind === 'opening_balance'}
      >
        <option value="">{t('transactions.filters.allCategories')}</option>
        {kind === 'expense' || kind === 'income'
          ? categoryOptions(categories.filter((category) => category.kind === kind))
          : !kind &&
            CATEGORY_KINDS.map((categoryKind) => (
              <optgroup key={categoryKind} label={t(`categories.kinds.${categoryKind}`)}>
                {categoryOptions(categories.filter((category) => category.kind === categoryKind))}
              </optgroup>
            ))}
      </FilterSelect>
      {hasFilters(filters) && (
        <Button variant="ghost" onClick={() => onChange({})}>
          <X aria-hidden className="size-4" />
          {t('transactions.filters.clear')}
        </Button>
      )}
    </div>
  );
}

interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
}

/** A compact select. Its first option ("All accounts", …) says what it filters by. */
function FilterSelect({ label, value, onChange, disabled, children }: FilterSelectProps) {
  const id = useId();

  return (
    <div className="w-full sm:w-48">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className={`${FIELD_CLASS} disabled:opacity-50`}
      >
        {children}
      </select>
    </div>
  );
}
