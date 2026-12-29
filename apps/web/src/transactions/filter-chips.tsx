import {
  type Account,
  CATEGORY_KINDS,
  type Category,
  Money,
  parseAmount,
  TRANSACTION_KINDS,
} from '@finance-tracker/core';
import { CirclePlus, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { DaysForm } from '../components/days-form.tsx';
import { FIELD_CLASS } from '../components/form-styles.ts';
import { OptionList } from '../components/option-list.tsx';
import { Popover } from '../components/popover.tsx';
import { formatDays, formatShortDay, localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { amountText } from './amount-text.ts';
import {
  type FiltersChange,
  hasCategories,
  hasFilters,
  isKind,
  shownMonth,
  type TransactionListFilters,
  toQuery,
  withDays,
  withKind,
  withoutFilters,
} from './filters.ts';

/** The category option for what has none yet. No category has this id. */
const NO_CATEGORY = 'none';

export const CHIP_CLASS =
  'inline-flex h-7 max-w-full items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent bg-sunk px-2.5 text-[0.75rem] transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-50 aria-expanded:border-faint';

interface FilterChipsProps {
  filters: TransactionListFilters;
  onChange: FiltersChange;
  /** Every account and category, archived ones included, since old transactions use them. */
  accounts: Account[];
  categories: Category[];
}

/** One chip for each thing the list can be narrowed by, showing the choice once there is one. */
export function FilterChips({ filters, onChange, accounts, categories }: FilterChipsProps) {
  const { t, i18n } = useTranslation();
  const { kind } = filters;
  const today = localToday();
  const nameOf = (item: { name: string; archived: boolean } | undefined) =>
    item?.archived ? t('transactions.form.archived', { name: item.name }) : item?.name;
  const account = accounts.find((item) => item.id === filters.accountId);
  const category = categories.find((item) => item.id === filters.categoryId);
  const noCategory = t('transactions.form.noCategory');
  const days = toQuery(filters, today);
  const daysText = useDaysText(filters);
  const amountsText = useAmountsText(filters);

  return (
    <>
      <FilterChip label={t('transactions.filters.account')} chosen={nameOf(account)}>
        {(close) => (
          <OptionList
            searchLabel={t('transactions.filters.searchAccount')}
            value={filters.accountId}
            options={[
              ...sortByName(accounts, i18n.language).map((item) => ({
                value: item.id,
                label: nameOf(item) ?? '',
              })),
              ...clearOption(filters.accountId, t('transactions.filters.allAccounts')),
            ]}
            onChoose={(accountId) => {
              onChange({ ...filters, accountId });
              close();
            }}
          />
        )}
      </FilterChip>
      <FilterChip
        label={t('transactions.filters.kind')}
        chosen={kind && t(`transactions.filters.kinds.${kind}`)}
      >
        {(close) => (
          <OptionList
            searchLabel={t('transactions.filters.kind')}
            value={kind}
            options={[
              ...TRANSACTION_KINDS.map((value) => ({
                value,
                label: t(`transactions.filters.kinds.${value}`),
              })),
              ...clearOption(kind, t('transactions.filters.allKinds')),
            ]}
            onChoose={(value) => {
              onChange(withKind(filters, isKind(value) ? value : undefined, categories));
              close();
            }}
          />
        )}
      </FilterChip>
      <FilterChip
        label={t('transactions.filters.category')}
        chosen={filters.uncategorized ? noCategory : nameOf(category)}
        // Opening balances and transfers have no category.
        disabled={!hasCategories(kind)}
      >
        {(close) => (
          <OptionList
            searchLabel={t('transactions.filters.searchCategory')}
            value={filters.uncategorized ? NO_CATEGORY : filters.categoryId}
            options={[
              { value: NO_CATEGORY, label: noCategory },
              ...CATEGORY_KINDS.filter((group) => !kind || kind === group).flatMap((group) =>
                sortByName(
                  categories.filter((item) => item.kind === group),
                  i18n.language,
                ).map((item) => ({
                  value: item.id,
                  label: nameOf(item) ?? '',
                  group: t(`categories.kinds.${group}`),
                })),
              ),
              ...clearOption(
                filters.categoryId ?? (filters.uncategorized ? NO_CATEGORY : undefined),
                t('transactions.filters.allCategories'),
              ),
            ]}
            onChoose={(value) => {
              const { categoryId: _, uncategorized: __, ...rest } = filters;
              onChange(
                value === NO_CATEGORY
                  ? { ...rest, uncategorized: true }
                  : { ...rest, categoryId: value },
              );
              close();
            }}
          />
        )}
      </FilterChip>
      <FilterChip label={t('transactions.filters.date')} chosen={daysText}>
        {(close) => (
          <>
            <div className="border-line border-b p-1.5">
              {(['thisYear', 'everything'] as const).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    const year = today.slice(0, 4);
                    onChange(
                      withDays(
                        filters,
                        choice === 'everything'
                          ? { everything: true }
                          : { from: `${year}-01-01`, to: `${year}-12-31` },
                      ),
                    );
                    close();
                  }}
                  className="block w-full rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-line focus-visible:bg-line focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-inset"
                >
                  {t(`transactions.filters.${choice}`)}
                </button>
              ))}
            </div>
            <DaysForm
              from={days.from ?? ''}
              to={days.to ?? ''}
              onPick={(range) => {
                onChange(withDays(filters, range));
                close();
              }}
            />
          </>
        )}
      </FilterChip>
      <FilterChip label={t('transactions.filters.amount')} chosen={amountsText}>
        {(close) => (
          <AmountsForm
            filters={filters}
            onApply={(amounts) => {
              onChange({ ...filters, ...amounts });
              close();
            }}
          />
        )}
      </FilterChip>
      {hasFilters(filters) && (
        <Button
          variant="ghost"
          className="h-7 px-2.5! text-xs!"
          onClick={() => onChange(withoutFilters(filters))}
        >
          <X aria-hidden className="size-3.5" />
          {t('transactions.filters.clear')}
        </Button>
      )}
    </>
  );
}

