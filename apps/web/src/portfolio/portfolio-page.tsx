import {
  type Account,
  type ActivityType,
  type Asset,
  type Currency,
  formatMoney,
  Money,
  type Portfolio,
} from '@finance-tracker/core';
import { Banknote, Briefcase, Minus, Plus, Search, Tag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { formatChange } from '../budget/amounts.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PillOptions } from '../components/pill-options.tsx';
import type { RowMenuItem } from '../components/row-menu.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { ClosedTable } from './closed-table.tsx';
import { GROUPINGS, type Grouping, groupPositions, type PositionRow } from './groups.ts';
import { usePortfolioPanels } from './portfolio-panels.tsx';
import { PositionsTable } from './positions-table.tsx';
import { useAssets, usePortfolio } from './queries.ts';
import { gainColor } from './table-parts.tsx';

/** The app works in one currency for now. */
const CURRENCY: Currency = 'BRL';

const VIEWS = ['open', 'closed'] as const;
type View = (typeof VIEWS)[number];

/** Carteira: what is invested today, and what was already sold. */
export function PortfolioPage() {
  const { t } = useTranslation();
  const portfolio = usePortfolio(localToday());
  const assets = useAssets();
  const accounts = useAccounts();
  const { panels, onAdd, onPrice } = usePortfolioPanels();
  const failed = [portfolio, assets, accounts].find((query) => query.isError && !query.data);
  const hasAccount = accounts.data?.some(
    ({ type, archived }) => type === 'investment' && !archived,
  );

  return (
    <>
      <TopBar
        title={t('portfolio.title')}
        actions={
          hasAccount && (
            <Button variant="primary" onClick={() => onAdd()}>
              <Plus aria-hidden className="size-4" />
              {t('portfolio.add')}
            </Button>
          )
        }
      />
      <div className="px-4 pt-2 pb-10 md:px-7">
        {failed ? (
          <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
        ) : !portfolio.data || !assets.data || !accounts.data ? (
          <p className="text-muted text-sm">{t('common.loading')}</p>
        ) : portfolio.data.positions.length + portfolio.data.closed.length === 0 && !hasAccount ? (
          <EmptyState
            icon={Briefcase}
            title={t('portfolio.noAccount.title')}
            description={t('portfolio.noAccount.description')}
          >
            <Link to="/settings/accounts" className={buttonClass('primary')}>
              {t('portfolio.noAccount.action')}
            </Link>
          </EmptyState>
        ) : (
          <Positions
            portfolio={portfolio.data}
            assets={assets.data}
            accounts={accounts.data}
            menuOf={({ position, asset }) => {
              const add = (type: ActivityType) => () =>
                onAdd({ type, assetId: asset.id, accountId: position.accountId });
              return [
                {
                  icon: Tag,
                  label: t('portfolio.menu.price'),
                  onPress: () => onPrice(asset, position),
                },
                { icon: Plus, label: t('portfolio.menu.buy'), onPress: add('buy') },
                { icon: Minus, label: t('portfolio.menu.sell'), onPress: add('sell') },
                {
                  icon: Banknote,
                  label: t('portfolio.menu.income'),
                  onPress: add(asset.class === 'real_estate_fund' ? 'income' : 'dividend'),
                },
              ];
            }}
          />
        )}
      </div>
      {panels}
    </>
  );
}

interface PositionsProps {
  portfolio: Portfolio;
  assets: Asset[];
  accounts: Account[];
  menuOf: (row: PositionRow) => RowMenuItem[];
}

function Positions({ portfolio, assets, accounts, menuOf }: PositionsProps) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<View>('open');
  const [grouping, setGrouping] = useState<Grouping>('class');
  const [search, setSearch] = useState('');
  const totals = portfolio.totals.find(({ currency }) => currency === CURRENCY);
  const total = totals ? Money.fromJSON(totals.value) : Money.zero(CURRENCY);
  const groups = groupPositions(
    {
      portfolio,
      assets,
      accounts: sortByName(accounts, i18n.language),
      currency: CURRENCY,
      search,
    },
    grouping,
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PillOptions<View>
            label={t('portfolio.show')}
            hideLabel
            options={VIEWS.map((value) => ({ value, label: t(`portfolio.views.${value}`) }))}
            value={view}
            onChange={setView}
          />
          {view === 'open' && (
            <label className="flex h-7 w-52 items-center gap-2 rounded-lg bg-sunk px-2.5 text-[0.75rem] text-muted focus-within:outline-2 focus-within:outline-ink">
              <Search aria-hidden className="size-3.5 shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={t('portfolio.search')}
                placeholder={t('portfolio.search')}
                autoComplete="off"
                className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
              />
            </label>
          )}
        </div>
        {view === 'open' && (
          <PillOptions<Grouping>
            label={t('portfolio.group')}
            hideLabel
            options={GROUPINGS.map((value) => ({
              value,
              label: t(`portfolio.groupings.${value}`),
            }))}
            value={grouping}
            onChange={setGrouping}
          />
        )}
      </div>
      {view === 'closed' ? (
        portfolio.closed.length === 0 ? (
          <Nothing text={t('portfolio.noneClosed')} />
        ) : (
          <ClosedTable positions={portfolio.closed} assets={assets} accounts={accounts} />
        )
      ) : groups.length === 0 ? (
        <Nothing text={t(search.trim() ? 'portfolio.noneFound' : 'portfolio.noneOpen')} />
      ) : (
        <>
          <PositionsTable groups={groups} grouping={grouping} total={total} menuOf={menuOf} />
          {totals && (
            <p className="mt-2.5 flex flex-wrap justify-between gap-x-4 px-1 text-muted text-sm">
              <span>{t('portfolio.positionsCount', { count: portfolio.positions.length })}</span>
              <TotalsLine totals={totals} />
            </p>
          )}
        </>
      )}
    </>
  );
}

function TotalsLine({ totals }: { totals: Portfolio['totals'][number] }) {
  const { t, i18n } = useTranslation();
  const totalReturn = Money.fromJSON(totals.totalReturn);
  const income = Money.fromJSON(totals.income);
  return (
    <span>
      {t('portfolio.total')}{' '}
      <b className="font-semibold text-ink">
        {formatMoney(Money.fromJSON(totals.value), i18n.language)}
      </b>
      {' · '}
      {t('portfolio.totalReturn')}{' '}
      <span className={gainColor(totalReturn.micros)}>
        {formatChange(totalReturn, i18n.language)}
      </span>
      {!income.isZero() &&
        ` · ${t('portfolio.ofIncome', { amount: formatMoney(income, i18n.language) })}`}
    </span>
  );
}

function Nothing({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-line bg-card px-4.5 py-4 text-muted text-sm">{text}</p>
  );
}
