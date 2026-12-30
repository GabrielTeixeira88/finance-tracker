import {
  type Account,
  type Activity,
  type ActivityType,
  type Asset,
  foldText,
  formatMoney,
  formatQuantity,
  isTrade,
  Money,
  parseQuantity,
  unitPrice,
} from '@finance-tracker/core';
import { ArrowDown, ArrowLeftRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { Button } from '../components/button.tsx';
import { ConfirmDelete } from '../components/confirm-delete.tsx';
import { Dialog } from '../components/dialog.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { RowMenu } from '../components/row-menu.tsx';
import { formatShortDay } from '../i18n/format-day.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { TransactionTabs } from '../transactions/transaction-tabs.tsx';
import { AssetBadge, CashBadge } from './asset-badge.tsx';
import { usePortfolioPanels } from './portfolio-panels.tsx';
import { useActivities, useAssets, useDeleteActivity } from './queries.ts';
import { CELL, HEAD_CELL, TableFrame, TwoLines } from './table-parts.tsx';

/** How many rows show at a time. */
const PAGE_SIZE = 50;

const TYPE_COLORS: Record<ActivityType, string> = {
  opening: 'var(--color-series-6)',
  buy: 'var(--color-series-2)',
  sell: 'var(--color-series-3)',
  dividend: 'var(--color-series-1)',
  jcp: 'var(--color-series-1)',
  income: 'var(--color-series-1)',
  fee: 'var(--color-series-7)',
};

/** What an activity is called: people apply to a CDB and redeem it, but buy and sell shares. */
function typeKey(type: ActivityType, asset: Asset | undefined) {
  const byApplying = asset?.class === 'fixed_income' || asset?.class === 'pension';
  if (byApplying && type === 'buy') return 'portfolio.types.apply';
  if (byApplying && type === 'sell') return 'portfolio.types.redeem';
  return `portfolio.types.${type}` as const;
}

/** Movimentações · Investimentos: everything done with the investments, newest first. */
export function ActivitiesPage() {
  const { t } = useTranslation();
  const activities = useActivities();
  const assets = useAssets();
  const accounts = useAccounts();
  const { panels, onAdd, onEdit } = usePortfolioPanels();
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const failed = [activities, assets, accounts].find((query) => query.isError && !query.data);
  const hasAccount = accounts.data?.some(
    ({ type, archived }) => type === 'investment' && !archived,
  );

  return (
    <>
      <TopBar
        title={t('transactions.title')}
        tabs={<TransactionTabs />}
        actions={
          hasAccount && (
            <Button variant="primary" onClick={() => onAdd()}>
              <Plus aria-hidden className="size-4" />
              {t('portfolio.add')}
            </Button>
          )
        }
      />
      <div className="px-4 pt-2 pb-12 md:px-7">
        {failed ? (
          <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
        ) : !activities.data || !assets.data || !accounts.data ? (
          <p className="text-muted text-sm">{t('common.loading')}</p>
        ) : activities.data.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title={t('portfolio.activities.empty.title')}
            description={t('portfolio.activities.empty.description')}
          />
        ) : (
          <ActivityList
            activities={activities.data}
            assets={assets.data}
            accounts={accounts.data}
            onEdit={onEdit}
            onDelete={setDeleting}
          />
        )}
      </div>
      {panels}
      <DeleteDialog activity={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

interface ActivityListProps {
  activities: Activity[];
  assets: Asset[];
  accounts: Account[];
  onEdit: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
}

function ActivityList({ activities, assets, accounts, onEdit, onDelete }: ActivityListProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const rows = activities.map((activity) => {
    const asset = assets.find(({ id }) => id === activity.assetId);
    const account = accounts.find(({ id }) => id === activity.accountId);
    return { activity, asset, account, type: t(typeKey(activity.type, asset)) };
  });
  const wanted = foldText(search.trim());
  const found = rows.filter(({ asset, account, type }) =>
    foldText([asset?.code, asset?.name, account?.name, type].join(' ')).includes(wanted),
  );
  const number = `${HEAD_CELL} text-right`;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex h-7 w-60 items-center gap-2 rounded-lg bg-sunk px-2.5 text-[0.75rem] text-muted focus-within:outline-2 focus-within:outline-ink">
          <Search aria-hidden className="size-3.5 shrink-0" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t('portfolio.activities.search')}
            placeholder={t('portfolio.activities.search')}
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
          />
        </label>
        <span className="text-muted text-sm">
          {t('portfolio.activities.count', { count: found.length })}
        </span>
      </div>
      {found.length === 0 ? (
        <p className="rounded-lg border border-line bg-card px-4.5 py-4 text-muted text-sm">
          {t('portfolio.activities.noneFound')}
        </p>
      ) : (
        <TableFrame>
          <thead>
            <tr>
              <th scope="col" className={HEAD_CELL}>
                {t('portfolio.form.asset')}
              </th>
              <th scope="col" className={HEAD_CELL} aria-sort="descending">
                {t('transactions.form.date')}
                <ArrowDown aria-hidden className="ml-1 inline size-3" />
              </th>
              <th scope="col" className={HEAD_CELL}>
                {t('portfolio.form.type')}
              </th>
              <th scope="col" className={number}>
                {t('portfolio.form.quantity')}
              </th>
              <th scope="col" className={number}>
                {t('portfolio.activities.price')}
              </th>
              <th scope="col" className={number}>
                {t('portfolio.total')}
              </th>
              <th scope="col" className={HEAD_CELL}>
                {t('transactions.form.account')}
              </th>
              <th scope="col" className={`${HEAD_CELL} w-12`}>
                <span className="sr-only">{t('transactions.list.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody className="*:border-line *:border-t">
            {found.slice(0, shown).map((row) => (
              <ActivityRow key={row.activity.id} {...row} onEdit={onEdit} onDelete={onDelete} />
            ))}
          </tbody>
        </TableFrame>
      )}
      {found.length > shown && (
        <div className="mt-3 flex justify-center">
          <Button onClick={() => setShown(shown + PAGE_SIZE)}>{t('transactions.loadMore')}</Button>
        </div>
      )}
    </>
  );
}

interface ActivityRowProps extends Pick<ActivityListProps, 'onEdit' | 'onDelete'> {
  activity: Activity;
  asset: Asset | undefined;
  account: Account | undefined;
  /** The type's name. */
  type: string;
}

function ActivityRow({ activity, asset, account, type, onEdit, onDelete }: ActivityRowProps) {
  const { t, i18n } = useTranslation();
  const money = (amount: Money) => formatMoney(amount, i18n.language);
  const amount = Money.fromJSON(activity.amount);
  const fees = Money.fromJSON(activity.fees);
  const units = activity.quantity === null ? null : parseQuantity(activity.quantity);
  // What was paid or received, with what the broker charged.
  const total = activity.type === 'sell' ? amount.minus(fees) : amount.plus(fees);
  const name = asset?.code ?? type;

  return (
    <tr className="transition-colors hover:bg-card">
      <th scope="row" className={`${CELL} text-left font-normal`}>
        <span className="flex items-center gap-2.75">
          {asset ? <AssetBadge asset={asset} /> : <CashBadge />}
          <TwoLines
            top={
              <button
                type="button"
                onClick={() => onEdit(activity)}
                className="rounded font-medium underline-offset-3 hover:underline focus-visible:outline-2 focus-visible:outline-ink"
              >
                {name}
              </button>
            }
            bottom={asset?.name ?? t('portfolio.cash')}
          />
        </span>
      </th>
      <td className={`${CELL} whitespace-nowrap`}>
        {formatShortDay(activity.date, i18n.language)}
      </td>
      <td className={CELL}>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            aria-hidden
            className="size-2 rounded-full"
            style={{ background: TYPE_COLORS[activity.type] }}
          />
          {type}
        </span>
      </td>
      <td className={`${CELL} whitespace-nowrap text-right`}>
        {activity.quantity === null ? '–' : formatQuantity(activity.quantity, i18n.language)}
      </td>
      <td className={`${CELL} whitespace-nowrap text-right`}>
        {isTrade(activity.type) && units ? money(unitPrice(amount, units)) : '–'}
      </td>
      <td
        className={`${CELL} whitespace-nowrap text-right font-medium ${activity.type === 'fee' ? 'text-loss' : ''}`}
        title={
          fees.isZero() ? undefined : t('portfolio.activities.withFees', { amount: money(fees) })
        }
      >
        {money(activity.type === 'fee' ? total.negate() : total)}
      </td>
      <td className={CELL}>{account?.name}</td>
      <td className="px-2 text-right">
        <RowMenu
          label={t('transactions.list.actionsOf', { name })}
          items={[
            { icon: Pencil, label: t('common.edit'), onPress: () => onEdit(activity) },
            {
              icon: Trash2,
              label: t('common.delete'),
              onPress: () => onDelete(activity),
              danger: true,
            },
          ]}
        />
      </td>
    </tr>
  );
}

interface DeleteDialogProps {
  /** What to delete, or null while there is nothing to ask. */
  activity: Activity | null;
  onClose: () => void;
}

function DeleteDialog({ activity, onClose }: DeleteDialogProps) {
  const { t } = useTranslation();
  const remove = useDeleteActivity();
  const close = () => {
    remove.reset();
    onClose();
  };
  return (
    <Dialog open={activity !== null} onClose={close} title={t('portfolio.activities.deleteTitle')}>
      {activity && (
        <ConfirmDelete
          question={t('portfolio.form.deleteConfirm')}
          error={remove.error}
          pending={remove.isPending}
          onCancel={close}
          onConfirm={() => remove.mutate(activity.id, { onSuccess: close })}
        />
      )}
    </Dialog>
  );
}