/** The option to stop filtering, offered once there is a filter. */
function clearOption(value: string | undefined, label: string) {
  return value ? [{ value: '', label, clears: true }] : [];
}

interface FilterChipProps {
  label: string;
  /** What was chosen, or nothing for "any". */
  chosen: string | undefined;
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}

function FilterChip({ label, chosen, disabled, children }: FilterChipProps) {
  return (
    <Popover
      label={label}
      disabled={disabled}
      className={`${CHIP_CLASS} ${chosen ? 'border-line-strong' : ''}`}
      trigger={
        <>
          <CirclePlus aria-hidden className="size-3.5 shrink-0 text-muted" />
          {label}
          {chosen && (
            <span className="max-w-56 truncate rounded bg-page px-1.5 text-[0.6875rem] leading-4.5">
              {chosen}
            </span>
          )}
        </>
      }
    >
      {children}
    </Popover>
  );
}

/** The days chosen in place of a month, in words. */
function useDaysText(filters: TransactionListFilters): string | undefined {
  const { t, i18n } = useTranslation();
  const { from, to, everything } = filters;
  if (shownMonth(filters, localToday())) return undefined;
  if (everything) return t('transactions.filters.everything');
  if (from && to) return formatDays(from, to, i18n.language);
  return from
    ? t('transactions.filters.since', { day: formatShortDay(from, i18n.language) })
    : t('transactions.filters.until', { day: formatShortDay(to ?? '', i18n.language) });
}

/** The amounts chosen, in words. */
function useAmountsText({ minAmount, maxAmount }: TransactionListFilters): string | undefined {
  const { t, i18n } = useTranslation();
  const text = (amount: string) => amountText(Money.parse(amount, 'BRL'), i18n.language);
  if (minAmount && maxAmount) {
    return t('transactions.filters.between', { min: text(minAmount), max: text(maxAmount) });
  }
  if (minAmount) return t('transactions.filters.atLeast', { min: text(minAmount) });
  return maxAmount && t('transactions.filters.atMost', { max: text(maxAmount) });
}

type Amounts = Pick<TransactionListFilters, 'minAmount' | 'maxAmount'>;

function AmountsForm({
  filters,
  onApply,
}: {
  filters: Amounts;
  onApply: (amounts: Amounts) => void;
}) {
  const { t, i18n } = useTranslation();
  const typed = (amount: string | undefined) =>
    amount ? amountText(Money.parse(amount, 'BRL'), i18n.language) : '';
  const [min, setMin] = useState(typed(filters.minAmount));
  const [max, setMax] = useState(typed(filters.maxAmount));
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    // Signs don't count, so "-50" means the same as "50".
    const read = (text: string) => (text.trim() ? parseAmount(text, 'BRL')?.abs() : undefined);
    const [smallest, largest] = [read(min), read(max)];
    if ((min.trim() && !smallest) || (max.trim() && !largest)) {
      setProblem(t('transactions.form.amountInvalid'));
    } else if (smallest && largest && smallest.compare(largest) > 0) {
      setProblem(t('transactions.filters.amountsCrossed'));
    } else {
      onApply({
        minAmount: smallest?.toDecimalString(),
        maxAmount: largest?.toDecimalString(),
      });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex w-72 flex-col gap-3 p-3">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['min', min, setMin],
            ['max', max, setMax],
          ] as const
        ).map(([end, value, set]) => (
          <label key={end}>
            <span className="mb-1 block text-muted text-xs">
              {t(`transactions.filters.${end}Amount`)}
            </span>
            <input
              value={value}
              onChange={(event) => set(event.target.value)}
              inputMode="decimal"
              autoComplete="off"
              placeholder={typed('0')}
              className={FIELD_CLASS}
            />
          </label>
        ))}
      </div>
      {problem && (
        <p role="alert" className="text-loss text-xs">
          {problem}
        </p>
      )}
      <Button type="submit" variant="primary">
        {t('common.days.apply')}
      </Button>
    </form>
  );
}
