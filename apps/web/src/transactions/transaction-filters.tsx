import {
  type Account,
  CATEGORY_KINDS,
  type Category,
  TRANSACTION_KINDS,
} from '@finance-tracker/core';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { FilterSelect } from './filter-select.tsx';
import {
  type FiltersChange,
  hasFilters,
  isKind,
  type TransactionListFilters,
  withKind,
} from './filters.ts';
import { PeriodFilter } from './period-filter.tsx';

interface TransactionFiltersProps {
  filters: TransactionListFilters;
  onChange: FiltersChange;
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
  const [customPeriod, setCustomPeriod] = useState(false);
  const optionName = (item: { name: string; archived: boolean }) =>
    item.archived ? t('transactions.form.archived', { name: item.name }) : item.name;
  const categoryOptions = (items: Category[]) =>
    sortByName(items, i18n.language).map((category) => (
      <option key={category.id} value={category.id}>
        {optionName(category)}
      </option>
    ));
  const { kind } = filters;

  function clear() {
    setCustomPeriod(false);
    onChange({});
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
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
        // Opening balances and transfers have no category.
        disabled={kind === 'opening_balance' || kind === 'transfer'}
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
      <PeriodFilter
        filters={filters}
        onChange={onChange}
        custom={customPeriod}
        onCustomChange={setCustomPeriod}
      />
      {(hasFilters(filters) || customPeriod) && (
        <Button variant="ghost" onClick={clear}>
          <X aria-hidden className="size-4" />
          {t('transactions.filters.clear')}
        </Button>
      )}
    </div>
  );
}
