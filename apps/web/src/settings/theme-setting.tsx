import { useTranslation } from 'react-i18next';
import { isTheme, setTheme, THEMES, useTheme } from '../theme.ts';
import { SelectSetting } from './select-setting.tsx';

export function ThemeSetting() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <SelectSetting
      label={t('settings.theme.label')}
      description={t('settings.theme.description')}
      value={theme}
      onChange={(value) => {
        if (isTheme(value)) setTheme(value);
      }}
    >
      {THEMES.map((option) => (
        <option key={option} value={option}>
          {t(`settings.theme.${option}`)}
        </option>
      ))}
    </SelectSetting>
  );
}
