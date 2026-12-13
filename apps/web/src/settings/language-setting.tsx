import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { changeLanguage, isLanguage, LANGUAGES } from '../i18n/index.ts';

export function LanguageSetting() {
  const { t, i18n } = useTranslation();
  const id = useId();

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-4">
      <div>
        <label htmlFor={id} className="font-medium text-sm">
          {t('settings.language.label')}
        </label>
        <p id={`${id}-description`} className="text-sm text-paper-600 dark:text-paper-400">
          {t('settings.language.description')}
        </p>
      </div>
      <select
        id={id}
        aria-describedby={`${id}-description`}
        value={i18n.language}
        onChange={(event) => {
          if (isLanguage(event.target.value)) void changeLanguage(event.target.value);
        }}
        className="rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-sm dark:border-paper-700 dark:bg-paper-900"
      >
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
