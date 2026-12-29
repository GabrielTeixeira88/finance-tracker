import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/page-header.tsx';
import { BackupsSetting } from './backups-setting.tsx';
import { LanguageSetting } from './language-setting.tsx';
import { ThemeSetting } from './theme-setting.tsx';

export function SettingsPage() {
  const { t } = useTranslation();
  const preferencesId = useId();

  return (
    <>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div className="space-y-8">
        <section aria-labelledby={preferencesId}>
          <h2 id={preferencesId} className="font-semibold">
            {t('settings.preferences.title')}
          </h2>
          <p className="mt-1 text-sm text-paper-600 dark:text-paper-400">
            {t('settings.preferences.description')}
          </p>
          <div className="mt-3 divide-y divide-paper-200 rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 dark:divide-paper-800 dark:border-paper-800">
            <ThemeSetting />
            <LanguageSetting />
          </div>
        </section>
        <BackupsSetting />
      </div>
    </>
  );
}
