import {
  type Account,
  type CardBill,
  type CardBillStatus,
  type CardStatement,
  type Category,
  formatMoney,
  Money,
  type MoneyJSON,
  parseInstallment,
  type Transaction,
} from '@finance-tracker/core';
import { ArrowLeftRight, CreditCard, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { AccountForm } from '../accounts/account-form.tsx';
import { useAccounts } from '../accounts/queries.ts';
import { useCategories } from '../categories/queries.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { MonthStepper } from '../components/month-stepper.tsx';
import { PillOptions } from '../components/pill-options.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { formatDayAndMonth, localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { useTransactions } from '../transactions/queries.ts';
import { SelectionBar } from '../transactions/selection-bar.tsx';
import { type RowHandlers, useTransactionPanels } from '../transactions/transaction-panels.tsx';
import { TransactionTable } from '../transactions/transaction-table.tsx';
import { useSelection } from '../transactions/use-selection.ts';
import { billMonthName } from './bill-name.ts';
import { ExpectedParts } from './expected-parts.tsx';
import { useCardStatements } from './queries.ts';

/** More purchases than most bills have. */
const PAGE_SIZE = 200;

/** Fatura do cartão: what a card charged from one closing day to the next. */
export function BillPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const accounts = useAccounts();
  const categories = useCategories();
  const statements = useCardStatements(localToday());
  const { panels, onAdd, ...handlers } = useTransactionPanels();
  const [editing, setEditing] = useState<Account | null>(null);

  const failed = [accounts, categories, statements].find((query) => query.isError);
  const cards = sortByName(
    (accounts.data ?? []).filter(({ type, archived }) => type === 'credit_card' && !archived),
    i18n.language,
  );
  // The one in the address, or else the first whose bills are known.
  const card =
    cards.find(({ id }) => id === params.get('card')) ??
    cards.find((account) => account.card) ??
    cards[0];
  const statement = statements.data?.find(({ accountId }) => accountId === card?.id);
  const bill =
    statement?.bills.find(({ month }) => month === params.get('month')) ??
    statement?.bills.find(({ month }) => month === statement.openMonth);

  return (
    <>
      <TopBar
        title={t('cards.title')}
        back={{ to: '/transactions', label: t('cards.back') }}
        actions={
          <Button variant="primary" onClick={() => onAdd()}>
            <Plus aria-hidden className="size-4" />
            {t('transactions.new')}
          </Button>
        }
      />
      <div className="px-4 pt-1.5 pb-12 md:px-7">
        {failed ? (
          <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
        ) : !(accounts.data && categories.data && statements.data) ? (
          <p className="text-muted text-sm">{t('common.loading')}</p>
        ) : !card ? (
          <EmptyState
            icon={CreditCard}
            title={t('cards.none.title')}
            description={t('cards.none.description')}
          >
            <Link to="/settings/accounts" className={buttonClass('primary')}>
              {t('cards.none.action')}
            </Link>
          </EmptyState>
        ) : (
          <>
            {cards.length > 1 && (
              <div className="mb-3">
                <PillOptions
                  label={t('cards.choose')}
                  hideLabel
                  options={cards.map(({ id, name }) => ({ value: id, label: name }))}
                  value={card.id}
                  onChange={(id) => setParams({ card: id }, { replace: true })}
                />
              </div>
            )}
            {statement && bill ? (
              <Bill
                card={card}
                statement={statement}
                bill={bill}
                accounts={accounts.data}
                categories={categories.data}
                handlers={handlers}
                onMonth={(month) => setParams({ card: card.id, month }, { replace: true })}
                onEditCard={() => setEditing(card)}
                onPay={() =>
                  onAdd({
                    fromAccountId: card.card?.payFromAccountId ?? null,
                    toAccountId: card.id,
                    amount: bill.unpaid,
                    description: t('cards.paymentDescription'),
                  })
                }
              />
            ) : (
              <EmptyState
                icon={CreditCard}
                title={t('cards.noDays.title', { name: card.name })}
                description={t('cards.noDays.description')}
              >
                <Button variant="primary" onClick={() => setEditing(card)}>
                  {t('cards.noDays.action')}
                </Button>
              </EmptyState>
            )}
          </>
        )}
      </div>
      {panels}
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={t('accounts.form.editTitle')}
      >
        {editing && <AccountForm account={editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

const STATUS_CLASSES: Record<CardBillStatus, string> = {
  future: 'bg-sunk text-muted',
  open: 'bg-warn-soft text-warn',
  closed: 'bg-warn-soft text-warn',
  overdue: 'bg-loss/10 text-loss',
  paid: 'bg-gain/10 text-gain',
};

interface BillProps {
  card: Account;
  statement: CardStatement;
  bill: CardBill;
  /** Archived ones included, which old transactions may use. */
  accounts: Account[];
  categories: Category[];
  handlers: RowHandlers;
  onMonth: (month: string) => void;
  onEditCard: () => void;
  onPay: () => void;
}

function Bill({
  card,
  statement,
  bill,
  accounts,
  categories,
  handlers,
  onMonth,
  onEditCard,
  onPay,
}: BillProps) {
  const { t, i18n } = useTranslation();
  const format = (amount: MoneyJSON) => formatMoney(Money.fromJSON(amount), i18n.language);
  const day = (date: string) => formatDayAndMonth(date, i18n.language);
  const index = statement.bills.indexOf(bill);
  const [previous, next] = [statement.bills[index - 1], statement.bills[index + 1]];
  const payer = accounts.find(({ id }) => id === card.card?.payFromAccountId);
  const canPay = bill.status !== 'future' && Money.fromJSON(bill.unpaid).isPositive();
  const partlyPaid = canPay && bill.unpaid.amount !== bill.total.amount;
  const limit = card.card?.limit;

  return (
    <>
      <section aria-label={t('cards.title')} className={`${CARD_CLASS} mb-3 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MonthStepper
              month={bill.month}
              title={t('cards.billOf', { month: billMonthName(bill.month, i18n.language) })}
              labels={{ previous: t('cards.previous'), next: t('cards.next') }}
              onPrevious={previous && (() => onMonth(previous.month))}
              onNext={next && (() => onMonth(next.month))}
            />
            <span
              className={`rounded-full px-2 text-[0.6875rem] leading-5 ${STATUS_CLASSES[bill.status]}`}
            >
              {t(`cards.status.${bill.status}`)}
            </span>
          </div>
          <div className="flex gap-1.5">
            <Button variant="ghost" onClick={onEditCard}>
              <Pencil aria-hidden className="size-3.5" />
              {t('cards.edit')}
            </Button>
            {canPay && (
              <Button onClick={onPay}>
                <ArrowLeftRight aria-hidden className="size-3.5" />
                {t('cards.pay')}
              </Button>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="font-semibold text-[1.625rem] leading-tight tracking-tight">
              {format(bill.status === 'future' ? sumOf(bill.total, bill.expected) : bill.total)}
            </p>
            <p className="mt-0.5 text-muted text-sm">
              {t('cards.days', {
                name: card.name,
                from: day(bill.from),
                to: day(bill.to),
                closing: day(bill.closingDate),
                due: day(bill.dueDate),
              })}
            </p>
            {limit && statement.available && (
              <p className="mt-0.5 text-muted text-xs">
                {t('cards.available', {
                  available: format(statement.available),
                  limit: format(limit),
                })}
                {payer && ` · ${t('cards.paidFrom', { name: payer.name })}`}
              </p>
            )}
          </div>
          <p className="text-muted text-sm">
            {bill.paidOn
              ? t('cards.paidOn', { day: day(bill.paidOn) })
              : bill.status === 'future'
                ? t('cards.onlyInstallments')
                : partlyPaid
                  ? t('cards.left', { amount: format(bill.unpaid) })
                  : bill.status === 'open' &&
                    t('cards.bestDay', { day: Number(bill.closingDate.slice(8)) })}
          </p>
        </div>
      </section>
      <BillTransactions
        key={card.id}
        card={card}
        statement={statement}
        bill={bill}
        accounts={accounts}
        categories={categories}
        handlers={handlers}
      />
    </>
  );
}

const sumOf = (one: MoneyJSON, other: MoneyJSON) =>
  Money.fromJSON(one).plus(Money.fromJSON(other)).toJSON();

type BillTransactionsProps = Omit<BillProps, 'onMonth' | 'onEditCard' | 'onPay'>;

/** What a bill is made of: its purchases and refunds, and the installments still expected. */
function BillTransactions({
  card,
  statement,
  bill,
  accounts,
  categories,
  handlers,
}: BillTransactionsProps) {
  const { t, i18n } = useTranslation();
  const transactions = useTransactions({
    accountId: card.id,
    from: bill.from,
    to: bill.to,
    limit: PAGE_SIZE,
  });
  const { chosen, select, clear } = useSelection(`${card.id} ${bill.month}`);
  if (transactions.isError && !transactions.data) {
    return <LoadError error={transactions.error} onRetry={() => void transactions.refetch()} />;
  }
  if (!transactions.data) return <p className="text-muted text-sm">{t('common.loading')}</p>;

  // Payments and an opening balance are not part of what the card charged.
  const items = transactions.data.pages
    .flatMap((page) => page.items)
    .filter(({ kind }) => kind === 'expense' || kind === 'income');
  const selected = items.filter(({ id }) => chosen.has(id));
  const expected = statement.installments.flatMap((purchase) =>
    purchase.remaining
      .filter(({ month, posted }) => month === bill.month && !posted)
      .map((part) => ({ purchase, part })),
  );
  const stale = transactions.isPlaceholderData;
  const total = (some: Transaction[]) =>
    Money.sum(
      some.map(({ amount }) => Money.fromJSON(amount)),
      card.currency,
    ).abs();
  const parts = items.filter(
    ({ kind, description }) => kind === 'expense' && parseInstallment(description),
  );
  const refunds = items.filter(({ kind }) => kind === 'income');
  // The parts and refunds are added up from the list, so they wait until all of it is here.
  const whole = !transactions.hasNextPage;

  return (
    <div aria-busy={stale} className={stale ? 'opacity-60 transition-opacity' : ''}>
      <p className="mx-0.5 mb-2.5 flex flex-wrap gap-x-4 text-muted text-sm">
        <span className="font-medium text-ink">
          {items.length === 0 && expected.length > 0
            ? t('cards.partsCount', { count: expected.length })
            : t('transactions.summary.count', { count: items.length })}
          {!whole && '+'}
        </span>
        {whole && parts.length > 0 && (
          <span>
            {t('cards.installments')}{' '}
            <b className="font-medium text-ink">{formatMoney(total(parts), i18n.language)}</b>
          </span>
        )}
        {whole && refunds.length > 0 && (
          <span>
            {t('cards.refunds')}{' '}
            <b className="font-medium text-gain">{formatMoney(total(refunds), i18n.language)}</b>
          </span>
        )}
        {expected.length > 0 && bill.status !== 'future' && (
          <span>
            {t('cards.expected')}{' '}
            <b className="font-medium text-ink">
              {formatMoney(Money.fromJSON(bill.expected), i18n.language)}
            </b>
          </span>
        )}
      </p>
      {expected.length > 0 && <ExpectedParts parts={expected} categories={categories} />}
      {items.length > 0 ? (
        <TransactionTable
          transactions={items}
          hasMore={!whole}
          accounts={accounts}
          categories={categories}
          selected={chosen}
          onSelect={select}
          onEdit={handlers.onEdit}
          onMakeRule={handlers.onMakeRule}
          onDelete={(transaction) => handlers.onDelete([transaction])}
        />
      ) : (
        expected.length === 0 && (
          <p className={`${CARD_CLASS} p-4 text-muted text-sm`}>{t('cards.empty')}</p>
        )
      )}
      {!whole && (
        <div className="mt-6 flex justify-center">
          <Button
            onClick={() => void transactions.fetchNextPage()}
            disabled={transactions.isFetchingNextPage}
          >
            {transactions.isFetchingNextPage ? t('common.loading') : t('transactions.loadMore')}
          </Button>
        </div>
      )}
      {selected.length > 0 && (
        <SelectionBar
          selected={selected}
          categories={categories}
          onDelete={() => handlers.onDelete(selected)}
          onClear={clear}
        />
      )}
    </div>
  );
}
