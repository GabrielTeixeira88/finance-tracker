import {
  type Account,
  type Category,
  formatMoney,
  Money,
  parseInstallment,
  type SingleTransaction,
  type Transaction,
  type TransactionKind,
} from '@finance-tracker/core';
import {
  ArrowLeftRight,
  EllipsisVertical,
  FileText,
  Pencil,
  PencilLine,
  Plug,
  Trash2,
  WandSparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Checkbox } from '../components/checkbox.tsx';
import { OptionList } from '../components/option-list.tsx';
import { Popover } from '../components/popover.tsx';
import { formatHeadingDay, localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { netTotals } from './net-totals.ts';
import { useSetCategory } from './queries.ts';

const AMOUNT_COLORS: Record<TransactionKind, string> = {
  income: 'text-gain',
  expense: 'text-loss',
  opening_balance: 'text-muted',
  transfer: 'text-muted',
};

const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-line focus-visible:bg-line focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-inset';

interface TransactionTableProps {
  /** Newest first, each transfer once, as the API lists them. */
  transactions: Transaction[];
  /** Whether older ones are still to be loaded. */
  hasMore: boolean;
  accounts: Account[];
  categories: Category[];
  /** The ids of the transactions chosen to act on together. */
  selected: ReadonlySet<string>;
  onSelect: (transactions: Transaction[], chosen: boolean) => void;
  onEdit: (transaction: Transaction) => void;
  /** Starts a category rule from one's description. */
  onMakeRule: (transaction: SingleTransaction) => void;
  onDelete: (transaction: Transaction) => void;
}

/** Transactions in a table, under a row for each day. */
export function TransactionTable({ transactions, hasMore, ...row }: TransactionTableProps) {
  const { t } = useTranslation();
  const days = groupByDay(transactions);

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-sunk/40">
      <table className="w-full table-fixed border-collapse text-[0.75rem]">
        <colgroup>
          <col className="w-10.5" />
          <col />
          <col className="w-68 max-lg:hidden" />
          <col className="w-52 max-md:w-32" />
          <col className="w-34 max-md:w-28" />
          <col className="w-12" />
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th scope="col">{t('transactions.selection.label')}</th>
            <th scope="col">{t('transactions.form.description')}</th>
            <th scope="col" className="max-lg:hidden">
              {t('transactions.form.account')}
            </th>
            <th scope="col">{t('transactions.form.category')}</th>
            <th scope="col">{t('transactions.filters.amount')}</th>
            <th scope="col">{t('transactions.list.actions')}</th>
          </tr>
        </thead>
        {days.map(({ day, items }, index) => (
          <tbody key={day} className="*:border-line *:border-t first-of-type:*:first:border-t-0">
            {/* The oldest day may go on in what is still to be loaded: no totals until it is. */}
            <DayRow
              day={day}
              items={items}
              whole={!hasMore || index < days.length - 1}
              selected={row.selected}
              onSelect={row.onSelect}
            />
            {items.map((transaction) => (
              <TransactionRow key={transaction.id} transaction={transaction} {...row} />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** Splits a newest-first list into runs of the same day. */
function groupByDay(transactions: Transaction[]) {
  const days: { day: string; items: Transaction[] }[] = [];
  for (const transaction of transactions) {
    const last = days.at(-1);
    if (last?.day === transaction.date) last.items.push(transaction);
    else days.push({ day: transaction.date, items: [transaction] });
  }
  return days;
}

interface DayRowProps extends Pick<TransactionTableProps, 'selected' | 'onSelect'> {
  day: string;
  items: Transaction[];
  /** Whether `items` are all there is on this day. */
  whole: boolean;
}

function DayRow({ day, items, whole, selected, onSelect }: DayRowProps) {
  const { t, i18n } = useTranslation();
  const name = formatHeadingDay(day, localToday(), i18n.language);
  const chosen = items.filter((item) => selected.has(item.id)).length;

  return (
    <tr className="bg-sunk text-[0.71875rem] text-muted">
      <td className="px-3.5">
        <Checkbox
          label={t('transactions.selection.select', { name })}
          checked={chosen === items.length || (chosen > 0 && 'mixed')}
          onChange={(checked) => onSelect(items, checked)}
        />
      </td>
      <th scope="rowgroup" colSpan={3} className="px-3.5 py-1.5 text-left font-normal">
        <span className="inline-block font-medium text-ink first-letter:uppercase">{name}</span>
        {whole && items.length > 1 && (
          <span className="ml-2">{t('transactions.summary.count', { count: items.length })}</span>
        )}
      </th>
      <td className="whitespace-nowrap px-3.5 text-right">
        {whole && netTotals(items).map((total) => formatMoney(total, i18n.language))}
      </td>
      <td />
    </tr>
  );
}

interface TransactionRowProps extends Omit<TransactionTableProps, 'transactions' | 'hasMore'> {
  transaction: Transaction;
}

function TransactionRow({
  transaction,
  accounts,
  categories,
  selected,
  onSelect,
  onEdit,
  onMakeRule,
  onDelete,
}: TransactionRowProps) {
  const { t, i18n } = useTranslation();
  const { kind } = transaction;
  const accountOf = (id: string) => accounts.find((account) => account.id === id);
  const account = accountOf(transaction.accountId);
  const other = transaction.otherAccountId ? accountOf(transaction.otherAccountId) : undefined;
  const money = Money.fromJSON(transaction.amount);
  // Money arriving gets a plus: income, or a transfer leg into this account. An opening
  // balance is what was already there.
  const arriving = kind !== 'opening_balance' && money.isPositive();
  const [source, destination] = arriving ? [other, account] : [account, other];
  const isBill = kind === 'transfer' && destination?.type === 'credit_card';
  const kindName = isBill ? t('transactions.list.billPayment') : t(`transactions.kinds.${kind}`);
  const category = categories.find((item) => item.id === transaction.categoryId);
  const name = transaction.description || category?.name || kindName;
  // "Loja - Parcela 3/10" is shown as "Loja", with the part beside it.
  const part = kind === 'expense' ? parseInstallment(transaction.description) : null;

  return (
    <tr className="h-11 transition-colors hover:bg-card has-checked:bg-ink/5">
      <td className="px-3.5">
        <Checkbox
          label={t('transactions.selection.select', { name })}
          checked={selected.has(transaction.id)}
          onChange={(checked) => onSelect([transaction], checked)}
        />
      </td>
      <td className="px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(transaction)}
            className="min-w-0 truncate rounded text-left font-medium underline-offset-3 hover:underline focus-visible:outline-2 focus-visible:outline-ink"
          >
            {part?.name ?? name}
          </button>
          {part && (
            <span className="shrink-0 rounded-full bg-sunk px-2 text-[0.65625rem] text-muted leading-[1.1875rem] max-md:hidden">
              {t('cards.part', { number: part.number, count: part.count })}
            </span>
          )}
          {kind === 'transfer' && (
            <span className="shrink-0 rounded-full bg-sunk px-2 text-[0.65625rem] text-muted leading-[1.1875rem] max-md:hidden">
              {t('transactions.list.notSpending')}
            </span>
          )}
        </div>
      </td>
      <td className="px-3.5 text-muted max-lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Origin transaction={transaction} />
          <span className="truncate">
            {kind === 'transfer'
              ? t('transactions.list.between', { from: source?.name, to: destination?.name })
              : account?.name}
          </span>
        </div>
      </td>
      <td className="px-3.5">
        {transaction.kind === 'income' || transaction.kind === 'expense' ? (
          <CategoryPicker
            transaction={transaction}
            name={name}
            category={category}
            categories={categories}
          />
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 text-muted">
            {kind === 'transfer' && <ArrowLeftRight aria-hidden className="size-3.5 shrink-0" />}
            <span className="truncate">{kindName}</span>
          </span>
        )}
      </td>
      <td
        className={`whitespace-nowrap px-3.5 text-right font-medium text-sm ${AMOUNT_COLORS[kind]}`}
      >
        {arriving && '+'}
        {formatMoney(money, i18n.language)}
      </td>
      <td className="px-2 text-right">
        <Popover
          label={t('transactions.list.actionsOf', { name })}
          aria-label={t('transactions.list.actionsOf', { name })}
          align="end"
          className="inline-grid size-6.5 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink aria-expanded:bg-line"
          trigger={<EllipsisVertical aria-hidden className="size-4" />}
        >
          {(close) => (
            <div className="w-76 p-1.5">
              {/* Closed first, so the dialog gives the focus back to the row. */}
              <button
                type="button"
                className={MENU_ITEM_CLASS}
                onClick={() => {
                  close();
                  onEdit(transaction);
                }}
              >
                <Pencil aria-hidden className="size-4 text-muted" />
                {t('common.edit')}
              </button>
              {transaction.kind !== 'transfer' &&
                transaction.kind !== 'opening_balance' &&
                transaction.description && (
                  <button
                    type="button"
                    className={MENU_ITEM_CLASS}
                    onClick={() => {
                      close();
                      onMakeRule(transaction);
                    }}
                  >
                    <WandSparkles aria-hidden className="size-4 text-muted" />
                    {t('transactions.list.makeRule')}
                  </button>
                )}
              <button
                type="button"
                className={`${MENU_ITEM_CLASS} text-loss`}
                onClick={() => {
                  close();
                  onDelete(transaction);
                }}
              >
                <Trash2 aria-hidden className="size-4" />
                {t('common.delete')}
              </button>
            </div>
          )}
        </Popover>
      </td>
    </tr>
  );
}

/** A small mark for where a transaction came from, spelled out when pointed at. */
function Origin({ transaction: { importedFrom } }: { transaction: Transaction }) {
  const { t } = useTranslation();
  const [Icon, text] =
    importedFrom === null
      ? [PencilLine, t('transactions.list.origins.manual')]
      : importedFrom.format === 'pluggy'
        ? [Plug, t('transactions.list.origins.pluggy', { name: importedFrom.fileName })]
        : [FileText, t('transactions.list.origins.file', { name: importedFrom.fileName })];

  return (
    <span title={text} className="shrink-0 text-faint">
      <Icon aria-hidden className="size-3.5" />
      <span className="sr-only">{text}</span>
    </span>
  );
}

interface CategoryPickerProps {
  transaction: SingleTransaction;
  /** What the row is called. */
  name: string;
  category: Category | undefined;
  categories: Category[];
}

/** A transaction's category, which opens the others to change it on the spot. */
function CategoryPicker({ transaction, name, category, categories }: CategoryPickerProps) {
  const { t, i18n } = useTranslation();
  const setCategory = useSetCategory();
  const choices = sortByName(
    categories.filter((item) => item.kind === transaction.kind && !item.archived),
    i18n.language,
  );

  return (
    <Popover
      label={t('transactions.list.chooseCategory', { name })}
      aria-label={
        category
          ? t('transactions.list.categoryOf', { name, category: category.name })
          : t('transactions.list.chooseCategory', { name })
      }
      className={`-mx-1.5 truncate rounded-md px-1.5 py-0.5 transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-ink aria-expanded:bg-line ${category ? '' : 'text-muted italic'}`}
      trigger={category?.name ?? t('transactions.list.categorize')}
    >
      {(close) => (
        <>
          <OptionList
            searchLabel={t('transactions.filters.searchCategory')}
            value={category?.id}
            disabled={setCategory.isPending}
            options={[
              ...choices.map((item) => ({ value: item.id, label: item.name })),
              ...(category
                ? [
                    {
                      value: '',
                      label: t('transactions.list.removeCategory'),
                      group: t('transactions.form.noCategory'),
                      clears: true,
                    },
                  ]
                : []),
            ]}
            onChoose={(categoryId) =>
              setCategory.mutate(
                { id: transaction.id, categoryId: categoryId || null },
                { onSuccess: close },
              )
            }
          />
          {setCategory.error && (
            <p role="alert" className="max-w-63 px-3 pb-3 text-loss text-xs">
              {errorMessage(setCategory.error, t)}
            </p>
          )}
        </>
      )}
    </Popover>
  );
}
