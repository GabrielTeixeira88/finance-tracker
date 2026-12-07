import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/page-header.tsx';
import { LanguageSetting } from './language-setting.tsx';

export function SettingsPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        <LanguageSetting />
      </div>
    </>
  );
}
