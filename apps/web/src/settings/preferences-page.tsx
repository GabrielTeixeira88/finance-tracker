import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/page-header.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { LanguageSetting } from './language-setting.tsx';
import { ThemeSetting } from './theme-setting.tsx';

/** Choices about the app itself, kept in this browser. */
export function PreferencesPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('settings.sections.preferences.title')} />
      <div className={`divide-y divide-line ${CARD_CLASS}`}>
        <LanguageSetting />
        <ThemeSetting />
      </div>
    </>
  );
}
