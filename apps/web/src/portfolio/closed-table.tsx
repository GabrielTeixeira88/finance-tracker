import {
  type Account,
  type Asset,
  type ClosedPosition,
  formatMoney,
  formatQuantity,
  Money,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { formatShortDay } from '../i18n/format-day.ts';
import { AssetBadge } from './asset-badge.tsx';
import { Return } from './positions-table.tsx';
import { CELL, HEAD_CELL, TableFrame, TwoLines, WIDE_ONLY } from './table-parts.tsx';

interface ClosedTableProps {
  positions: ClosedPosition[];
  assets: Asset[];
  accounts: Account[];
}

/** The positions that were sold or redeemed completely, the last one first. */
export function ClosedTable({ positions, assets, accounts }: ClosedTableProps) {
  const { t, i18n } = useTranslation();
  const number = `${HEAD_CELL} text-right`;
  const right = `${CELL} whitespace-nowrap text-right`;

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
          <th scope="col" className={number}>
            {t('portfolio.columns.openedOn')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.closedOn')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.cost')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.proceeds')}
          </th>
          <th scope="col" className={number}>
            {t('portfolio.columns.result')}
          </th>
        </tr>
      </thead>
      <tbody className="*:border-line *:border-t">
        {positions.map((position) => {
          const asset = assets.find(({ id }) => id === position.assetId);
          if (!asset) return null;
          const cost = Money.fromJSON(position.cost);
          return (
            <tr
              key={`${position.accountId} ${position.assetId} ${position.openedOn} ${position.closedOn}`}
              className="transition-colors hover:bg-card"
            >
              <th scope="row" className={`${CELL} text-left font-normal`}>
                <span className="flex items-center gap-2.75">
                  <AssetBadge asset={asset} />
                  <TwoLines
                    top={<span className="font-medium">{asset.code}</span>}
                    bottom={asset.name}
                  />
                </span>
              </th>
              <td className={`${CELL} ${WIDE_ONLY}`}>
                {accounts.find(({ id }) => id === position.accountId)?.name}
              </td>
              <td className={right}>{formatQuantity(position.quantity, i18n.language)}</td>
              <td className={right}>{formatShortDay(position.openedOn, i18n.language)}</td>
              <td className={right}>{formatShortDay(position.closedOn, i18n.language)}</td>
              <td className={right}>{formatMoney(cost, i18n.language)}</td>
              <td className={right}>
                {formatMoney(Money.fromJSON(position.proceeds), i18n.language)}
              </td>
              <td className={right}>
                <Return amount={Money.fromJSON(position.result)} cost={cost} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </TableFrame>
  );
}
