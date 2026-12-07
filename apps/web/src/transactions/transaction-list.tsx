import {
  type Account,
  type Category,
  formatMoney,
  Money,
  type Transaction,
  type TransactionKind,
} from '@finance-tracker/core';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDay } from '../i18n/format-day.ts';

const AMOUNT_COLORS: Record<TransactionKind, string> = {
  income: 'text-emerald-700 dark:text-emerald-400',
  expense: '',
  opening_balance: 'text-zinc-600 dark:text-zinc-400',
};

interface TransactionListProps {
  /** Newest first, as the API lists them. */
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  onEdit: (transaction: Transaction) => void;
}

/** Transactions under a heading for each day. Choosing one opens it for editing. */
export function TransactionList({
  transactions,
  accounts,
  categories,
  onEdit,
}: TransactionListProps) {
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  return (
    <div className="flex flex-col gap-6">
      {groupByDay(transactions).map(({ day, items }) => (
        <DaySection key={day} day={day}>
          {items.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              accountName={accountNames.get(transaction.accountId)}
              categoryName={
                transaction.categoryId ? categoryNames.get(transaction.categoryId) : undefined
              }
              onEdit={() => onEdit(transaction)}
            />
          ))}
        </DaySection>
      ))}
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

function DaySection({ day, children }: { day: string; children: ReactNode }) {
  const { i18n } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 font-medium text-sm text-zinc-600 dark:text-zinc-400">
        {formatDay(day, i18n.language)}
      </h2>
      <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {children}
      </ul>
    </section>
  );
}

interface TransactionRowProps {
  transaction: Transaction;
  accountName: string | undefined;
  categoryName: string | undefined;
  onEdit: () => void;
}

function TransactionRow({ transaction, accountName, categoryName, onEdit }: TransactionRowProps) {
  const { t, i18n } = useTranslation();
  const kindName = t(`transactions.kinds.${transaction.kind}`);
  // What kind of money this is: its category, or "Saldo inicial" for an opening balance.
  const label = transaction.kind === 'opening_balance' ? kindName : categoryName;
  const title = transaction.description || label || kindName;
  const detail = [transaction.description ? label : undefined, accountName]
    .filter(Boolean)
    .join(' · ');
  const amount = formatMoney(Money.fromJSON(transaction.amount), i18n.language);

  return (
    <li>
      {/* A button holds only inline content, so the lines are block spans, not paragraphs. */}
      <button
        type="button"
        onClick={onEdit}
        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-accent-600 focus-visible:-outline-offset-2 dark:hover:bg-zinc-900"
      >
        <span className="min-w-0">
          <span className="block truncate font-medium text-sm">{title}</span>
          {detail && (
            <span className="block truncate text-sm text-zinc-600 dark:text-zinc-400">
              {detail}
            </span>
          )}
        </span>
        <span
          className={`shrink-0 font-medium text-sm tabular-nums ${AMOUNT_COLORS[transaction.kind]}`}
        >
          {transaction.kind === 'income' ? `+${amount}` : amount}
        </span>
      </button>
    </li>
  );
}
