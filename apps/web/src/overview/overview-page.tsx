import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/page-header.tsx';

export function OverviewPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('overview.title')} />
      <p className="text-zinc-600 dark:text-zinc-400">{t('overview.empty')}</p>
    </>
  );
}
