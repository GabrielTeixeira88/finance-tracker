import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const REPOSITORY_URL = 'https://github.com/GabrielTeixeira88/finance-tracker';

/** Says, above every page, that this is the demo and where its code is. */
export function DemoNotice() {
  const { t } = useTranslation();

  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-accent-200 border-b bg-accent-50 px-4 py-2 text-center text-accent-950 text-sm dark:border-accent-900 dark:bg-accent-950 dark:text-accent-100"
    >
      <span>{t('demo.notice')}</span>
      <a
        href={REPOSITORY_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
      >
        {t('demo.source')}
        <ExternalLink aria-hidden className="size-3.5" />
      </a>
    </div>
  );
}
