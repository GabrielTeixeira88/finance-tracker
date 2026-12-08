import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/page-header.tsx';
import { BalancesSection } from './balances-section.tsx';

export function OverviewPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('overview.title')} />
      <BalancesSection />
    </>
  );
}
