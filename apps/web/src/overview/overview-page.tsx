import { Landmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { buttonClass } from '../components/button.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { BalancesSection } from './balances-section.tsx';
import { MonthSection } from './month-section.tsx';

export function OverviewPage() {
  const { t } = useTranslation();
  // Loaded once here: every section is about the accounts, and none has anything to show
  // without them.
  const accounts = useAccounts();

  return (
    <>
      <PageHeader title={t('overview.title')} hideTitle />
      {accounts.isPending ? (
        <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>
      ) : accounts.isError ? (
        <LoadError error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : accounts.data.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title={t('overview.noAccounts.title')}
          description={t('overview.noAccounts.description')}
        >
          <Link to="/accounts" className={buttonClass('primary')}>
            {t('overview.noAccounts.action')}
          </Link>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-10">
          <BalancesSection accounts={accounts.data} />
          <MonthSection accounts={accounts.data} />
        </div>
      )}
    </>
  );
}
