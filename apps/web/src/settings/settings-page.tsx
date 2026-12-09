import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/page-header.tsx';
import { BackupsSetting } from './backups-setting.tsx';
import { LanguageSetting } from './language-setting.tsx';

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
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {t('settings.preferences.description')}
          </p>
          <div className="mt-3 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            <LanguageSetting />
          </div>
        </section>
        <BackupsSetting />
      </div>
    </>
  );
}
