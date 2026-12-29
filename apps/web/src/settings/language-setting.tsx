import { useTranslation } from 'react-i18next';
import { changeLanguage, isLanguage, LANGUAGES } from '../i18n/index.ts';
import { SelectSetting } from './select-setting.tsx';

export function LanguageSetting() {
  const { t, i18n } = useTranslation();

  return (
    <SelectSetting
      label={t('settings.language.label')}
      description={t('settings.language.description')}
      value={i18n.language}
      onChange={(value) => {
        if (isLanguage(value)) void changeLanguage(value);
      }}
    >
      {Object.entries(LANGUAGES).map(([code, name]) => (
        <option key={code} value={code} lang={code}>
          {name}
        </option>
      ))}
    </SelectSetting>
  );
}
