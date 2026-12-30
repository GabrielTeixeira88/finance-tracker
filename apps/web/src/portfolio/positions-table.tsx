import { type Asset, formatMoney, formatQuantity, Money } from '@finance-tracker/core';
import { ArrowDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatChange } from '../budget/amounts.ts';
import { RowMenu, type RowMenuItem } from '../components/row-menu.tsx';
import { formatShortDay } from '../i18n/format-day.ts';
import { formatPercent } from '../overview/format-percent.ts';
import { AssetBadge, CashBadge } from './asset-badge.tsx';
import { CLASS_COLORS } from './asset-classes.ts';
import type { CashRow, Grouping, PositionGroup, PositionRow } from './groups.ts';
import { CELL, gainColor, HEAD_CELL, TableFrame, TwoLines, WIDE_ONLY } from './table-parts.tsx';

interface PositionsTableProps {
  groups: PositionGroup[];
  grouping: Grouping;
  /** What every position and the cash are worth, which the weights are parts of. */
  total: Money;
  /** What can be done with a position, from the menu in its row. */
  menuOf: (row: PositionRow) => RowMenuItem[];
}

/** The open positions and the cash, under a row with the totals of each group. */
export function PositionsTable({ groups, grouping, total, menuOf }: PositionsTableProps) {
  const { t } = useTranslation();
  const number = `${HEAD_CELL} text-right`;
  const values = groups.flatMap(({ positions, cash }) => [
    ...positions.map(({ position }) => Money.fromJSON(position.value)),
    ...cash.map(({ balance }) => balance),
  ]);
  const largest = values.reduce((a, b) => (b.compare(a) > 0 ? b : a), Money.zero(total.currency));

  return (
    <TableFrame>
      <thead>
        <tr>
          <th scope="col" className={HEAD_CELL}>
            {t('portfolio.columns.position')}
          </th>
          <th scope="col" className={`${HEAD_CELL} ${WIDE_ONLY}`}>
            {t('portfolio.columns.account')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.quantity')}
          </th>
          <th scope="col" className={`${number} ${WIDE_ONLY}`}>
            {t('portfolio.columns.averagePrice')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.price')}
          </th>
          <th scope="col" className={number} aria-sort="descending">
            {t('portfolio.columns.value')}
            <ArrowDown aria-hidden className="ml-1 inline size-3" />
          </th>
          <th scope="col" className={`${number} ${WIDE_ONLY}`}>
            {t('portfolio.columns.weight')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.totalReturn')}
          </th>
          <th scope="col" className={`${HEAD_CELL} w-12`}>
            <span className="sr-only">{t('transactions.list.actions')}</span>
          </th>
        </tr>
      </thead>
      {groups.map((group) => (
        <tbody key={group.key} className="*:border-line *:border-t">
          {grouping !== 'none' && <GroupRow group={group} grouping={grouping} total={total} />}
          {group.positions.map((row) => (
            <PositionTableRow
              key={`${row.position.accountId} ${row.position.assetId}`}
              row={row}
              total={total}
              largest={largest}
              menu={menuOf(row)}
            />
          ))}
          {group.cash.map((row) => (
            <CashTableRow key={row.account.id} row={row} total={total} largest={largest} />
          ))}
        </tbody>
      ))}
    </TableFrame>
  );
}

interface GroupRowProps {
  group: PositionGroup;
  grouping: 'class' | 'account';
  total: Money;
}

function GroupRow({ group, grouping, total }: GroupRowProps) {
  const { t, i18n } = useTranslation();
  const { key, positions, cash, value } = group;
  const name =
    grouping === 'account'
      ? (positions[0]?.account ?? cash[0]?.account)?.name
      : key === 'cash'
        ? t('portfolio.cash')
        : t(`portfolio.classes.${key as Asset['class']}`);

  return (
    <tr className="bg-sunk text-[0.75rem]">
      <th scope="rowgroup" className="px-3.5 py-2 text-left font-normal">
        <span className="flex items-center gap-2">
          {grouping === 'class' && (
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: CLASS_COLORS[key as Asset['class'] | 'cash'] }}
            />
          )}
          <span className="font-semibold">{name}</span>{' '}
          <span className="text-muted">{positions.length + cash.length}</span>
        </span>
      </th>
      <td className={WIDE_ONLY} />
      <td />
      <td className={WIDE_ONLY} />
      <td />
      <td className="whitespace-nowrap px-3.5 text-right">{formatMoney(value, i18n.language)}</td>
      <td className={`px-3.5 text-right ${WIDE_ONLY}`}>
        <Weight part={value} total={total} />
      </td>
      <td className="whitespace-nowrap px-3.5 py-1.5 text-right">
        {positions.length > 0 && <Return amount={group.totalReturn} cost={group.cost} />}
      </td>
      <td />
    </tr>
  );
}

interface RowProps<T> {
  row: T;
  total: Money;
  /** The largest value listed, whose weight has the longest bar. */
  largest: Money;
}

interface PositionTableRowProps extends RowProps<PositionRow> {
  menu: RowMenuItem[];
}

function PositionTableRow({ row, total, largest, menu }: PositionTableRowProps) {
  const { t, i18n } = useTranslation();
  const { position, asset, account } = row;
  const money = (amount: Money) => formatMoney(amount, i18n.language);
  const value = Money.fromJSON(position.value);
  const income = Money.fromJSON(position.income);

  return (
    <tr className="transition-colors hover:bg-card">
      <th scope="row" className={`${CELL} text-left font-normal`}>
        <span className="flex items-center gap-2.75">
          <AssetBadge asset={asset} />
          <TwoLines top={<span className="font-medium">{asset.code}</span>} bottom={asset.name} />
        </span>
      </th>
      <td className={`${CELL} ${WIDE_ONLY}`}>{account?.name}</td>
      <td className={`${CELL} whitespace-nowrap text-right`}>
        <TwoLines
          top={formatQuantity(position.quantity, i18n.language)}
          bottom={
            asset.class === 'crypto'
              ? asset.code
              : // Only whether it is exactly one matters, and a quantity may have decimals.
                t(`portfolio.units.${asset.class}`, { count: position.quantity === '1' ? 1 : 2 })
          }
        />
      </td>
      <td className={`${CELL} whitespace-nowrap text-right ${WIDE_ONLY}`}>
        {money(Money.fromJSON(position.averagePrice))}
      </td>
      <td className={`${CELL} whitespace-nowrap text-right`}>
        <TwoLines
          top={money(Money.fromJSON(position.price))}
          bottom={formatShortDay(position.priceDate, i18n.language)}
        />
      </td>
      <td className={`${CELL} whitespace-nowrap text-right font-medium`}>{money(value)}</td>
      <td className={`${CELL} text-right ${WIDE_ONLY}`}>
        <Weight part={value} total={total} largest={largest} />
      </td>
      <td
        className={`${CELL} whitespace-nowrap text-right`}
        title={income.isZero() ? undefined : t('portfolio.ofIncome', { amount: money(income) })}
      >
        <Return
          amount={Money.fromJSON(position.totalReturn)}
          cost={Money.fromJSON(position.cost)}
        />
      </td>
      <td className="px-2 text-right">
        <RowMenu label={t('transactions.list.actionsOf', { name: asset.code })} items={menu} />
      </td>
    </tr>
  );
}

function CashTableRow({ row: { account, balance }, total, largest }: RowProps<CashRow>) {
  const { t, i18n } = useTranslation();
  return (
    <tr className="transition-colors hover:bg-card">
      <th scope="row" className={`${CELL} text-left font-normal`}>
        <span className="flex items-center gap-2.75">
          <CashBadge />
          <TwoLines
            top={<span className="font-medium">{t('portfolio.cash')}</span>}
            bottom={account.name}
          />
        </span>
      </th>
      <td className={`${CELL} ${WIDE_ONLY}`}>{account.name}</td>
      <td className={`${CELL} text-right text-muted`}>–</td>
      <td className={`${CELL} text-right text-muted ${WIDE_ONLY}`}>–</td>
      <td className={`${CELL} text-right text-muted`}>–</td>
      <td
        className={`${CELL} whitespace-nowrap text-right font-medium ${balance.isNegative() ? 'text-loss' : ''}`}
      >
        {formatMoney(balance, i18n.language)}
      </td>
      <td className={`${CELL} text-right ${WIDE_ONLY}`}>
        <Weight part={balance} total={total} largest={largest} />
      </td>
      <td className={`${CELL} text-right text-muted`}>–</td>
      <td />
    </tr>
  );
}

/**
 * A part of everything invested, with a bar when there is a `largest` to compare it with. Nothing
 * when debts leave no whole to be part of.
 */
function Weight({ part, total, largest }: { part: Money; total: Money; largest?: Money }) {
  const { i18n } = useTranslation();
  if (!total.isPositive() || part.isNegative()) return <span className="text-muted">–</span>;
  const share = formatPercent(part.micros, total.micros, i18n.language);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {largest?.isPositive() && (
        <span aria-hidden className="h-1 w-13 overflow-hidden rounded-full bg-line">
          <span
            className="block h-full rounded-full bg-spend"
            // Hundredths of a percent, only to draw the bar.
            style={{ width: `${Number((part.micros * 10_000n) / largest.micros) / 100}%` }}
          />
        </span>
      )}
      {share}
    </span>
  );
}

/** What was gained, over what that is of the cost. */
export function Return({ amount, cost }: { amount: Money; cost: Money }) {
  const { i18n } = useTranslation();
  return (
    <span className={`flex flex-col leading-[1.35] ${gainColor(amount.micros)}`}>
      <span>{formatChange(amount, i18n.language)}</span>
      {cost.isPositive() && (
        <span className="text-xs">
          {formatPercent(amount.micros, cost.micros, i18n.language, { signed: true })}
        </span>
      )}
    </span>
  );
}
