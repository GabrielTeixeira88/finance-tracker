import { type Category, formatMoney, type Transaction } from '@finance-tracker/core';
import { Tag, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { OptionList } from '../components/option-list.tsx';
import { Popover } from '../components/popover.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { hasCategories } from './filters.ts';
import { netTotals } from './net-totals.ts';
import { useCategorizeTransactions } from './queries.ts';

interface SelectionBarProps {
  /** The transactions chosen in the list, at least one. */
  selected: Transaction[];
  categories: Category[];
  onDelete: () => void;
  onClear: () => void;
}

/** What to do with the transactions chosen. It stays in view while the list scrolls. */
export function SelectionBar({ selected, categories, onDelete, onClear }: SelectionBarProps) {
  const { t, i18n } = useTranslation();
  const categorize = useCategorizeTransactions();
  const eligible = selected.filter(({ kind }) => hasCategories(kind));
  // A category belongs to one kind, so income and expenses take turns.
  const [kind, ...otherKinds] = new Set(eligible.map((transaction) => transaction.kind));
  const mixed = otherKinds.length > 0;

  return (
    <section
      aria-label={t('transactions.selection.label')}
      className="sticky bottom-4 z-10 mx-auto mt-3 flex w-max max-w-full flex-wrap items-center gap-2.5 rounded-3xl border border-line-strong bg-page py-1.5 pr-2 pl-4 text-[0.75rem] shadow-lg"
    >
      <span role="status" className="font-medium">
        {t('transactions.selection.count', { count: selected.length })}
      </span>
      {netTotals(selected).map((total) => (
        <span key={total.currency} className="text-muted">
          {formatMoney(total, i18n.language)}
        </span>
      ))}
      {(mixed || eligible.length < selected.length) && (
        <span className="text-muted">
          {mixed ? t('transactions.selection.mixedKinds') : t('transactions.selection.skipped')}
        </span>
      )}
      <span aria-hidden className="h-4.5 w-px bg-line-strong" />
      <Popover
        label={t('transactions.selection.chooseCategory')}
        disabled={mixed || eligible.length === 0}
        className={buttonClass('secondary')}
        trigger={
          <>
            <Tag aria-hidden className="size-3.5" />
            {t('transactions.form.category')}
          </>
        }
      >
        {(close) => (
          <>
            <OptionList
              searchLabel={t('transactions.filters.searchCategory')}
              disabled={categorize.isPending}
              options={[
                ...sortByName(
                  categories.filter((item) => item.kind === kind && !item.archived),
                  i18n.language,
                ).map((item) => ({ value: item.id, label: item.name })),
                {
                  value: '',
                  label: t('transactions.list.removeCategory'),
                  group: t('transactions.form.noCategory'),
                  clears: true,
                },
              ]}
              onChoose={(categoryId) =>
                categorize.mutate(
                  { ids: eligible.map(({ id }) => id), categoryId: categoryId || null },
                  {
                    onSuccess: () => {
                      close();
                      onClear();
                    },
                  },
                )
              }
            />
            {categorize.error && (
              <p role="alert" className="max-w-63 px-3 pb-3 text-loss text-xs">
                {errorMessage(categorize.error, t)}
              </p>
            )}
          </>
        )}
      </Popover>
      <Button onClick={onDelete}>
        <Trash2 aria-hidden className="size-3.5" />
        {t('common.delete')}
      </Button>
      <button
        type="button"
        aria-label={t('transactions.selection.clear')}
        onClick={onClear}
        className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
      >
        <X aria-hidden className="size-4" />
      </button>
    </section>
  );
}
