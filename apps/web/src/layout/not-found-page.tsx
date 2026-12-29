import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '../components/page-header.tsx';

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('notFound.title')} description={t('notFound.description')} />
      <Link to="/" className="font-medium text-ink text-sm hover:underline">
        {t('notFound.back')}
      </Link>
    </>
  );
}
