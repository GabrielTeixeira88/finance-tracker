import {
  type Account,
  type BillPaymentMethod,
  type Category,
  type FixedBill,
  type FixedBillInMonth,
  formatMoney,
  Money,
} from '@finance-tracker/core';
import {
  Barcode,
  CircleCheck,
  CreditCard,
  Landmark,
  type LucideIcon,
  Plus,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { IconBadge } from '../components/icon-badge.tsx';
import { CARD_CLASS, Section } from '../components/section.tsx';
import { SidePanel } from '../components/side-panel.tsx';
import { formatDayAndMonth, formatMonthName } from '../i18n/format-day.ts';
import { FixedBillForm } from './fixed-bill-form.tsx';

const METHOD_ICONS: Record<BillPaymentMethod, LucideIcon> = {
  boleto: Barcode,
  direct_debit: Landmark,
  pix: Zap,
  card: CreditCard,
};

interface FixedBillsSectionProps {
  /** As they stand in the month on screen. */
  bills: FixedBillInMonth[];
  /** All of them, archived ones included. */
  accounts: Account[];
  categories: Category[];
}

/** What a bill costs in the month: what was paid, or else what is expected. Positive. */
const costOf = ({ amount, payment }: FixedBillInMonth) =>
  payment ? Money.fromJSON(payment.amount).abs() : Money.fromJSON(amount);

/** The bills expected every month or year, and which of them the month already paid. */
export function FixedBillsSection({ bills, accounts, categories }: FixedBillsSectionProps) {
  const { t, i18n } = useTranslation();
  /** What the panel edits: a bill, a new one, or nothing while it is closed. */
  const [editing, setEditing] = useState<FixedBill | 'new' | null>(null);
  const close = () => setEditing(null);
  const due = bills.filter((bill) => bill.dueDate !== null);
  const total = Money.sum(due.map(costOf), 'BRL');

  return (
    <Section
      title={t('fixedBills.title')}
      action={
        <div className="flex items-center gap-3">
          {due.length > 0 && (
            <span className="text-muted text-xs">
              {t('fixedBills.total', { amount: formatMoney(total, i18n.language) })}
            </span>
          )}
          {/* Every bill has an account, so there is nothing to add without one. */}
          {accounts.some((account) => !account.archived) && (
            <Button variant="ghost" onClick={() => setEditing('new')}>
              <Plus aria-hidden className="size-3.5" />
              {t('fixedBills.new')}
            </Button>
          )}
        </div>
      }
    >
      <ul className={`${CARD_CLASS} divide-y divide-line overflow-hidden`}>
        {bills.map((bill) => (
          <li key={bill.id}>
            <BillRow bill={bill} onEdit={() => setEditing(bill)} />
          </li>
        ))}
        {bills.length === 0 && (
          <li className="px-4.5 py-4 text-muted text-sm">{t('fixedBills.none')}</li>
        )}
      </ul>
      <SidePanel
        open={editing !== null}
        onClose={close}
        title={
          editing === 'new' || editing === null
            ? t('fixedBills.form.newTitle')
            : t('fixedBills.form.editTitle')
        }
      >
        <FixedBillForm
          bill={editing === 'new' || editing === null ? undefined : editing}
          accounts={accounts}
          categories={categories}
          onDone={close}
        />
      </SidePanel>
    </Section>
  );
}

function BillRow({ bill, onEdit }: { bill: FixedBillInMonth; onEdit: () => void }) {
  const { t, i18n } = useTranslation();
  const { description, day, yearlyMonth, paymentMethod, dueDate, payment } = bill;
  const shortDay = (date: string) => formatDayAndMonth(date, i18n.language);
  const repeats =
    yearlyMonth === null
      ? t('fixedBills.everyMonth', { day })
      : t('fixedBills.everyYear', {
          day,
          month: formatMonthName(`2000-${String(yearlyMonth).padStart(2, '0')}`, i18n.language),
        });

  return (
    <button
      type="button"
      onClick={onEdit}
      className={`flex w-full items-center gap-3 px-4.5 py-2.5 text-left transition-colors hover:bg-line/40 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ink ${dueDate ? '' : 'text-muted'}`}
    >
      <IconBadge icon={METHOD_ICONS[paymentMethod]} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-sm">{description}</span>
        <span className="block text-muted text-xs">
          {t(`fixedBills.methods.${paymentMethod}`)} · {repeats}
        </span>
      </span>
      {dueDate && (
        <span className="flex items-center gap-1.5 whitespace-nowrap text-muted text-xs">
          {payment ? (
            <>
              <CircleCheck aria-hidden className="size-3.5 text-gain" />
              {t('fixedBills.paid', { day: shortDay(payment.date) })}
            </>
          ) : (
            t('fixedBills.expected', { day: shortDay(dueDate) })
          )}
        </span>
      )}
      <span className="min-w-26 whitespace-nowrap text-right font-medium text-sm">
        {formatMoney(costOf(bill), i18n.language)}
      </span>
    </button>
  );
}
